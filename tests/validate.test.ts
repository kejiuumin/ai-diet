import { describe, expect, it } from 'vitest';
import { checkDiet } from '../src/data/validate';
import { ai, diet, dom, presence } from './fixtures';

const ok = (x: ReturnType<typeof checkDiet>) => {
  if (x.fatal) throw new Error(x.issues.map((i) => i.message).join(' / '));
  return x;
};

describe('자료 검사', () => {
  it('정상 자료는 그대로 통과하고 비교할 수 있다', () => {
    const r = ok(checkDiet(diet([ai('a', 100, { portal: 40 }), ai('b', 90, { portal: 10 })], [dom('x.example.com', 'portal', { a: 3 })])));
    expect(r.ais.map((a) => a.status)).toEqual(['ok', 'ok']);
    expect(r.comparable).toBe(true);
    expect(r.issues).toEqual([]);
    expect(r.ais[0].level).toBe('sufficient');
    expect(r.hasComposition).toBe(false);
  });

  it('등장 수가 인용한 답변 수보다 많으면 그 AI만 뺀다', () => {
    const r = ok(checkDiet(diet([ai('a'), ai('b', 50, { portal: 60 }), ai('c')])));
    expect(r.ais[1].status).toBe('invalid');
    expect(r.issues.some((i) => i.code === 'presence-gt-cited' && i.kind === 'relation' && i.model === 'b')).toBe(true);
  });

  it('음수·소수·인용>답변·답변>질문은 표본 오류', () => {
    for (const extra of [{ answers: -1 }, { answers: 10.5 }, { citedAnswers: 101 }, { asked: 50 }]) {
      const r = ok(checkDiet(diet([ai('a'), ai('b', 100, {}, extra)])));
      expect(r.ais[1].status).toBe('invalid');
    }
  });

  it('빠진 유형은 0이 아니라 자료 없음(null)으로 두고 경고한다', () => {
    const p = presence({ portal: 10 }) as Record<string, number>;
    delete p.reference;
    const r = ok(checkDiet(diet([ai('a'), ai('b', 100, {}, { presence: p as never })])));
    expect(r.ais[1].status).toBe('ok');
    expect(r.ais[1].presence.reference).toBeNull();
    expect(r.ais[1].presence.portal).toBe(10);
    expect(r.issues.some((i) => i.code === 'missing-type')).toBe(true);
  });

  it('답이 0개인 AI는 따로 표시하고, 쓸 수 있는 AI가 1곳이면 비교하지 않는다', () => {
    const r = ok(checkDiet(diet([ai('a'), ai('b', 0)])));
    expect(r.ais[1].status).toBe('no-answers');
    expect(r.comparable).toBe(false);
  });

  it('AI마다 분석 기간이 다르면 비교를 막는다', () => {
    const r = ok(checkDiet(diet([ai('a'), ai('b', 100, {}, { period: 'Q' })])));
    expect(r.comparable).toBe(false);
    expect(r.issues.some((i) => i.code === 'period')).toBe(true);
  });

  it('표본 차이가 크면 경고하지만 비교는 막지 않는다', () => {
    const r = ok(checkDiet(diet([ai('a', 100), ai('b', 20)])));
    expect(r.comparable).toBe(true);
    expect(r.issues.find((i) => i.code === 'sample-gap')?.message).toContain('B');
  });

  it('같은 AI가 두 번 오면 뒤의 것을 뺀다', () => {
    const r = ok(checkDiet(diet([ai('a'), ai('a'), ai('b')])));
    expect(r.ais).toHaveLength(2);
  });

  it('구성비: 인용 수가 올바르면 비율로 바꾸고, 범위 밖 지수는 숨긴다', () => {
    const r = ok(checkDiet(diet([ai('a', 100, { portal: 50 }, { citations: presence({ portal: 6, media: 2 }), index: { state: 'shown', value: 140 } }), ai('b')])));
    expect(r.ais[0].shares!.portal).toBe(0.75);
    expect(r.ais[0].index).toEqual({ state: 'hidden', reason: '지수 자료 오류' });
    expect(r.hasComposition).toBe(true);
  });

  it('도메인: 주소 형식이 아니거나 수가 이상하면 빼고, 목록이 없으면 경고', () => {
    const bad = [dom('not a host', 'portal', { a: 1 }), { ...dom('ok.example', 'portal', { a: 1 }), answers: -1 }, dom('fine.example', 'media', { a: 2 })];
    const r = ok(checkDiet(diet([ai('a'), ai('b')], bad)));
    expect(r.domains.map((d) => d.domain)).toEqual(['fine.example']);
    expect(r.issues.some((i) => i.code === 'domain-invalid')).toBe(true);
    const r2 = ok(checkDiet({ ...diet([ai('a'), ai('b')]), domains: undefined }));
    expect(r2.issues.some((i) => i.code === 'domains-missing')).toBe(true);
  });

  it('형식이 깨졌거나 쓸 AI가 없으면 오류 화면', () => {
    expect(checkDiet(null).fatal).toBe(true);
    expect(checkDiet({ category: { name: 'x' }, period: 'P', ais: 'x' }).fatal).toBe(true);
    expect(checkDiet(diet([])).fatal).toBe(true);
    expect(checkDiet(diet([ai('a', 10, { portal: 99 })])).fatal).toBe(true);
  });
});
