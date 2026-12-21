// 정보 레시피: 사용자 선택 + 관측 데이터 → 근거, 경고, 조건, 프롬프트.
// 원칙
// - 관측 데이터는 '조건의 세기·경고·확인 방법'을 바꾼다. 유형 이름만 바꿔 끼우지 않는다.
// - 근거는 데이터가 충분한 가장 가까운 단계에서 가져온다: 분야 → 상위 분야 → AI 전체 성향. 어느 단계를 썼는지 밝힌다.
// - AI끼리 출처 성향이 크게 달라 6곳을 합산해 등급을 매기지 않는다. AI를 고르지 않으면, 어느 AI에 붙여 넣어도
//   조건이 약해지지 않게 그 유형을 가장 드물게 인용한 AI를 기준으로 삼는다.
// - 표본이 부족하거나 데이터가 없으면 관측을 근거로 쓰지 않고, 사용자 설정으로만 조건을 넣는다.
// - 프롬프트에 넣는 사이트는 그 분야에서 실제로 관측된 도메인뿐이다. DEMO 도메인은 넣지 않는다.
// - 이 결과는 지난 관측일 뿐, AI가 원하는 출처를 가져온다고 보장하지 않는다. 프롬프트 효과는 검증하지 않았다.
import type { CheckedDiet } from '../data/validate';
import type { AiProfiles, DomainObservation } from '../data/model';
import { SOURCE_TYPE_INFO, SOURCE_TYPES, type SourceType } from './sourceTypes';
import { RULES, isJudged, rate, tierOf, type Rate, type Tier } from './stats';
import { PURPOSE_INFO, TIER_INFO, type Purpose } from './labels';

export type ExplainLevel = 'kids' | 'general' | 'detail' | 'expert';
export const EXPLAIN_LEVELS: { id: ExplainLevel; label: string }[] = [
  { id: 'kids', label: '초등학생도 이해하기 쉽게' },
  { id: 'general', label: '일반적인 설명' },
  { id: 'detail', label: '상세한 설명' },
  { id: 'expert', label: '전문가 수준' },
];

/** 정보 목적: 사용자가 이 정보를 어디에 쓰려는지 */
export type Goal = 'research' | 'learn' | 'work' | 'explore';
export const GOALS: Goal[] = ['research', 'learn', 'work', 'explore'];
export const GOAL_INFO: Record<Goal, { label: string; desc: string }> = {
  research: { label: '학술·연구', desc: '근거와 자료를 꼼꼼히 모으기' },
  learn: { label: '학습·이해', desc: '개념을 배우고 이해하기' },
  work: { label: '업무·실무', desc: '바로 쓸 정보와 판단 근거' },
  explore: { label: '일반 탐색', desc: '여러 선택지와 관점 둘러보기' },
};
const GOAL_COND: Record<Goal, string[]> = {
  research: ['주장마다 근거가 된 자료의 제목, 작성 기관이나 저자, 발표 연도를 적어 주세요.', '자료끼리 내용이 다르면 차이와 각각의 근거를 함께 설명해 주세요.'],
  learn: ['처음 배우는 사람 기준으로 핵심 개념부터 예시를 들어 단계적으로 설명해 주세요.'],
  work: ['결론과 직접 확인해야 할 점을 먼저 정리하고, 정보마다 기준 날짜를 적어 주세요.'],
  explore: ['서로 다른 관점이나 선택지를 함께 보여 주고, 광고·협찬 콘텐츠는 일반 정보와 구분해 주세요.'],
};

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
export const MAX_AVOID = 2;

export interface RecipeInput {
  goal: Goal;
  /** 더 원하는 유형 */
  types: SourceType[];
  /** 줄이고 싶은 유형 */
  avoid: SourceType[];
  level: ExplainLevel;
  extras: Extra[];
  /** 'all' 또는 AI id */
  target: string;
  question: string;
  /** 관측 도메인을 프롬프트에 예시로 넣을지 */
  useDomains: boolean;
}

/** 레시피가 쓸 수 있는 관측 자료 */
export interface RecipeSources {
  /** 고른 분야의 식단 (없으면 null) */
  category: CheckedDiet | null;
  categoryName: string;
  /** 분야의 성격 (장소·구매 등). 분야 특성 조건에 쓴다 */
  categoryPurpose: Purpose | null;
  /** 모든 AI의 답변이 기준 이상인 가장 가까운 상위 분야 */
  parent: CheckedDiet | null;
  parentName: string;
  /** AI별 전체 출처 성향 */
  profiles: AiProfiles | null;
  /** 기간 표기 (전체 성향용) */
  period: string;
  demo: boolean;
}

/**
 * 조건의 근거
 * - data: GenRank 관측으로 정해진 조건 (근거 문구에 단계·기간·범위·표본을 적는다)
 * - user: 사용자가 고른 조건 (관측으로 검증하지 않았다)
 * - goal: 고른 정보 목적(학술·학습·업무·탐색)에 따른 조건
 * - category: 고른 분야의 성격(구매·장소 등)에 따른 조건
 * - safety: 모든 레시피에 들어가는 기본 안전 조건
 */
export type Basis = 'data' | 'user' | 'goal' | 'category' | 'safety';
export const BASIS_LABEL: Record<Basis, string> = { data: '관측 데이터', user: '사용자 선택', goal: '정보 목적', category: '분야 특성', safety: '기본 안전' };

export interface Condition {
  /** 조건 종류 (같은 종류면 같은 id). 유형별 조건은 ':유형' 꼬리가 붙는다 */
  id: string;
  section: 'source' | 'verify' | 'style';
  text: string;
  basis: Basis;
  /** 이 조건을 넣은 이유 */
  reason: string;
  /** 근거의 출처: 관측이면 단계·기간·범위, 아니면 어떤 선택에서 왔는지 */
  source: string;
  types?: SourceType[];
}
export interface Warning {
  kind: 'nodata' | 'missing' | 'sample' | 'fallback' | 'rare' | 'absent' | 'mixed' | 'other' | 'nocite' | 'period' | 'domains' | 'demo';
  text: string;
}

/** 근거 단계: 분야 · 상위 분야 · AI 전체 성향 · 없음 */
export type EvidenceLevel = 'category' | 'parent' | 'global' | 'none';
export const LEVEL_LABEL: Record<EvidenceLevel, string> = { category: '이 분야', parent: '상위 분야', global: 'AI 전체 성향', none: '근거 없음' };
/** 근거 단계 표기: '상위 분야(식품 및 음료)'. AI 전체 성향은 이름이 같아 한 번만 쓴다 */
export const levelText = (level: EvidenceLevel, name: string) => (level === 'global' || !name ? LEVEL_LABEL[level] : `${LEVEL_LABEL[level]}(${name})`);

export interface AiRate {
  id: string;
  name: string;
  rate: Rate | null;
  tier: Tier;
}
export interface TypeEvidence {
  type: SourceType;
  /** 근거로 쓴 단계와 그 이름 (예: '식품 및 음료') */
  level: EvidenceLevel;
  levelName: string;
  /** 등급을 정한 AI (AI를 고르지 않았으면 가장 드물게 인용한 AI) */
  basisAi: string | null;
  rate: Rate | null;
  tier: Tier;
  /** 근거 단계의 AI별 등장률 (근거가 없으면 분야 단계) */
  perAi: AiRate[];
  /** AI마다 판단이 엇갈림 (어떤 AI는 자주, 어떤 AI는 드물게: 구간이 겹치지 않음) */
  mixed: boolean;
  domains: DomainObservation[];
  /** 등장은 했는데 도메인 목록(상위 N개)에는 없음. 목록 자체가 없으면 false */
  outsideList: boolean;
}
/** 단계별 자료 상태 (데이터 충분도 표시용) */
export interface LevelInfo {
  level: Exclude<EvidenceLevel, 'none'>;
  name: string;
  available: boolean;
  /** 판단에 쓸 AI들 중 가장 적은 답변 수 */
  minAnswers: number | null;
  enough: boolean;
}
export interface Recipe {
  dataUsed: boolean;
  scopeLabel: string;
  levels: LevelInfo[];
  evidence: TypeEvidence[];
  avoidEvidence: TypeEvidence[];
  warnings: Warning[];
  conditions: Condition[];
  prompt: string;
}

const L = (t: SourceType) => SOURCE_TYPE_INFO[t].label;
const names = (ts: SourceType[]) => ts.map(L).join('·');
const pctText = (r: Rate) => `${Math.round(r.p * 100)}% (90% 범위 ${Math.round(r.low * 100)}~${Math.round(r.high * 100)}%, 답변 ${r.n.toLocaleString()}개)`;

// ---------- 단계별 AI 등장률 ----------
/** AI를 고르지 않았을 때 기준이 되는 AI: 프롬프트를 붙여 넣을 수 있는 대화형(API 수집) AI. 패널 정보가 없으면(DEMO) 전부 */
export function chatIds(s: Pick<RecipeSources, 'profiles'>): Set<string> | null {
  const ids = s.profiles?.profiles.filter((p) => p.collection === 'api').map((p) => p.id) ?? [];
  return ids.length ? new Set(ids) : null;
}
function inScope(id: string, target: string, chat: Set<string> | null) {
  return target === 'all' ? !chat || chat.has(id) : id === target;
}
function dietAis(c: CheckedDiet, target: string, chat: Set<string> | null = null) {
  return c.ais.filter((a) => a.status === 'ok' && a.periodKey === c.periodKey && inScope(a.obs.model.id, target, chat));
}
function rowsAt(level: EvidenceLevel, s: RecipeSources, target: string, pick: (a: { presence: (t: SourceType) => number | null; answers: number; cited: number }) => [number | null, number]): AiRate[] {
  if (level === 'category' || level === 'parent') {
    const c = level === 'category' ? s.category : s.parent;
    if (!c) return [];
    return dietAis(c, target, chatIds(s)).map((a) => {
      const [k, n] = pick({ presence: (t) => a.presence[t], answers: a.obs.answers, cited: a.obs.citedAnswers });
      const r = k === null ? null : rate(k, n);
      return { id: a.obs.model.id, name: a.obs.model.name, rate: r, tier: tierOf(r) };
    });
  }
  if (level === 'global' && s.profiles) {
    return s.profiles.profiles
      .filter((p) => inScope(p.id, target, chatIds(s)))
      .map((p) => {
        const [k, n] = pick({ presence: (t) => p.types[t].k, answers: p.answers, cited: p.citedAnswers });
        const r = k === null ? null : rate(k, n);
        return { id: p.id, name: p.name, rate: r, tier: tierOf(r) };
      });
  }
  return [];
}
const LEVELS: Exclude<EvidenceLevel, 'none'>[] = ['category', 'parent', 'global'];
const levelName = (l: EvidenceLevel, s: RecipeSources) => (l === 'category' ? s.categoryName : l === 'parent' ? s.parentName : l === 'global' ? 'AI 전체 성향' : '');
/** 모든 AI가 판단할 수 있는 단계인지 (한 AI라도 표본 부족·자료 없음이면 쓰지 않는다: 가장 드문 AI를 놓칠 수 있다) */
const usable = (rows: AiRate[]) => rows.length > 0 && rows.every((r) => r.rate && isJudged(r.tier));

function levelInfos(s: RecipeSources, target: string): LevelInfo[] {
  return LEVELS.map((level) => {
    const rows = rowsAt(level, s, target, (a) => [a.cited, a.answers]);
    const ns = rows.map((r) => r.rate?.n ?? 0);
    const minAnswers = rows.length ? Math.min(...ns) : null;
    return { level, name: levelName(level, s), available: rows.length > 0, minAnswers, enough: minAnswers !== null && minAnswers >= RULES.sample.limited };
  });
}

/** 한 유형의 근거: 판단할 수 있는 가장 가까운 단계에서, 고른 AI(없으면 가장 드물게 인용한 AI)의 등장률 */
function evidenceFor(t: SourceType, s: RecipeSources, target: string): TypeEvidence {
  const pickT = (a: { presence: (t: SourceType) => number | null; answers: number }): [number | null, number] => [a.presence(t), a.answers];
  const categoryRows = rowsAt('category', s, target, pickT);
  let level: EvidenceLevel = 'none';
  let rows = categoryRows;
  for (const l of LEVELS) {
    const r = rowsAt(l, s, target, pickT);
    if (usable(r)) {
      level = l;
      rows = r;
      break;
    }
  }
  const basis = level === 'none' ? null : [...rows].sort((a, b) => a.rate!.p - b.rate!.p)[0];
  const hi = rows.filter((p) => p.tier === 'high' && p.rate);
  const lo = rows.filter((p) => (p.tier === 'low' || p.tier === 'near-zero') && p.rate);
  const mixed = target === 'all' && hi.some((h) => lo.some((l) => h.rate!.low > l.rate!.high));
  const domainSrc = s.category ?? s.parent;
  const domains = (domainSrc?.domains ?? []).filter((d) => d.type === t);
  const catAny = s.category ? dietAis(s.category, target, chatIds(s)).reduce((sum, a) => sum + (a.presence[t] ?? 0), 0) : 0;
  const outsideList = !!s.category?.domainsAvailable && catAny > 0 && domains.length === 0;
  return { type: t, level, levelName: levelName(level, s), basisAi: basis?.name ?? null, rate: basis?.rate ?? null, tier: basis?.tier ?? (categoryRows.length && categoryRows.every((r) => r.rate) ? 'insufficient' : 'none'), perAi: rows, mixed, domains, outsideList };
}

/** 근거 문구: 'GenRank.com 관측 · 단계 · 기간 · AI · 등급: 값' */
function describe(e: TypeEvidence, s: RecipeSources, target: string): string {
  const period = e.level === 'global' ? s.period : e.level === 'parent' ? (s.parent?.diet.period ?? s.period) : (s.category?.diet.period ?? s.period);
  const who = target === 'all' ? `${chatIds(s) ? '대화형 ' : ''}AI ${e.perAi.length}곳 중 가장 드물게 인용한 ${e.basisAi}` : e.basisAi;
  return `${L(e.type)} — ${levelText(e.level, e.levelName)} · ${period} · ${who} · ${TIER_INFO[e.tier].label} ${pctText(e.rate!)}`;
}

interface TypeRule {
  id: string;
  section: Condition['section'];
  text: (n: string) => string;
  reason: string;
}
const TIER_RULES: Partial<Record<Tier, TypeRule[]>> = {
  high: [{ id: 'src-basic', section: 'source', text: (n) => `${n} 출처를 우선 참고해 주세요.`, reason: '관측에서 자주 등장한 유형이라 기본 요청만 넣었어요.' }],
  moderate: [{ id: 'src-prefer', section: 'source', text: (n) => `${n} 출처를 우선 찾아 인용해 주세요.`, reason: '중간 정도로 등장한 유형이라 우선해 달라고 요청했어요.' }],
  uncertain: [{ id: 'src-prefer', section: 'source', text: (n) => `${n} 출처를 우선 찾아 인용해 주세요.`, reason: '등장률 범위가 기준에 걸쳐 자주인지 드물게인지 판단할 수 없어, 우선해 달라는 요청만 넣었어요.' }],
  low: [
    { id: 'src-min1', section: 'source', text: (n) => `${n} 출처를 각각 최소 1개 이상 찾아 인용해 주세요.`, reason: '드물게 등장한 유형이라 최소 개수를 요구했어요.' },
    { id: 'ver-notfound', section: 'verify', text: (n) => `${n} 출처를 찾지 못했다면 찾지 못한 유형을 분명히 적어 주세요.`, reason: '찾지 못한 경우를 숨기지 않게 했어요.' },
    { id: 'ver-nodisguise', section: 'verify', text: (n) => `다른 성격의 출처를 ${n} 출처처럼 소개하지 마세요.`, reason: '부족한 유형을 다른 출처로 채우는 일을 막으려는 조건이에요.' },
  ],
  'near-zero': [
    { id: 'src-exists', section: 'source', text: (n) => `먼저 ${n} 출처가 실제로 있는지 확인해 주세요. 있다면 인용하고, 없다면 없다고 답해 주세요.`, reason: '거의 등장하지 않은 유형이라 존재부터 확인하게 했어요.' },
    { id: 'ver-nosubstitute', section: 'verify', text: (n) => `${n} 출처를 찾지 못했을 때 다른 출처로 대신 채우지 마세요.`, reason: '없는 출처를 지어내거나 바꿔 치는 일을 막으려는 조건이에요.' },
    { id: 'ver-evidence', section: 'verify', text: (n) => `${n} 출처라고 판단한 근거(운영 주체 등)를 한 줄로 밝혀 주세요.`, reason: '드문 유형일수록 분류를 직접 확인하게 했어요.' },
  ],
};

const SAFETY: Omit<Condition, 'source'>[] = [
  { id: 'base-real', section: 'verify', basis: 'safety', text: '실제로 확인할 수 있는 출처만 인용하고, 존재하지 않는 출처나 링크를 만들지 마세요.', reason: '모든 레시피에 들어가는 기본 조건이에요.' },
  { id: 'base-url', section: 'verify', basis: 'safety', text: '인용한 출처마다 원문 링크(URL)를 붙여 주세요.', reason: '직접 확인할 수 있게 하는 기본 조건이에요.' },
  { id: 'base-uncertain', section: 'verify', basis: 'safety', text: '근거가 부족한 내용은 "불확실"이라고 표시해 주세요.', reason: '모든 레시피에 들어가는 기본 조건이에요.' },
];

const PURPOSE_COND: Record<Purpose, string[]> = {
  buy: ['가격과 재고는 확인한 날짜와 판매처를 함께 적어 주세요.'],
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

const JUDGED: Tier[] = ['high', 'moderate', 'uncertain', 'low', 'near-zero'];

export function buildRecipe(input: RecipeInput, s: RecipeSources): Recipe {
  const warnings: Warning[] = [];
  const conditions: Condition[] = [];
  const target = input.target;
  const avoid = input.avoid.filter((t) => !input.types.includes(t));
  const levels = levelInfos(s, target);
  const anyData = levels.some((l) => l.available);
  const targetName = target === 'all' ? null : (rowsAt(anyData ? levels.find((l) => l.available)!.level : 'global', s, target, (a) => [a.cited, a.answers])[0]?.name ?? null);
  const scopeLabel = !anyData ? '관측 데이터 없음' : targetName ? `${targetName}의 답변` : `${chatIds(s) ? '대화형 AI' : 'AI'}별로 보고, 가장 드물게 인용한 AI 기준`;

  if (!anyData) warnings.push({ kind: 'nodata', text: '쓸 수 있는 관측 데이터가 없어요. 아래 프롬프트는 선택한 조건만으로 만들었어요.' });
  if (s.category && !s.category.comparable && target === 'all') {
    const left = s.category.ais.filter((a) => a.status === 'ok' && a.periodKey !== s.category!.periodKey).map((a) => a.obs.model.name);
    if (left.length) warnings.push({ kind: 'period', text: `분석 기간이 다른 ${left.join(', ')}의 자료는 비교에서 뺐어요.` });
  }

  // ---------- 유형별 근거 ----------
  const evidence = input.types.map((t) => evidenceFor(t, s, target));
  const avoidEvidence = avoid.map((t) => evidenceFor(t, s, target));

  // ---------- 원하는 유형: 등급별로 묶어 한 줄씩 ----------
  const byTier = new Map<Tier, typeof evidence>();
  for (const ev of evidence) byTier.set(ev.tier, [...(byTier.get(ev.tier) ?? []), ev]);
  const userTypes: TypeEvidence[] = [];
  for (const [tier, evs] of byTier) {
    const rules = TIER_RULES[tier];
    if (!rules) {
      userTypes.push(...evs);
      continue;
    }
    const ts = evs.map((e) => e.type);
    const src = `GenRank.com 관측 · ${evs.map((e) => describe(e, s, target)).join(' / ')}`;
    for (const r of rules) conditions.push({ id: `${r.id}:${ts.join(',')}`, section: r.section, basis: 'data', text: r.text(names(ts)), reason: r.reason, source: src, types: ts });
  }
  if (userTypes.length) {
    const ts = userTypes.map((e) => e.type);
    conditions.push({ id: `src-user:${ts.join(',')}`, section: 'source', basis: 'user', text: `${names(ts)} 출처를 우선해 주세요.`, reason: '판단할 수 있는 관측이 없어 선택한 조건만 넣었어요.', source: '사용자 선택 (원하는 출처)', types: ts });
  }

  // ---------- 줄이고 싶은 유형 ----------
  if (avoid.length) {
    conditions.push({ id: `src-avoid:${avoid.join(',')}`, section: 'source', basis: 'user', text: `${names(avoid)} 출처는 꼭 필요할 때만 쓰고, 그때도 다른 유형의 출처로 함께 확인해 주세요.`, reason: '줄이고 싶다고 고른 유형이에요.', source: '사용자 선택 (줄일 출처)', types: avoid });
    const heavy = avoidEvidence.filter((e) => e.tier === 'high');
    if (heavy.length) {
      const ts = heavy.map((e) => e.type);
      conditions.push({
        id: `src-avoidhigh:${ts.join(',')}`,
        section: 'source',
        basis: 'data',
        text: `${names(ts)} 출처가 답의 대부분을 차지하지 않게, 다른 유형의 출처를 먼저 찾아 주세요.`,
        reason: '줄이고 싶은 유형이 관측에서 자주 등장해, 더 분명하게 요청했어요.',
        source: `GenRank.com 관측 · ${heavy.map((e) => describe(e, s, target)).join(' / ')}`,
        types: ts,
      });
    }
  }

  // ---------- 경고 (같은 종류는 한 줄로 묶는다) ----------
  const group = (evs: TypeEvidence[], key: (e: TypeEvidence) => string) => {
    const m = new Map<string, TypeEvidence[]>();
    for (const e of evs) m.set(key(e), [...(m.get(key(e)) ?? []), e]);
    return [...m.values()];
  };
  const tnames = (evs: TypeEvidence[]) => names(evs.map((e) => e.type));
  for (const ev of evidence.filter((e) => e.level === 'none')) {
    const name = L(ev.type);
    const cat = ev.perAi;
    if (cat.some((r) => r.rate === null)) warnings.push({ kind: 'missing', text: `${name}: 일부 AI의 자료가 빠져 있어요. '0건'이 아니라 '알 수 없음'이에요.` });
    else if (cat.length) warnings.push({ kind: 'sample', text: `${name}: 이 분야는 AI당 답변이 ${Math.min(...cat.map((r) => r.rate?.n ?? 0))}개뿐이고(기준 ${RULES.sample.limited}개), 더 넓은 관측도 없어 관측을 조건에 반영하지 않았어요.` });
  }
  if (s.category)
    for (const evs of group(evidence.filter((e) => e.level === 'parent' || e.level === 'global'), (e) => e.level))
      warnings.push({ kind: 'fallback', text: `${tnames(evs)}: ${s.categoryName} 분야는 답변이 적어(기준 ${RULES.sample.limited}개 미만) ${levelText(evs[0].level, evs[0].levelName)} 관측을 근거로 썼어요. 이 분야와 다를 수 있어요.` });
  const whereOf = (e: TypeEvidence) => (e.level === 'global' ? '전체 분야' : `${e.levelName} 분야`);
  for (const evs of group(evidence.filter((e) => e.tier === 'low' || e.tier === 'near-zero'), (e) => `${e.tier}|${e.level}|${e.basisAi}`)) {
    const e = evs[0];
    const who = target === 'all' ? `${e.basisAi}의 답변에` : '';
    if (e.tier === 'low') warnings.push({ kind: 'rare', text: `${tnames(evs)}: ${whereOf(e)}에서 ${who} 드물게 등장했어요. 원하는 출처를 얻기 어려울 수 있어 조건을 강화했어요.`.replace(/\s+/g, ' ') });
    else warnings.push({ kind: 'absent', text: `${tnames(evs)}: ${whereOf(e)}에서 ${who} 거의 등장하지 않았어요. AI가 찾지 못할 가능성이 커요. 직접 찾아보는 편이 빠를 수 있어요.`.replace(/\s+/g, ' ') });
  }
  for (const ev of evidence.filter((e) => e.mixed)) {
    const hi = ev.perAi.filter((p) => p.tier === 'high').map((p) => p.name);
    const lo = ev.perAi.filter((p) => p.tier === 'low' || p.tier === 'near-zero').map((p) => p.name);
    warnings.push({ kind: 'mixed', text: `${L(ev.type)}: AI마다 크게 달라요(자주: ${hi.join(', ')} / 드물게: ${lo.join(', ')}). 쓰려는 AI를 고르면 그 AI에 맞춰 조건이 바뀌어요.` });
  }
  const outside = evidence.filter((e) => e.outsideList);
  if (outside.length) warnings.push({ kind: 'domains', text: `${tnames(outside)}: 등장은 했지만 도메인 목록(상위 ${s.category?.diet.domainLimit ?? '–'}개)에는 들지 않아 확인할 사이트를 보여 드릴 수 없어요.` });

  // ---------- 분야 전체 관측에서 나오는 조건: 판단할 수 있는 가장 가까운 단계 ----------
  const frame = LEVELS.find((l) => usable(rowsAt(l, s, target, (a) => [a.cited, a.answers])));
  if (frame) {
    const fName = levelText(frame, levelName(frame, s));
    const worst = (rows: AiRate[]) => [...rows].filter((r) => r.rate && isJudged(r.tier)).sort((a, b) => b.rate!.p - a.rate!.p)[0];
    const other = worst(rowsAt(frame, s, target, (a) => [a.presence('other'), a.answers]));
    if (other && other.rate!.low >= RULES.otherWarnLow) {
      warnings.push({ kind: 'other', text: `${fName} 관측에서 ${other.name} 답변의 ${Math.round(other.rate!.p * 100)}%에 '기타'로 분류된 출처가 등장했어요. 유형 분류만으로 출처 성격을 단정하기 어려워요.` });
      conditions.push({
        id: 'ver-nature',
        section: 'verify',
        basis: 'data',
        text: '출처마다 어떤 성격의 사이트인지(공식 사이트, 리뷰·목록, 언론, 개인 블로그 등)와 그렇게 본 근거를 밝히고, 확인할 수 없으면 "확인 불가"라고 적어 주세요.',
        reason: "'기타' 출처가 많아 유형만으로는 성격을 알 수 없어요.",
        source: `GenRank.com 관측 · ${fName} · ${other.name} · 기타 등장률 ${pctText(other.rate!)}`,
      });
    }
    const nc = worst(rowsAt(frame, s, target, (a) => [a.answers - a.cited, a.answers]));
    if (nc && nc.rate!.p >= RULES.noCiteWarn) {
      warnings.push({ kind: 'nocite', text: `${fName} 관측에서 ${nc.name} 답변의 ${Math.round(nc.rate!.p * 100)}%가 출처를 하나도 인용하지 않았어요.` });
      conditions.push({
        id: 'ver-claimurl',
        section: 'verify',
        basis: 'data',
        text: '핵심 주장마다 바로 뒤에 출처 링크를 붙이고, 출처 없이 쓴 문장은 "출처 없음"으로 표시해 주세요.',
        reason: '출처 없이 답한 경우가 많아, 주장마다 링크를 요구했어요.',
        source: `GenRank.com 관측 · ${fName} · ${nc.name} · 인용 없는 답변 ${pctText(nc.rate!)}`,
      });
    }
    if (input.types.length)
      for (const t of SELECTABLE_TYPES) {
        if (input.types.includes(t) || avoid.includes(t)) continue;
        const rows = rowsAt(frame, s, target, (a) => [a.presence(t), a.answers]).filter((r) => r.tier === 'high' && r.rate!.low >= RULES.dominantLow);
        if (rows.length)
          conditions.push({
            id: `src-notonly:${t}`,
            section: 'source',
            basis: 'data',
            text: `${L(t)} 출처에만 기대지 말고, 요청한 유형의 출처를 함께 찾아 주세요.`,
            reason: `고르지 않은 ${L(t)} 유형으로 쏠려 있었어요.`,
            source: `GenRank.com 관측 · ${fName} · ${rows.map((r) => `${r.name} ${pctText(r.rate!)}`).join(' / ')}`,
            types: [t],
          });
      }
  }

  // ---------- 관측 도메인 예시 (실데이터만) ----------
  if (input.useDomains) {
    if (s.demo) warnings.push({ kind: 'demo', text: 'DEMO 도메인은 실제 사이트가 아니라 프롬프트에 넣지 않았어요.' });
    else {
      const picked = evidence.flatMap((e) => e.domains.slice(0, 3).map((d) => d.domain));
      if (picked.length)
        conditions.push({
          id: 'ver-domains',
          section: 'verify',
          basis: 'data',
          text: `참고로 다음 사이트에 관련 정보가 있는지 확인해 볼 수 있어요: ${picked.join(', ')}. 실제로 확인한 내용만 인용해 주세요.`,
          reason: '이 분야에서 실제로 관측된 도메인만 넣었어요.',
          source: `GenRank.com 관측 · ${s.categoryName} · 도메인 목록(상위 ${s.category?.diet.domainLimit ?? '–'}개)`,
        });
    }
  }

  // ---------- 기본 안전, 목적, 분야 특성, 사용자 설정 ----------
  conditions.push(...SAFETY.map((c) => ({ ...c, source: 'AI DIET 기본 조건' })));
  GOAL_COND[input.goal].forEach((text, i) =>
    conditions.push({ id: `goal:${input.goal}:${i}`, section: input.goal === 'research' ? 'verify' : 'style', basis: 'goal', text, reason: '고른 정보 목적에 맞춘 조건이에요.', source: `정보 목적: ${GOAL_INFO[input.goal].label}` }),
  );
  if (s.categoryPurpose)
    PURPOSE_COND[s.categoryPurpose].forEach((text, i) =>
      conditions.push({ id: `purpose:${s.categoryPurpose}:${i}`, section: 'verify', basis: 'category', text, reason: '고른 분야의 성격에 맞춘 조건이에요.', source: `분야 특성: ${s.categoryName} (${PURPOSE_INFO[s.categoryPurpose!].label})` }),
    );
  for (const x of input.extras) {
    const unobservable = x === 'official' || x === 'paper';
    conditions.push({
      id: `extra:${x}`,
      section: x === 'table' ? 'style' : unobservable ? 'source' : 'verify',
      basis: 'user',
      text: EXTRA_COND[x],
      reason: unobservable ? 'GenRank 9분류로는 관측할 수 없는 조건이라, 관측 근거 없이 선택한 조건으로만 넣었어요.' : '선택한 조건이에요.',
      source: '사용자 선택 (추가 조건)',
    });
  }
  conditions.push({ id: `level:${input.level}`, section: 'style', basis: 'user', text: LEVEL_COND[input.level], reason: '선택한 설명 수준이에요. 관측 데이터로 검증한 AI 능력이 아니에요.', source: '사용자 선택 (설명 수준)' });

  const final = resolveConflicts(conditions);
  return {
    dataUsed: [...evidence, ...avoidEvidence].some((e) => JUDGED.includes(e.tier)),
    scopeLabel,
    levels,
    evidence,
    avoidEvidence,
    warnings,
    conditions: final,
    prompt: renderPrompt(input, final),
  };
}

/**
 * 겹치거나 부딪치는 조건 정리. 더 강한 조건이 약한 조건을 포함하면 약한 것을 뺀다.
 * - '주장마다 링크'(ver-claimurl)는 '출처마다 링크'(base-url)를 포함한다.
 * - '출처 성격과 근거 밝히기'(ver-nature)는 드문 유형의 '판단 근거 밝히기'(ver-evidence)를 포함한다.
 * - 같은 문장은 한 번만 쓴다.
 */
export function resolveConflicts(list: Condition[]): Condition[] {
  const has = (prefix: string) => list.some((c) => c.id === prefix || c.id.startsWith(`${prefix}:`));
  const drop = new Set<string>();
  if (has('ver-claimurl')) drop.add('base-url');
  if (has('ver-nature')) list.filter((c) => c.id.startsWith('ver-evidence:')).forEach((c) => drop.add(c.id));
  const seen = new Set<string>();
  return list.filter((c) => {
    if (drop.has(c.id) || seen.has(c.text)) return false;
    seen.add(c.text);
    return true;
  });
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
export const conditionShape = (r: Recipe) => r.conditions.map((c) => c.id.replace(/:[a-z,-]+$/, '').replace(/^((?:purpose|goal):[a-z]+):\d+$/, '$1')).sort();

export { tierOf };

/** 유형 고르기 화면에서 미리 보여 줄 근거 (단계·등급) */
export function previewTiers(s: RecipeSources, target: string): Record<SourceType, Pick<TypeEvidence, 'level' | 'levelName' | 'rate' | 'tier' | 'basisAi'>> {
  return Object.fromEntries(
    SOURCE_TYPES.map((t) => {
      const e = evidenceFor(t, s, target);
      return [t, { level: e.level, levelName: e.levelName, rate: e.rate, tier: e.tier, basisAi: e.basisAi }];
    }),
  ) as Record<SourceType, Pick<TypeEvidence, 'level' | 'levelName' | 'rate' | 'tier' | 'basisAi'>>;
}
