import { describe, expect, it } from 'vitest';
import { checkDiet, type CheckedDiet } from '../src/data/validate';
import { buildRecipe, conditionShape, type RecipeInput } from '../src/domain/recipe';
import { ai, diet, dom } from './fixtures';

const checked = (d: ReturnType<typeof diet>) => {
  const r = checkDiet(d);
  if (r.fatal) throw new Error('fatal');
  return r as CheckedDiet;
};
const input = (over: Partial<RecipeInput> = {}): RecipeInput => ({ purpose: 'buy', types: ['public'], level: 'general', extras: [], target: 'all', question: '', useDomains: false, ...over });
const opts = { demo: false, categoryName: '시험' };

// 같은 사용자 선택, 관측만 다른 네 분야 (AI 2곳, 각 답변 75개)
const high = checked(diet([ai('a', 75, { public: 60 }), ai('b', 75, { public: 50 })], [dom('agency.go.kr', 'public', { a: 10, b: 4 })]));
const low = checked(diet([ai('a', 75, { public: 3 }), ai('b', 75, { public: 2 })]));
const zero = checked(diet([ai('a', 75, { public: 0 }), ai('b', 75, { public: 0 })]));
const sparse = checked(diet([ai('a', 12, { public: 6 }), ai('b', 12, { public: 5 })]));

describe('정보 레시피: 관측 데이터가 결과를 바꾼다', () => {
  it('등장 수준마다 등급이 다르게 나온다', () => {
    expect(buildRecipe(input(), high, opts).evidence[0].tier).toBe('high');
    expect(buildRecipe(input(), low, opts).evidence[0].tier).toBe('low');
    expect(buildRecipe(input(), zero, opts).evidence[0].tier).toBe('near-zero');
    expect(buildRecipe(input(), sparse, opts).evidence[0].tier).toBe('insufficient');
    expect(buildRecipe(input(), null, opts).evidence[0].tier).toBe('none');
  });

  it('유형 이름만 바뀐 게 아니라 조건의 구조(종류·개수)가 달라진다', () => {
    const shapes = [high, low, zero].map((c) => JSON.stringify(conditionShape(buildRecipe(input(), c, opts))));
    expect(new Set(shapes).size).toBe(3);
    // 등장이 드물수록 조건이 많아진다 (강화)
    const n = [high, low, zero].map((c) => buildRecipe(input(), c, opts).conditions.filter((x) => x.basis === 'data').length);
    expect(n[0]).toBeLessThan(n[1]);
  });

  it('드물거나 거의 없으면 "찾지 못하면 밝히라"는 조건과 경고가 붙는다', () => {
    const r = buildRecipe(input(), low, opts);
    expect(r.prompt).toContain('찾지 못했다');
    expect(r.warnings.some((w) => w.kind === 'rare')).toBe(true);
    const z = buildRecipe(input(), zero, opts);
    expect(z.prompt).toContain('대신 채우지 마세요');
    expect(z.warnings.some((w) => w.kind === 'absent')).toBe(true);
  });

  it('표본이 부족하거나 데이터가 없으면 관측을 근거로 쓰지 않는다', () => {
    for (const c of [sparse, null]) {
      const r = buildRecipe(input(), c, opts);
      expect(r.dataUsed).toBe(false);
      expect(r.conditions.filter((x) => x.basis === 'data')).toHaveLength(0);
    }
    expect(buildRecipe(input(), sparse, opts).warnings.some((w) => w.kind === 'sample')).toBe(true);
    expect(buildRecipe(input(), null, opts).warnings.some((w) => w.kind === 'nodata')).toBe(true);
  });

  it('기타가 많으면 출처 성격을 밝히라는 조건이 붙는다', () => {
    const other = checked(diet([ai('a', 80, { public: 40, other: 70 }), ai('b', 80, { public: 40, other: 65 })]));
    const r = buildRecipe(input(), other, opts);
    expect(r.conditions.some((c) => c.id === 'ver-nature')).toBe(true);
    expect(r.warnings.some((w) => w.kind === 'other')).toBe(true);
  });

  it('인용 없는 답변이 많으면 주장마다 링크를 요구한다', () => {
    const nocite = checked(diet([ai('a', 80, { public: 20 }, { citedAnswers: 40 }), ai('b', 80, { public: 20 })]));
    expect(buildRecipe(input(), nocite, opts).conditions.some((c) => c.id === 'ver-claimurl')).toBe(true);
  });

  it('고르지 않은 유형으로 쏠렸으면 그 유형에만 기대지 말라고 한다', () => {
    const skew = checked(diet([ai('a', 80, { public: 20, directory: 78 }), ai('b', 80, { public: 20, directory: 75 })]));
    expect(buildRecipe(input(), skew, opts).conditions.some((c) => c.id === 'src-notonly:directory')).toBe(true);
  });

  it('프롬프트의 사이트는 그 분야·유형에서 관측된 도메인뿐이고, DEMO에서는 넣지 않는다', () => {
    const r = buildRecipe(input({ useDomains: true }), high, opts);
    const cond = r.conditions.find((c) => c.id === 'ver-domains')!;
    expect(cond.text).toContain('agency.go.kr');
    const observed = new Set(high.domains.map((d) => d.domain));
    const mentioned = cond.text.match(/[a-z0-9.-]+\.[a-z]{2,}/g) ?? [];
    expect(mentioned.every((d) => observed.has(d))).toBe(true);
    const demo = buildRecipe(input({ useDomains: true }), high, { ...opts, demo: true });
    expect(demo.conditions.some((c) => c.id === 'ver-domains')).toBe(false);
    expect(demo.warnings.some((w) => w.kind === 'demo')).toBe(true);
  });

  it('특정 AI를 고르면 그 AI의 관측만 쓴다', () => {
    const mixed = checked(diet([ai('a', 75, { public: 60 }), ai('b', 75, { public: 0 })]));
    expect(buildRecipe(input({ target: 'a' }), mixed, opts).evidence[0].tier).toBe('high');
    expect(buildRecipe(input({ target: 'b' }), mixed, opts).evidence[0].tier).toBe('near-zero');
  });

  it('기간이 다른 AI는 합산에서 빼고 알린다', () => {
    const p = checked(diet([ai('a', 75, { public: 60 }), ai('b', 75, { public: 60 }), ai('c', 75, { public: 0 }, { period: 'Q' })]));
    const r = buildRecipe(input(), p, opts);
    expect(r.evidence[0].rate!.n).toBe(150);
    expect(r.warnings.some((w) => w.kind === 'period')).toBe(true);
  });

  it('관측할 수 없는 조건과 설명 수준은 사용자 설정으로만 들어간다', () => {
    const r = buildRecipe(input({ extras: ['paper', 'table'], level: 'kids' }), high, opts);
    expect(r.conditions.find((c) => c.id === 'extra:paper')!.basis).toBe('user');
    expect(r.conditions.find((c) => c.id === 'level:kids')!.reason).toContain('검증한 AI 능력이 아니에요');
  });

  it('기본 조건(지어내지 말 것, 링크, 불확실 표시)과 질문이 항상 들어간다', () => {
    const r = buildRecipe(input({ question: '원두 추천해 줘' }), null, opts);
    expect(r.prompt.startsWith('원두 추천해 줘')).toBe(true);
    expect(r.prompt).toContain('존재하지 않는 출처');
    expect(r.prompt).toContain('불확실');
    expect(buildRecipe(input(), null, opts).prompt).toContain('[여기에 궁금한 내용을 적어 주세요]');
  });

  it('등장했지만 도메인 목록 밖이면 알린다', () => {
    const r = buildRecipe(input(), low, opts);
    expect(r.evidence[0].outsideList).toBe(true);
    expect(r.warnings.some((w) => w.kind === 'domains')).toBe(true);
  });
});

describe('AI 합산의 유효 표본', () => {
  it('같은 질문 12개에 AI 6곳이 답한 72개 답변은 표본 부족으로 본다', () => {
    const six = checked(diet(['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ai(id, 12, { public: 6 }))));
    const r = buildRecipe(input(), six, opts);
    expect(r.evidence[0].rate!.n).toBe(72);
    expect(r.evidence[0].rate!.nEff).toBe(12);
    expect(r.evidence[0].tier).toBe('insufficient');
    expect(r.dataUsed).toBe(false);
  });
});
