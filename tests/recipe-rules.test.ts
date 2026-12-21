// 정보 레시피: 근거 표시, 근거 종류 분리, 중복·충돌 정리, 판정 해석
import { describe, expect, it } from 'vitest';
import { checkDiet, type CheckedDiet } from '../src/data/validate';
import { buildRecipe, resolveConflicts, type Condition, type RecipeInput } from '../src/domain/recipe';
import { rate, tierOf } from '../src/domain/stats';
import { ai, diet, presence, sources } from './fixtures';

const checked = (d: ReturnType<typeof diet>) => checkDiet(d) as CheckedDiet;
const input = (over: Partial<RecipeInput> = {}): RecipeInput => ({ goal: 'explore', types: ['public'], avoid: [], level: 'general', extras: [], target: 'all', question: '', useDomains: false, ...over });
const S = (category: CheckedDiet | null, over = {}) => sources({ category, ...over });

describe('통계 해석', () => {
  it('구간이 15~30% 안에 다 들면 "판단 보류"가 아니라 "중간 정도"', () => {
    const r = rate(220, 1000)!; // 22% [20~24]
    expect(tierOf(r)).toBe('moderate');
    expect(tierOf(rate(16, 75))).toBe('uncertain'); // 걸침
  });
  it('AI당 표본이 부족하면 인용 없는 답변 경고를 하지 않는다 (AI 6곳 × 답변 6개)', () => {
    const c = checked(diet(['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ai(id, 6, { public: 1 }, { citedAnswers: 2 }))));
    const r = buildRecipe(input(), S(c));
    expect(r.warnings.some((w) => w.kind === 'nocite')).toBe(false);
    expect(r.conditions.some((x) => x.id === 'ver-claimurl')).toBe(false);
    expect(r.evidence[0].tier).toBe('insufficient');
  });
  it('AI마다 판정이 엇갈리면 알린다', () => {
    const c = checked(diet([ai('a', 80, { public: 75 }), ai('b', 80, { public: 0 })]));
    const r = buildRecipe(input(), S(c));
    expect(r.evidence[0].mixed).toBe(true);
    expect(r.warnings.find((w) => w.kind === 'mixed')!.text).toContain('자주: A');
    expect(buildRecipe(input({ target: 'a' }), S(c)).evidence[0].mixed).toBe(false);
  });
});

describe('근거 표시와 분리', () => {
  const c = checked(diet([ai('a', 80, { public: 2 }), ai('b', 80, { public: 1 })]));
  const r = buildRecipe(input({ extras: ['paper', 'table'], goal: 'work' }), S(c, { categoryPurpose: 'buy' }));
  it('모든 조건에 근거 문구가 있다', () => {
    expect(r.conditions.every((x) => x.source.length > 0 && x.reason.length > 0)).toBe(true);
  });
  it('관측 조건의 근거에는 단계·분야·기간·범위가 들어간다', () => {
    const d = r.conditions.filter((x) => x.basis === 'data');
    expect(d.length).toBeGreaterThan(0);
    for (const x of d) expect(x.source).toMatch(/GenRank\.com 관측 · .*이 분야\(시험\) · P · .*90% 범위/);
  });
  it('기본 안전·목적·분야 특성·사용자 조건이 구분된다', () => {
    const bases = new Set(r.conditions.map((x) => x.basis));
    expect([...bases].sort()).toEqual(['category', 'data', 'goal', 'safety', 'user']);
    expect(r.conditions.filter((x) => x.basis === 'category').every((x) => x.source.includes('구매'))).toBe(true);
    expect(r.conditions.filter((x) => x.basis === 'goal').every((x) => x.source.includes('업무·실무'))).toBe(true);
  });
});

describe('중복과 충돌', () => {
  it('같은 등급의 유형 여러 개는 한 줄로 묶는다', () => {
    const c = checked(diet([ai('a', 80, { public: 2, community: 1 }), ai('b', 80, { public: 1, community: 2 })]));
    const r = buildRecipe(input({ types: ['public', 'community'] }), S(c));
    const min1 = r.conditions.filter((x) => x.id.startsWith('src-min1'));
    expect(min1).toHaveLength(1);
    expect(min1[0].text).toContain('공공·커뮤니티');
    expect(min1[0].types).toEqual(['public', 'community']);
  });
  it('주장마다 링크가 있으면 출처마다 링크(기본)는 뺀다', () => {
    const c = checked(diet([ai('a', 80, { public: 30 }, { citedAnswers: 40 }), ai('b', 80, { public: 30 }, { citedAnswers: 40 })]));
    const r = buildRecipe(input(), S(c));
    expect(r.conditions.some((x) => x.id === 'ver-claimurl')).toBe(true);
    expect(r.conditions.some((x) => x.id === 'base-url')).toBe(false);
  });
  it('출처 성격 밝히기가 있으면 드문 유형의 판단 근거 요구는 뺀다', () => {
    const c = checked(diet([ai('a', 100, { public: 0, other: 90 }), ai('b', 100, { public: 0, other: 85 })]));
    const r = buildRecipe(input(), S(c));
    expect(r.evidence[0].tier).toBe('near-zero');
    expect(r.conditions.some((x) => x.id === 'ver-nature')).toBe(true);
    expect(r.conditions.some((x) => x.id.startsWith('ver-evidence'))).toBe(false);
  });
  it('같은 문장은 한 번만', () => {
    const a: Condition = { id: 'x', section: 'verify', text: '같은 문장', basis: 'safety', reason: 'r', source: 's' };
    expect(resolveConflicts([a, { ...a, id: 'y' }])).toHaveLength(1);
  });
  it('어떤 조합에서도 프롬프트에 같은 줄이 두 번 나오지 않는다', () => {
    const c = checked(diet([ai('a', 100, { public: 0, community: 2, media: 50, other: 90 }, { citedAnswers: 92 }), ai('b', 100, { public: 0, community: 3, media: 55, other: 88 }, { citedAnswers: 90 })]));
    expect(c.ais.every((x) => x.status === 'ok')).toBe(true);
    for (const goal of ['research', 'learn', 'work', 'explore'] as const) {
      const r = buildRecipe(input({ goal, types: ['public', 'community', 'media'], avoid: ['social', 'shopping'], extras: ['official', 'paper', 'date', 'korean', 'table'] }), S(c, { categoryPurpose: 'place' }));
      const lines = r.prompt.split('\n').filter((l) => /^\d+\. /.test(l)).map((l) => l.replace(/^\d+\. /, ''));
      expect(new Set(lines).size).toBe(lines.length);
    }
  });
});

describe('데이터 없음과 0건', () => {
  it('유형 자료가 빠진 것(null)은 거의 없음(0건)과 다르게 처리한다', () => {
    const p = presence({ portal: 5 }) as Record<string, number>;
    delete p.public;
    const missing = checked(diet([ai('a', 80, {}, { presence: p as never }), ai('b', 80, {}, { presence: { ...p } as never })]));
    const zero = checked(diet([ai('a', 80, { public: 0 }), ai('b', 80, { public: 0 })]));
    const m = buildRecipe(input(), S(missing));
    const z = buildRecipe(input(), S(zero));
    expect(m.evidence[0].tier).toBe('none');
    expect(m.warnings.some((w) => w.kind === 'missing')).toBe(true);
    expect(m.dataUsed).toBe(false);
    expect(z.evidence[0].tier).toBe('near-zero');
    expect(z.dataUsed).toBe(true);
  });
  it('도메인 목록 자체가 없으면 "목록 밖"이라고 하지 않는다', () => {
    const c = checked({ ...diet([ai('a', 80, { public: 20 }), ai('b', 80, { public: 20 })]), domains: undefined as never });
    expect(buildRecipe(input(), S(c)).evidence[0].outsideList).toBe(false);
  });
});

describe('문구 원칙: 품질·정확성·미래를 단정하지 않는다', () => {
  it('어떤 조합의 경고·근거에도 금지 표현이 없다', () => {
    const c = checked(diet([ai('a', 80, { public: 2, other: 70 }, { citedAnswers: 50 }), ai('b', 80, { public: 60, other: 60 })]));
    const r = buildRecipe(input({ types: ['public', 'media'], avoid: ['social'] }), S(c));
    const text = [...r.warnings.map((w) => w.text), ...r.conditions.flatMap((x) => [x.reason, x.source])].join('\n');
    expect(text).not.toMatch(/정확한|품질이|보장합|신뢰할 수 있는|객관적|진실/);
  });
});
