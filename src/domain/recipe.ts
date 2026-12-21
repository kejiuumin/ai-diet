// 정보 레시피: 사용자 선택 + 관측 데이터 → 근거, 경고, 조건, 프롬프트.
// 원칙
// - 관측 데이터는 '조건의 세기·경고·확인 방법'을 바꾼다. 유형 이름만 바꿔 끼우지 않는다.
// - 표본이 부족하거나 데이터가 없으면 관측을 근거로 쓰지 않고, 사용자 설정으로만 조건을 넣는다.
// - 프롬프트에 넣는 사이트는 그 분야에서 실제로 관측된 도메인뿐이다. DEMO 도메인은 넣지 않는다.
// - 이 결과는 지난 관측일 뿐, AI가 원하는 출처를 가져온다고 보장하지 않는다.
import type { CheckedAi, CheckedDiet } from '../data/validate';
import type { DomainObservation } from '../data/model';
import { SOURCE_TYPE_INFO, SOURCE_TYPES, type SourceType } from './sourceTypes';
import { RULES, rate, tierOf, type Rate, type Tier } from './stats';
import type { Purpose } from './labels';

export type ExplainLevel = 'kids' | 'general' | 'detail' | 'expert';
export const EXPLAIN_LEVELS: { id: ExplainLevel; label: string }[] = [
  { id: 'kids', label: '초등학생도 이해하기 쉽게' },
  { id: 'general', label: '일반적인 설명' },
  { id: 'detail', label: '상세한 설명' },
  { id: 'expert', label: '전문가 수준' },
];

/** 추가 조건. observable=false는 GenRank 9분류로 관측할 수 없는 조건 */
export type Extra = 'table' | 'date' | 'korean' | 'official' | 'paper';
export const EXTRAS: { id: Extra; label: string; observable: boolean }[] = [
  { id: 'table', label: '후보를 표로 비교', observable: true },
  { id: 'date', label: '정보의 기준 날짜 표시', observable: true },
  { id: 'korean', label: '한국어 출처 우선', observable: true },
  { id: 'official', label: '제조사·운영사 공식 페이지', observable: false },
  { id: 'paper', label: '논문·연구 자료', observable: false },
];

/** 레시피에서 고를 수 있는 유형: 'other'는 성격이 정해지지 않은 묶음이라 고를 수 없다 */
export const SELECTABLE_TYPES = SOURCE_TYPES.filter((t) => t !== 'other');
export const MAX_TYPES = 3;

export interface RecipeInput {
  purpose: Purpose;
  types: SourceType[];
  level: ExplainLevel;
  extras: Extra[];
  /** 'all' 또는 AI id */
  target: string;
  question: string;
  /** 관측 도메인을 프롬프트에 예시로 넣을지 */
  useDomains: boolean;
}

export type Basis = 'data' | 'user' | 'base';
export interface Condition {
  /** 조건 종류 (같은 종류면 같은 id: 테스트에서 데이터가 조건을 바꿨는지 비교한다) */
  id: string;
  section: 'source' | 'verify' | 'style';
  text: string;
  basis: Basis;
  reason: string;
}
export interface Warning {
  kind: 'nodata' | 'sample' | 'rare' | 'absent' | 'other' | 'nocite' | 'period' | 'domains' | 'demo';
  text: string;
}
export interface TypeEvidence {
  type: SourceType;
  /** 판단에 쓴 등장률 (target AI 하나 또는 AI 합산) */
  rate: Rate | null;
  tier: Tier;
  perAi: { id: string; name: string; rate: Rate | null; tier: Tier }[];
  /** 이 유형으로 관측된 도메인 (많이 인용된 순) */
  domains: DomainObservation[];
  /** 등장은 했는데 도메인 목록(상위 N개)에는 없음 */
  outsideList: boolean;
}
export interface Recipe {
  /** 관측 데이터를 근거로 쓸 수 있었는지 */
  dataUsed: boolean;
  scopeLabel: string;
  evidence: TypeEvidence[];
  warnings: Warning[];
  conditions: Condition[];
  prompt: string;
}

const L = (t: SourceType) => SOURCE_TYPE_INFO[t].label;
const pctText = (r: Rate) => `${Math.round(r.p * 100)}% (90% 범위 ${Math.round(r.low * 100)}~${Math.round(r.high * 100)}%, 답변 ${r.n}개${r.nEff < r.n ? `, 유효 표본 ${r.nEff}` : ''})`;

/** 판단에 쓸 AI들: 특정 AI를 골랐으면 그 AI, 아니면 분야 기간과 같은 기간의 쓸 수 있는 AI 전부 */
function scope(c: CheckedDiet, target: string): CheckedAi[] {
  const ok = c.ais.filter((a) => a.status === 'ok');
  if (target !== 'all') return ok.filter((a) => a.obs.model.id === target);
  return ok.filter((a) => a.period === c.diet.period);
}

/**
 * 여러 AI의 같은 유형을 합산한 등장률. 자료가 빠진 AI는 뺀다.
 * 같은 질문에 대한 여러 AI의 답변은 독립 표본이 아니므로, 구간과 표본 판정은
 * 가장 많이 답한 AI의 답변 수(≈ 질문 수)를 유효 표본으로 쓴다.
 */
function pooled(ais: CheckedAi[], t: SourceType): Rate | null {
  let k = 0;
  let n = 0;
  let nEff = 0;
  for (const a of ais) {
    const v = a.presence[t];
    if (v === null) continue;
    k += v;
    n += a.obs.answers;
    nEff = Math.max(nEff, a.obs.answers);
  }
  return rate(k, n, nEff);
}

function typeConditions(t: SourceType, tier: Tier, ev: TypeEvidence): Condition[] {
  const name = L(t);
  const why = ev.rate ? `관측 등장률 ${pctText(ev.rate)}` : '';
  switch (tier) {
    case 'high':
      return [{ id: `src-basic:${t}`, section: 'source', basis: 'data', text: `${name} 출처를 우선 참고해 주세요.`, reason: `자주 등장한 유형이라 기본 조건만 넣었어요. ${why}` }];
    case 'uncertain':
      return [
        { id: `src-prefer:${t}`, section: 'source', basis: 'data', text: `${name} 출처를 우선 찾아 인용하고, 인용한 ${name} 출처마다 링크를 붙여 주세요.`, reason: `등장 여부가 들쭉날쭉해 링크 확인을 더했어요. ${why}` },
      ];
    case 'low':
      return [
        { id: `src-min1:${t}`, section: 'source', basis: 'data', text: `${name} 출처를 최소 1개 이상 찾아 인용해 주세요.`, reason: `드물게 등장한 유형이라 최소 개수를 요구했어요. ${why}` },
        { id: `ver-notfound:${t}`, section: 'verify', basis: 'data', text: `${name} 출처를 찾지 못했다면 "${name} 출처를 찾지 못했다"고 분명히 적어 주세요.`, reason: '찾지 못한 경우를 숨기지 않게 했어요.' },
        { id: `ver-nodisguise:${t}`, section: 'verify', basis: 'data', text: `다른 성격의 출처를 ${name} 출처처럼 소개하지 마세요.`, reason: '부족한 유형을 다른 출처로 채우는 일을 막으려는 조건이에요.' },
      ];
    case 'near-zero':
      return [
        { id: `src-exists:${t}`, section: 'source', basis: 'data', text: `먼저 ${name} 출처가 실제로 있는지 확인해 주세요. 있다면 페이지 주소와 함께 인용하고, 없다면 없다고 답해 주세요.`, reason: `이 분야에서 거의 등장하지 않은 유형이에요. ${why}` },
        { id: `ver-nosubstitute:${t}`, section: 'verify', basis: 'data', text: `${name} 출처를 찾지 못했을 때 다른 출처로 대신 채우지 마세요.`, reason: '없는 출처를 지어내거나 바꿔 치는 일을 막으려는 조건이에요.' },
        { id: `ver-evidence:${t}`, section: 'verify', basis: 'data', text: `${name} 출처라고 판단한 근거(운영 주체 등)를 한 줄로 밝혀 주세요.`, reason: '드문 유형일수록 분류를 직접 확인하게 했어요.' },
      ];
    case 'insufficient':
      return [{ id: `src-user:${t}`, section: 'source', basis: 'user', text: `${name} 출처를 우선해 주세요.`, reason: '표본이 부족해 관측 데이터는 반영하지 않고, 선택한 조건만 넣었어요.' }];
    case 'none':
    default:
      return [{ id: `src-user:${t}`, section: 'source', basis: 'user', text: `${name} 출처를 우선해 주세요.`, reason: '관측 데이터가 없어 선택한 조건만 넣었어요.' }];
  }
}

const BASE: Condition[] = [
  { id: 'base-real', section: 'verify', basis: 'base', text: '실제로 확인할 수 있는 출처만 인용하고, 존재하지 않는 출처나 링크를 만들지 마세요.', reason: '모든 레시피에 들어가는 기본 조건이에요.' },
  { id: 'base-url', section: 'verify', basis: 'base', text: '인용한 출처마다 원문 링크(URL)를 붙여 주세요.', reason: '직접 확인할 수 있게 하는 기본 조건이에요.' },
  { id: 'base-uncertain', section: 'verify', basis: 'base', text: '근거가 부족한 내용은 "불확실"이라고 표시해 주세요.', reason: '모든 레시피에 들어가는 기본 조건이에요.' },
];

const PURPOSE_COND: Record<Purpose, string[]> = {
  buy: ['가격과 재고는 확인한 날짜와 판매처를 함께 적어 주세요.', '광고·협찬 콘텐츠는 일반 후기와 구분해 주세요.'],
  place: ['영업 여부, 주소, 운영 시간은 확인한 날짜와 함께 적고, 바뀌었을 수 있다고 알려 주세요.'],
  content: ['공개일·출연진 같은 사실 정보와 개인 의견을 구분해 주세요.'],
  service: ['요금과 약관은 공식 안내를 기준으로, 확인한 날짜와 함께 적어 주세요.'],
};

const LEVEL_COND: Record<ExplainLevel, string> = {
  kids: '초등학생도 이해할 수 있게 쉬운 말과 짧은 문장으로 설명하고, 어려운 낱말은 풀어서 써 주세요.',
  general: '핵심부터 말하고, 일반인이 이해할 수 있게 설명해 주세요.',
  detail: '판단 근거와 비교 기준을 포함해 자세히 설명해 주세요.',
  expert: '전문 용어를 써도 괜찮습니다. 판단 기준과 한계를 밝혀 전문가 수준으로 설명해 주세요.',
};

const EXTRA_COND: Record<Extra, string> = {
  table: '후보를 표로 비교해 주세요.',
  date: '각 정보가 언제 기준인지 날짜를 표시해 주세요.',
  korean: '한국어 출처를 우선해 주세요.',
  official: '제조사·운영사의 공식 페이지를 찾을 수 있으면 함께 인용해 주세요.',
  paper: '관련 논문·연구 자료가 있으면 제목, 저자, 발표 연도를 확인해 인용하고, 확인할 수 없으면 인용하지 마세요.',
};

export function buildRecipe(input: RecipeInput, checked: CheckedDiet | null, opts: { demo: boolean; categoryName: string }): Recipe {
  const warnings: Warning[] = [];
  const conditions: Condition[] = [];
  const ais = checked ? scope(checked, input.target) : [];
  const targetName = input.target === 'all' ? null : (ais[0]?.obs.model.name ?? null);
  const scopeLabel = !checked ? '관측 데이터 없음' : targetName ? `${targetName}의 답변` : `AI ${ais.length}곳의 답변 합산`;
  const dataAvailable = !!checked && ais.length > 0;

  if (!checked) warnings.push({ kind: 'nodata', text: '이 분야는 아직 관측 데이터가 없어요. 아래 프롬프트는 선택한 조건만으로 만들었어요.' });
  else if (!ais.length) warnings.push({ kind: 'nodata', text: '고른 AI의 관측 자료가 없어요. 선택한 조건만으로 만들었어요.' });
  if (checked && !checked.comparable && input.target === 'all' && ais.length) {
    const left = checked.ais.filter((a) => a.status === 'ok' && a.period !== checked.diet.period).map((a) => a.obs.model.name);
    if (left.length) warnings.push({ kind: 'period', text: `분석 기간이 다른 ${left.join(', ')}의 자료는 합산에서 뺐어요.` });
  }

  // 유형별 근거와 조건
  const evidence: TypeEvidence[] = input.types.map((t) => {
    const r = dataAvailable ? pooled(ais, t) : null;
    const tier = tierOf(r);
    const perAi = (checked?.ais ?? [])
      .filter((a) => a.status === 'ok')
      .map((a) => {
        const v = a.presence[t];
        const ar = v === null ? null : rate(v, a.obs.answers);
        return { id: a.obs.model.id, name: a.obs.model.name, rate: ar, tier: tierOf(ar) };
      });
    const domains = (checked?.domains ?? []).filter((d) => d.type === t);
    const outsideList = !!r && r.k > 0 && domains.length === 0;
    return { type: t, rate: r, tier, perAi, domains, outsideList };
  });

  for (const ev of evidence) {
    conditions.push(...typeConditions(ev.type, ev.tier, ev));
    const name = L(ev.type);
    if (ev.tier === 'insufficient' && ev.rate)
      warnings.push({ kind: 'sample', text: `${name}: AI별 답변이 ${ev.rate.nEff}개 이하라 판단하기 어려워요(기준 ${RULES.sample.limited}개). 관측 데이터를 조건에 반영하지 않았어요.` });
    if (ev.tier === 'low') warnings.push({ kind: 'rare', text: `${name}: ${opts.categoryName} 분야에서 드물게 등장했어요. 원하는 출처를 얻기 어려울 수 있어 조건을 강화했어요.` });
    if (ev.tier === 'near-zero') warnings.push({ kind: 'absent', text: `${name}: ${opts.categoryName} 분야에서 거의 등장하지 않았어요. AI가 찾지 못할 가능성이 커요. 직접 찾아보는 편이 빠를 수 있어요.` });
    if (ev.outsideList) warnings.push({ kind: 'domains', text: `${name}: 등장은 했지만 도메인 목록(상위 ${checked?.diet.domainLimit ?? '–'}개)에는 들지 않아 확인할 사이트를 보여 드릴 수 없어요.` });
  }

  // 분야 전체 관측에서 나오는 조건
  if (dataAvailable) {
    const otherRate = pooled(ais, 'other');
    if (otherRate && tierOf(otherRate) !== 'insufficient' && otherRate.low >= RULES.otherWarnLow) {
      warnings.push({ kind: 'other', text: `이 분야 답변의 ${Math.round(otherRate.p * 100)}%에 '기타'로 분류된 출처가 등장했어요. 유형 분류만으로 출처 성격을 단정하기 어려워요.` });
      conditions.push({ id: 'ver-nature', section: 'verify', basis: 'data', text: '출처마다 어떤 성격의 사이트인지(공식 사이트, 리뷰·목록, 언론, 개인 블로그 등) 밝히고, 확인할 수 없으면 "확인 불가"라고 적어 주세요.', reason: `기타 유형 등장률 ${pctText(otherRate)}` });
    }
    const answers = ais.reduce((s, a) => s + a.obs.answers, 0);
    const cited = ais.reduce((s, a) => s + a.obs.citedAnswers, 0);
    if (answers >= RULES.sample.limited && (answers - cited) / answers >= RULES.noCiteWarn) {
      warnings.push({ kind: 'nocite', text: `답변 ${answers}개 중 ${answers - cited}개가 출처를 하나도 인용하지 않았어요.` });
      conditions.push({ id: 'ver-claimurl', section: 'verify', basis: 'data', text: '핵심 주장마다 바로 뒤에 출처 링크를 붙이고, 출처 없이 쓴 문장은 "출처 없음"으로 표시해 주세요.', reason: `출처 없는 답변이 ${Math.round(((answers - cited) / answers) * 100)}%였어요.` });
    }
    for (const t of SELECTABLE_TYPES) {
      if (input.types.includes(t) || !input.types.length) continue;
      const r = pooled(ais, t);
      if (r && tierOf(r) === 'high' && r.low >= RULES.dominantLow)
        conditions.push({ id: `src-notonly:${t}`, section: 'source', basis: 'data', text: `${L(t)} 출처에만 기대지 말고, 요청한 유형의 출처를 함께 찾아 주세요.`, reason: `고르지 않은 ${L(t)} 유형이 ${pctText(r)}로 쏠려 있었어요.` });
    }
  }

  // 관측 도메인 예시 (실데이터만)
  if (input.useDomains) {
    if (opts.demo) warnings.push({ kind: 'demo', text: 'DEMO 도메인은 실제 사이트가 아니라 프롬프트에 넣지 않았어요.' });
    else {
      const picked = evidence.flatMap((e) => e.domains.slice(0, 3).map((d) => d.domain));
      if (picked.length)
        conditions.push({ id: 'ver-domains', section: 'verify', basis: 'data', text: `참고로 다음 사이트에 관련 정보가 있는지 확인해 볼 수 있어요: ${picked.join(', ')}. 실제로 확인한 내용만 인용해 주세요.`, reason: '이 분야에서 실제로 관측된 도메인만 넣었어요.' });
    }
  }

  conditions.push(...BASE);
  for (const text of PURPOSE_COND[input.purpose]) conditions.push({ id: `purpose:${input.purpose}`, section: 'verify', basis: 'base', text, reason: '고른 정보 목적에 맞춘 기본 조건이에요.' });
  for (const x of input.extras)
    conditions.push({
      id: `extra:${x}`,
      section: x === 'table' ? 'style' : x === 'official' || x === 'paper' ? 'source' : 'verify',
      basis: 'user',
      text: EXTRA_COND[x],
      reason: x === 'official' || x === 'paper' ? 'GenRank 9분류로는 관측할 수 없는 조건이라, 관측 근거 없이 선택한 조건으로만 넣었어요.' : '선택한 조건이에요.',
    });
  conditions.push({ id: `level:${input.level}`, section: 'style', basis: 'user', text: LEVEL_COND[input.level], reason: '선택한 설명 수준이에요. 관측 데이터로 검증한 AI 능력이 아니에요.' });

  return { dataUsed: evidence.some((e) => ['high', 'uncertain', 'low', 'near-zero'].includes(e.tier)), scopeLabel, evidence, warnings, conditions, prompt: renderPrompt(input, conditions) };
}

const SECTION_TITLE: Record<Condition['section'], string> = { source: '원하는 출처', verify: '출처 확인 방법', style: '답변 방식' };

export function renderPrompt(input: RecipeInput, conditions: Condition[]): string {
  const q = input.question.trim() || '[여기에 궁금한 내용을 적어 주세요]';
  const lines = [q, '', '아래 조건을 지켜 답해 주세요.'];
  for (const s of ['source', 'verify', 'style'] as const) {
    const items = conditions.filter((c) => c.section === s);
    if (!items.length) continue;
    lines.push('', `[${SECTION_TITLE[s]}]`);
    items.forEach((c, i) => lines.push(`${i + 1}. ${c.text}`));
  }
  return lines.join('\n');
}

/** 고른 유형만 바꾼 '일반 프롬프트'와 비교하기 위한 조건 구조 (유형 이름을 지운 id 목록) */
export const conditionShape = (r: Recipe) => r.conditions.map((c) => c.id.replace(/:[a-z]+$/, '')).sort();

export { tierOf };

/** 유형 고르기 화면에서 미리 보여 줄 등급 (분야 관측 기준) */
export function previewTiers(c: CheckedDiet | null, target: string): Record<SourceType, { rate: Rate | null; tier: Tier }> {
  const ais = c ? scope(c, target) : [];
  return Object.fromEntries(
    SOURCE_TYPES.map((t) => {
      const r = ais.length ? pooled(ais, t) : null;
      return [t, { rate: r, tier: tierOf(r) }];
    }),
  ) as Record<SourceType, { rate: Rate | null; tier: Tier }>;
}
