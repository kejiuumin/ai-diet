import { describe, expect, it } from 'vitest';
import { baselineFor, checkAnswer, classifyHost, compareNote, extractHosts, followUpPrompt, indexDomains } from '../src/domain/answerCheck';
import type { AiObservation } from '../src/data/model';

const idx = indexDomains({
  source: 't',
  weekStart: '2026-12-20',
  count: 5,
  types: { portal: ['blog.naver.com'], social: ['youtube.com'], shopping: ['coupang.com'], public: ['kca.go.kr'], other: ['browncherry.co.kr'] },
});

describe('사이트 뽑기', () => {
  it('주소·주소 없이 쓴 이름·마크다운 링크를 모두 잡고 www·끝 문장부호를 정리한다', () => {
    const h = extractHosts('참고: https://www.youtube.com/watch?v=1, [블로그](https://m.blog.naver.com/a). 그리고 coupang.com/vp/1 과 www.Coupang.com 도.');
    expect(h).toEqual([
      { host: 'youtube.com', count: 1 },
      { host: 'm.blog.naver.com', count: 1 },
      { host: 'coupang.com', count: 2 },
    ]);
  });
  it('파일 이름·모델 번호·이메일·소수점은 사이트로 보지 않는다', () => {
    expect(extractHosts('image.png 파일과 Node.js, Gemini 3.5 Flash, 1.25배, me@mail.com, e.g. 예시')).toEqual([]);
  });
  it('링크가 없으면 빈 목록', () => {
    expect(checkAnswer('출처 없이 쓴 답변입니다.', idx).sites).toEqual([]);
  });
});

describe('유형 붙이기', () => {
  it('표에 있으면 GenRank 분류, 하위 주소는 줄여서 찾는다', () => {
    expect(classifyHost('m.blog.naver.com', idx)).toMatchObject({ matched: 'blog.naver.com', type: 'portal', via: 'genrank' });
  });
  it("GenRank가 '기타'로 정한 사이트는 기타", () => {
    expect(classifyHost('browncherry.co.kr', idx)).toMatchObject({ type: 'other', via: 'genrank' });
  });
  it('표에 없으면 짐작하지 않고, 정부 주소만 주소 규칙으로 공공', () => {
    expect(classifyHost('somebody.tistory.com', idx)).toMatchObject({ type: null, via: 'none' });
    expect(classifyHost('www.mois.go.kr', idx)).toMatchObject({ type: 'public', via: 'rule' });
    expect(classifyHost('yorigo.kr', idx)).toMatchObject({ type: null, via: 'none' });
  });
  it('유형별로 사이트 수(같은 사이트는 한 번)를 센다', () => {
    const c = checkAnswer('https://youtube.com/a https://youtube.com/b https://blog.naver.com/x https://x.example.org', idx);
    expect(c.byType.social).toBe(1);
    expect(c.byType.portal).toBe(1);
    expect(c.unknown).toBe(1);
    expect(c.links).toBe(4);
  });
});

describe('평소와 나란히', () => {
  const obs = (answers: number): AiObservation => ({
    model: { id: 'a', name: 'A' },
    asked: null,
    answers,
    citedAnswers: answers,
    presence: { portal: answers / 2, social: 0, community: 0, directory: 0, shopping: 0, media: 0, reference: 0, public: 0, other: 0 },
  });
  it('분야에서 이 AI 답변이 30개 이상이면 분야 값, 아니면 근거 없음(전체 성향이 없을 때)', () => {
    expect(baselineFor('a', '커피', obs(40), null)).toMatchObject({ level: 'category', name: '커피' });
    expect(baselineFor('a', '커피', obs(8), null)).toBeNull();
  });
  it('한 답변은 단정하지 않는다: 30% 이상이던 유형이 없거나 5% 미만이던 유형이 있을 때만 짚는다', () => {
    expect(compareNote(false, 0.5)).toBe('usual-missing');
    expect(compareNote(false, 0.2)).toBeNull();
    expect(compareNote(true, 0.01)).toBe('rare-present');
    expect(compareNote(true, 0.5)).toBeNull();
  });
});

describe('다시 물어보기', () => {
  it('원하는 출처가 없었으면 확인을 먼저 요청하고, 없으면 지어내지 말라고 한다', () => {
    const p = followUpPrompt(['public'], checkAnswer('https://blog.naver.com/x', idx));
    expect(p).toContain('공공 출처가 없었어요');
    expect(p).toContain('지어내지 말고');
  });
  it('링크가 하나도 없으면 출처부터 요청한다', () => {
    expect(followUpPrompt([], checkAnswer('출처 없음', idx))).toContain('근거가 된 출처를 알려 주세요');
  });
  it('원하는 출처를 고르지 않아도 막연한 질문 대신 출처 표시를 요청한다', () => {
    const p = followUpPrompt([], checkAnswer('https://blog.naver.com/x', idx));
    expect(p).toContain('근거를 점검하고 싶어요');
    expect(p).toContain('"출처 없음"이라고 표시');
    expect(p).not.toContain('다시 확인해 주세요');
  });
});

it('표에서 같은 사이트로 찾은 주소(m.blog / blog)는 한 곳으로 센다', () => {
  const c = checkAnswer('https://m.blog.naver.com/a https://blog.naver.com/b', idx);
  expect(c.sites).toHaveLength(1);
  expect(c.sites[0]).toMatchObject({ host: 'blog.naver.com', count: 2 });
});
