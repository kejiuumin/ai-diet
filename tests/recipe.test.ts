import { describe, expect, it } from 'vitest';
import { checkDiet, type CheckedDiet } from '../src/data/validate';
import { buildRecipe, conditionShape, type RecipeInput } from '../src/domain/recipe';
import { ai, diet, dom, profiles, sources } from './fixtures';

const checked = (d: ReturnType<typeof diet>) => {
  const r = checkDiet(d);
  if (r.fatal) throw new Error('fatal');
  return r as CheckedDiet;
};
const input = (over: Partial<RecipeInput> = {}): RecipeInput => ({ goal: 'explore', types: ['public'], avoid: [], level: 'general', extras: [], target: 'all', question: '', useDomains: false, ...over });
const S = (category: CheckedDiet | null, over = {}) => sources({ category, ...over });

// 같은 사용자 선택, 관측만 다른 네 분야 (AI 2곳, 각 답변 75개)
const high = checked(diet([ai('a', 75, { public: 60 }), ai('b', 75, { public: 50 })], [dom('agency.go.kr', 'public', { a: 10, b: 4 })]));
const low = checked(diet([ai('a', 75, { public: 3 }), ai('b', 75, { public: 2 })]));
const zero = checked(diet([ai('a', 75, { public: 0 }), ai('b', 75, { public: 0 })]));
const sparse = checked(diet([ai('a', 12, { public: 6 }), ai('b', 12, { public: 5 })]));

describe('정보 레시피: 관측 데이터가 결과를 바꾼다', () => {
  it('등장 수준마다 등급이 다르게 나온다', () => {
    expect(buildRecipe(input(), S(high)).evidence[0].tier).toBe('high');
    expect(buildRecipe(input(), S(low)).evidence[0].tier).toBe('low');
    expect(buildRecipe(input(), S(zero)).evidence[0].tier).toBe('near-zero');
    expect(buildRecipe(input(), S(sparse)).evidence[0].tier).toBe('insufficient');
    expect(buildRecipe(input(), S(null)).evidence[0].tier).toBe('none');
  });

  it('유형 이름만 바뀐 게 아니라 조건의 구조(종류·개수)가 달라진다', () => {
    const shapes = [high, low, zero].map((c) => JSON.stringify(conditionShape(buildRecipe(input(), S(c)))));
    expect(new Set(shapes).size).toBe(3);
    const n = [high, low, zero].map((c) => buildRecipe(input(), S(c)).conditions.filter((x) => x.basis === 'data').length);
    expect(n[0]).toBeLessThan(n[1]);
  });

  it('드물거나 거의 없으면 "찾지 못하면 밝히라"는 조건과 경고가 붙는다', () => {
    const r = buildRecipe(input(), S(low));
    expect(r.prompt).toContain('찾지 못했다');
    expect(r.warnings.some((w) => w.kind === 'rare')).toBe(true);
    const z = buildRecipe(input(), S(zero));
    expect(z.prompt).toContain('대신 채우지 마세요');
    expect(z.warnings.some((w) => w.kind === 'absent')).toBe(true);
  });

  it('표본이 부족하고 더 넓은 관측도 없으면 관측을 근거로 쓰지 않는다', () => {
    for (const c of [sparse, null]) {
      const r = buildRecipe(input(), S(c));
      expect(r.dataUsed).toBe(false);
      expect(r.conditions.filter((x) => x.basis === 'data')).toHaveLength(0);
    }
    expect(buildRecipe(input(), S(sparse)).warnings.some((w) => w.kind === 'sample')).toBe(true);
    expect(buildRecipe(input(), S(null)).warnings.some((w) => w.kind === 'nodata')).toBe(true);
  });

  it('기타가 많으면 출처 성격을 밝히라는 조건이 붙는다', () => {
    const other = checked(diet([ai('a', 80, { public: 40, other: 70 }), ai('b', 80, { public: 40, other: 65 })]));
    const r = buildRecipe(input(), S(other));
    expect(r.conditions.some((c) => c.id === 'ver-nature')).toBe(true);
    expect(r.warnings.some((w) => w.kind === 'other')).toBe(true);
  });

  it('인용 없는 답변이 많으면 주장마다 링크를 요구한다 (한 AI만 많아도)', () => {
    const nocite = checked(diet([ai('a', 80, { public: 20 }, { citedAnswers: 40 }), ai('b', 80, { public: 20 })]));
    expect(buildRecipe(input(), S(nocite)).conditions.some((c) => c.id === 'ver-claimurl')).toBe(true);
  });

  it('고르지 않은 유형으로 쏠렸으면 그 유형에만 기대지 말라고 한다', () => {
    const skew = checked(diet([ai('a', 80, { public: 20, directory: 78 }), ai('b', 80, { public: 20, directory: 75 })]));
    expect(buildRecipe(input(), S(skew)).conditions.some((c) => c.id === 'src-notonly:directory')).toBe(true);
  });

  it('프롬프트의 사이트는 그 분야·유형에서 관측된 도메인뿐이고, DEMO에서는 넣지 않는다', () => {
    const r = buildRecipe(input({ useDomains: true }), S(high));
    const cond = r.conditions.find((c) => c.id === 'ver-domains')!;
    expect(cond.text).toContain('agency.go.kr');
    const observed = new Set(high.domains.map((d) => d.domain));
    const mentioned = cond.text.match(/[a-z0-9.-]+\.[a-z]{2,}/g) ?? [];
    expect(mentioned.every((d) => observed.has(d))).toBe(true);
    const demo = buildRecipe(input({ useDomains: true }), S(high, { demo: true }));
    expect(demo.conditions.some((c) => c.id === 'ver-domains')).toBe(false);
    expect(demo.warnings.some((w) => w.kind === 'demo')).toBe(true);
  });

  it('특정 AI를 고르면 그 AI의 관측만 쓴다', () => {
    const mixed = checked(diet([ai('a', 75, { public: 60 }), ai('b', 75, { public: 0 })]));
    expect(buildRecipe(input({ target: 'a' }), S(mixed)).evidence[0].tier).toBe('high');
    expect(buildRecipe(input({ target: 'b' }), S(mixed)).evidence[0].tier).toBe('near-zero');
  });

  it('AI를 고르지 않으면 합산하지 않고, 가장 드물게 인용한 AI를 기준으로 한다', () => {
    const mixed = checked(diet([ai('a', 75, { public: 60 }), ai('b', 75, { public: 0 })]));
    const e = buildRecipe(input(), S(mixed)).evidence[0];
    expect(e.basisAi).toBe('B');
    expect(e.tier).toBe('near-zero');
    expect(e.rate!.n).toBe(75);
  });

  it('기간이 다른 AI는 비교에서 빼고 알린다', () => {
    const p = checked(diet([ai('a', 75, { public: 60 }), ai('b', 75, { public: 60 }), ai('c', 75, { public: 0 }, { period: 'Q' })]));
    const r = buildRecipe(input(), S(p));
    expect(r.evidence[0].perAi.map((x) => x.id)).toEqual(['a', 'b']);
    expect(r.evidence[0].tier).toBe('high');
    expect(r.warnings.some((w) => w.kind === 'period')).toBe(true);
  });

  it('관측할 수 없는 조건과 설명 수준은 사용자 설정으로만 들어간다', () => {
    const r = buildRecipe(input({ extras: ['paper', 'table'], level: 'kids' }), S(high));
    expect(r.conditions.find((c) => c.id === 'extra:paper')!.basis).toBe('user');
    expect(r.conditions.find((c) => c.id === 'level:kids')!.reason).toContain('검증한 AI 능력이 아니에요');
  });

  it('기본 조건(지어내지 말 것, 링크, 불확실 표시)과 질문이 항상 들어간다', () => {
    const r = buildRecipe(input({ question: '원두 추천해 줘' }), S(null));
    expect(r.prompt.startsWith('원두 추천해 줘')).toBe(true);
    expect(r.prompt).toContain('존재하지 않는 출처');
    expect(r.prompt).toContain('불확실');
    expect(buildRecipe(input(), S(null)).prompt).toContain('[여기에 궁금한 내용을 적어 주세요]');
  });

  it('등장했지만 도메인 목록 밖이면 알린다', () => {
    const r = buildRecipe(input(), S(low));
    expect(r.evidence[0].outsideList).toBe(true);
    expect(r.warnings.some((w) => w.kind === 'domains')).toBe(true);
  });
});

describe('근거 단계: 분야 → 상위 분야 → AI 전체 성향', () => {
  const parent = checked(diet([ai('a', 120, { public: 4 }), ai('b', 120, { public: 3 })]));
  const prof = profiles([
    { id: 'a', p: { public: 400 } },
    { id: 'b', p: { public: 350 } },
  ]);
  it('분야 표본이 부족하면 상위 분야를 쓰고, 그 사실을 알린다', () => {
    const r = buildRecipe(input(), S(sparse, { parent, parentName: '상위', profiles: prof }));
    expect(r.evidence[0].level).toBe('parent');
    expect(r.evidence[0].levelName).toBe('상위');
    expect(r.evidence[0].tier).toBe('low');
    expect(r.warnings.find((w) => w.kind === 'fallback')!.text).toContain('상위 분야(상위)');
    expect(r.conditions.find((c) => c.basis === 'data')!.source).toContain('상위 분야(상위)');
  });
  it('상위 분야도 없으면 AI 전체 성향을 쓴다', () => {
    const r = buildRecipe(input(), S(sparse, { profiles: prof }));
    expect(r.evidence[0].level).toBe('global');
    expect(r.evidence[0].tier).toBe('high');
    expect(r.evidence[0].basisAi).toBe('B');
    expect(r.dataUsed).toBe(true);
  });
  it('분야를 고르지 않아도 전체 성향으로 레시피를 만든다 (분야 경고 없이)', () => {
    const r = buildRecipe(input(), S(null, { profiles: prof, categoryName: '' }));
    expect(r.evidence[0].level).toBe('global');
    expect(r.warnings.some((w) => w.kind === 'nodata' || w.kind === 'fallback')).toBe(false);
  });
  it('충분도 목록은 단계별 최소 답변 수를 보여 준다', () => {
    const r = buildRecipe(input(), S(sparse, { parent, parentName: '상위', profiles: prof }));
    expect(r.levels.map((l) => [l.level, l.minAnswers, l.enough])).toEqual([
      ['category', 12, false],
      ['parent', 120, true],
      ['global', 1000, true],
    ]);
  });
  it('표본이 충분한 분야가 있으면 넓은 단계로 가지 않는다', () => {
    expect(buildRecipe(input(), S(high, { parent, profiles: prof })).evidence[0].level).toBe('category');
  });
});

describe('정보 목적과 줄이고 싶은 출처', () => {
  it('목적마다 다른 조건이 들어간다', () => {
    const goals = (['research', 'learn', 'work', 'explore'] as const).map((g) => buildRecipe(input({ goal: g }), S(null)).conditions.filter((c) => c.basis === 'goal').map((c) => c.text).join());
    expect(new Set(goals).size).toBe(4);
    expect(buildRecipe(input({ goal: 'research' }), S(null)).prompt).toContain('발표 연도');
  });
  it('줄이고 싶은 유형은 사용자 조건으로, 관측에서 자주 나왔으면 관측 조건도 붙는다', () => {
    const c = checked(diet([ai('a', 80, { public: 20, social: 60 }), ai('b', 80, { public: 20, social: 50 })]));
    const r = buildRecipe(input({ avoid: ['social'] }), S(c));
    expect(r.conditions.find((x) => x.id === 'src-avoid:social')!.basis).toBe('user');
    expect(r.conditions.find((x) => x.id === 'src-avoidhigh:social')!.basis).toBe('data');
    expect(r.avoidEvidence[0].tier).toBe('high');
    const rare = checked(diet([ai('a', 80, { public: 20, social: 1 }), ai('b', 80, { public: 20, social: 0 })]));
    expect(buildRecipe(input({ avoid: ['social'] }), S(rare)).conditions.some((x) => x.id.startsWith('src-avoidhigh'))).toBe(false);
  });
  it('원하는 유형과 겹치는 줄일 유형은 무시한다', () => {
    const r = buildRecipe(input({ types: ['public'], avoid: ['public'] }), S(high));
    expect(r.avoidEvidence).toHaveLength(0);
    expect(r.conditions.some((x) => x.id.startsWith('src-avoid'))).toBe(false);
  });
});

describe('AI를 고르지 않으면 대화형 AI만 기준', () => {
  it('검색형 AI의 0%는 기준이 되지 않는다 (프롬프트를 넣는 곳이 아니라서)', () => {
    const c = checked(diet([ai('a', 80, { public: 30 }), ai('s', 80, { public: 0 })]));
    const prof = profiles([
      { id: 'a', p: { public: 300 } },
      { id: 's', collection: 'serp', p: { public: 0 } },
    ]);
    const e = buildRecipe(input(), S(c, { profiles: prof })).evidence[0];
    expect(e.perAi.map((r) => r.id)).toEqual(['a']);
    expect(e.basisAi).toBe('A');
    // 직접 고르면 검색형 AI의 관측도 쓴다
    expect(buildRecipe(input({ target: 's' }), S(c, { profiles: prof })).evidence[0].tier).toBe('near-zero');
  });
  it('같은 종류의 경고는 유형을 묶어 한 줄로', () => {
    const c = checked(diet([ai('a', 80, { public: 0, media: 0 }), ai('b', 80, { public: 0, media: 0 })]));
    const r = buildRecipe(input({ types: ['public', 'media'] }), S(c));
    expect(r.warnings.filter((w) => w.kind === 'absent')).toHaveLength(1);
    expect(r.warnings.find((w) => w.kind === 'absent')!.text).toContain('공공·언론');
  });
});
