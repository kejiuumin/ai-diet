// 자료 검사: 오류 종류 구분과, 문서가 보장하지 않는 관계를 강제하지 않는지
import { describe, expect, it } from 'vitest';
import { checkDiet, groupIssues, isWeekStart, type CheckedDiet } from '../src/data/validate';
import { ai, diet, dom } from './fixtures';

const ok = (x: ReturnType<typeof checkDiet>) => {
  if (x.fatal) throw new Error(x.issues.map((i) => i.message).join(' / '));
  return x as CheckedDiet;
};
const codes = (r: CheckedDiet) => r.issues.map((i) => `${i.level}:${i.kind}:${i.code}`);

describe('필수 필드 누락', () => {
  it('분야 key·name이 없으면 무엇이 없는지 말하고 멈춘다', () => {
    const r = checkDiet({ ...diet([ai('a')]), category: { name: '' } });
    expect(r.fatal).toBe(true);
    expect(r.issues[0].message).toContain('key, name');
  });
  it('AI 답변 수가 아예 없으면 범위 오류가 아니라 누락으로 구분한다', () => {
    const r = ok(checkDiet(diet([ai('a'), { ...ai('b'), answers: undefined as never }])));
    expect(codes(r)).toContain('error:missing:sample-missing');
  });
  it('AI id가 없으면 그 자료만 뺀다', () => {
    const r = ok(checkDiet(diet([ai('a'), { ...ai('b'), model: { id: '', name: 'B' } }])));
    expect(r.ais).toHaveLength(1);
    expect(codes(r)).toContain('error:missing:ai-shape');
  });
});

describe('숫자 범위와 관계', () => {
  it('음수 표본은 범위 오류', () => {
    expect(codes(ok(checkDiet(diet([ai('a'), ai('b', 100, {}, { citedAnswers: -3 })]))))).toContain('error:range:sample-range');
  });
  it('인용 답변 > 답변, 답변 > 물은 칸은 관계 오류로 구분', () => {
    expect(codes(ok(checkDiet(diet([ai('a'), ai('b', 100, {}, { citedAnswers: 120 })]))))).toContain('error:relation:cited-gt-answers');
    expect(codes(ok(checkDiet(diet([ai('a'), ai('b', 100, {}, { asked: 90 })]))))).toContain('error:relation:answers-gt-asked');
  });
  it('유형 등장 수가 소수면 범위 오류, 인용 답변보다 많으면 관계 오류', () => {
    expect(codes(ok(checkDiet(diet([ai('a'), ai('b', 100, { portal: 1.5 })]))))).toContain('error:range:presence-range');
    expect(codes(ok(checkDiet(diet([ai('a'), ai('b', 100, { portal: 80 }, { citedAnswers: 60 })]))))).toContain('error:relation:presence-gt-cited');
  });
  it('asked가 없으면(null) 답변 ≤ 물은 칸 검사를 하지 않는다', () => {
    const r = ok(checkDiet(diet([ai('a'), ai('b', 100, {}, { asked: null })])));
    expect(r.ais[1].status).toBe('ok');
  });
});

describe('유형 분류 누락과 0의 구분', () => {
  it('빠진 유형은 null, 실제 0은 0', () => {
    const p = ai('b', 100, { portal: 0 }).presence as Record<string, number>;
    delete p.media;
    const r = ok(checkDiet(diet([ai('a'), ai('b', 100, {}, { presence: p as never })])));
    expect(r.ais[1].presence.media).toBeNull();
    expect(r.ais[1].presence.portal).toBe(0);
    expect(r.issues.find((i) => i.code === 'missing-type')!.message).toContain('언론');
  });
});

describe('기간', () => {
  it('week_start 형식: 실제 날짜이면서 일요일', () => {
    expect(isWeekStart('2026-12-20')).toBe(true); // 일요일
    expect(isWeekStart('2026-12-21')).toBe(false); // 월요일
    expect(isWeekStart('2026-02-30')).toBe(false);
    expect(isWeekStart('20261220')).toBe(false);
  });
  it('형식이 틀린 week_start는 경고하고 기간 문구로 비교한다', () => {
    const r = ok(checkDiet({ ...diet([ai('a'), ai('b')]), weekStart: '2026-12-21' }));
    expect(codes(r)).toContain('warn:period:week-format');
    expect(r.comparable).toBe(true);
  });
  it('기간 문구가 같아도 week_start가 다르면 비교를 막는다', () => {
    const r = ok(checkDiet({ ...diet([ai('a'), ai('b', 100, {}, { weekStart: '2026-12-13' })]), weekStart: '2026-12-20' }));
    expect(r.comparable).toBe(false);
    expect(codes(r)).toContain('warn:period:period');
  });
});

describe('AI별 표본 누락', () => {
  it('측정 AI 목록(panel)에 있는데 자료가 없으면 알린다', () => {
    const r = ok(checkDiet({ ...diet([ai('a'), ai('b')]), panel: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }] }));
    expect(r.issues.find((i) => i.code === 'ai-missing')!.message).toContain('C');
  });
  it('panel이 없으면 누락을 짐작하지 않는다', () => {
    expect(codes(ok(checkDiet(diet([ai('a'), ai('b')]))))).not.toContain('warn:coverage:ai-missing');
  });
});

describe('도메인 목록', () => {
  it('중복 도메인은 대소문자와 관계없이 하나만 남긴다', () => {
    const r = ok(checkDiet(diet([ai('a'), ai('b')], [dom('x.example', 'portal', { a: 2 }), dom('X.example', 'portal', { a: 1 })])));
    expect(r.domains).toHaveLength(1);
    expect(codes(r)).toContain('warn:duplicate:domain-duplicate');
  });
  it('도메인과 등장률이 어긋나면 경고만 하고 빼지 않는다 (문서가 직접 보장하지 않는 관계)', () => {
    const r = ok(checkDiet(diet([ai('a', 100, { public: 2 }), ai('b')], [dom('gov.example', 'public', { a: 5 })])));
    expect(r.domains).toHaveLength(1);
    expect(codes(r)).toContain('warn:relation:domain-gt-presence');
  });
  it('분류를 보정한 도메인은 원래 유형으로 대조한다', () => {
    const d = { ...dom('dir.example', 'directory', { a: 5 }), originalType: 'other' as const };
    const r = ok(checkDiet(diet([ai('a', 100, { directory: 1, other: 10 }), ai('b')], [d])));
    expect(codes(r)).not.toContain('warn:relation:domain-gt-presence');
  });
  it('전체 수가 AI별 수와 맞지 않으면 경고', () => {
    const r = ok(checkDiet(diet([ai('a', 100, { portal: 50 }), ai('b', 100, { portal: 50 })], [{ ...dom('p.example', 'portal', { a: 3, b: 2 }), answers: 9 }])));
    expect(codes(r)).toContain('warn:relation:domain-sum');
  });
  it('모르는 AI의 도메인 수치는 알린다', () => {
    const r = ok(checkDiet(diet([ai('a', 100, { portal: 50 }), ai('b')], [dom('p.example', 'portal', { a: 3, zz: 2 })])));
    expect(r.issues.find((i) => i.code === 'domain-model-unknown')!.message).toContain('zz');
  });
  it('목록이 없으면 domainsAvailable=false', () => {
    expect(ok(checkDiet({ ...diet([ai('a'), ai('b')]), domains: undefined })).domainsAvailable).toBe(false);
  });
});

describe('화면용 묶음', () => {
  it('표시에서 뺀 것과 주의할 것을 나누고 종류별로 묶는다', () => {
    const r = ok(checkDiet(diet([ai('a'), ai('b', 100, {}, { citedAnswers: 120 }), ai('c', 10)])));
    const g = groupIssues(r.issues);
    expect(g.excluded.map((x) => x.label)).toEqual(['수치 관계']);
    expect(g.caution.map((x) => x.label)).toContain('AI 표본');
  });
});
