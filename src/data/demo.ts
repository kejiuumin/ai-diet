// DEMO 데이터: 화면 개발용 임시 값이다. 실제 GenRank.com 데이터가 아니다.
// - 분야 이름에는 모두 '(예시)'를 붙이고, 화면 전체에 DEMO 표시가 뜬다.
// - 도메인은 실제 사이트로 오인되지 않게 예약 최상위 도메인 '.example'만 쓴다.
// - 수치는 분야 key로 정해지는 의사 난수다. 실제 관측 경향을 흉내 낸 것이 아니다.
import { SOURCE_TYPES, type SourceType } from '../domain/sourceTypes';
import { dietIndex, composition, sampleLevel } from '../domain/stats';
import type { Purpose } from '../domain/labels';
import type { AiObservation, AiPanelMember, CategoryDiet, CategoryNode, DataMeta, DataProvider, DomainObservation } from './model';

const PANEL: AiPanelMember[] = [
  { id: 'demo-gpt', name: 'GPT' },
  { id: 'demo-naver-briefing', name: '네이버 AI 브리핑' },
  { id: 'demo-claude', name: 'Claude' },
  { id: 'demo-gemini', name: 'Gemini' },
  { id: 'demo-google-overview', name: '구글 AI 개요' },
  { id: 'demo-naver-mode', name: '네이버 AI 모드' },
];
const PERIOD = '2026-12-20 주 (DEMO)';
/** GenRank week_start 형식(일요일). DEMO 값 */
const WEEK = '2026-12-20';

interface Spec {
  key: string;
  name: string;
  level: 1 | 2 | 3;
  parent: string | null;
  purpose: Purpose;
  /** AI별 답변 수의 기준. null이면 데이터 없음 */
  answers: number | null;
  /** 이 DEMO 분야에서 자주 나오게 할 유형 (화면 상태를 골고루 보이려는 설정) */
  lean: SourceType[];
  composition?: boolean;
}

const S = (key: string, name: string, level: 1 | 2 | 3, parent: string | null, purpose: Purpose, answers: number | null, lean: SourceType[], comp = false): Spec => ({
  key,
  name: `${name} (예시)`,
  level,
  parent,
  purpose,
  answers,
  lean,
  composition: comp,
});

const SPECS: Spec[] = [
  S('demo-food', '음식·음료', 1, null, 'buy', 160, ['portal', 'shopping']),
  S('demo-food-coffee', '커피', 2, 'demo-food', 'buy', 64, ['shopping', 'portal'], true),
  S('demo-food-coffee-beans', '원두', 3, 'demo-food-coffee', 'buy', 34, ['shopping', 'community']),
  S('demo-food-coffee-capsule', '캡슐 커피', 3, 'demo-food-coffee', 'buy', null, []),
  S('demo-food-ramen', '라면', 2, 'demo-food', 'buy', 41, ['portal', 'media']),
  S('demo-food-snack', '과자', 2, 'demo-food', 'buy', 22, ['shopping']),
  S('demo-places', '장소', 1, null, 'place', 150, ['directory', 'portal']),
  S('demo-places-cafe', '카페', 2, 'demo-places', 'place', 120, ['directory', 'portal'], true),
  S('demo-places-cafe-seoul', '서울 카페', 3, 'demo-places-cafe', 'place', 25, ['directory']),
  S('demo-places-museum', '박물관·미술관', 2, 'demo-places', 'place', 18, ['public', 'reference']),
  S('demo-content', '콘텐츠', 1, null, 'content', 90, ['media', 'reference']),
  S('demo-content-film', '한국 영화', 2, 'demo-content', 'content', 36, ['media', 'public']),
  S('demo-content-drama', '한국 드라마', 2, 'demo-content', 'content', 12, ['social']),
  S('demo-services', '서비스', 1, null, 'service', 110, ['community', 'portal']),
  S('demo-services-delivery', '배달 앱', 2, 'demo-services', 'service', 90, ['community', 'media']),
  S('demo-services-telecom', '알뜰폰 요금제의 아주 긴 분야 이름 예시: 데이터 무제한 요금제 비교', 2, 'demo-services', 'service', null, []),
];

// 결정적인 의사 난수 (분야 key마다 같은 결과)
function rng(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const zeros = () => Object.fromEntries(SOURCE_TYPES.map((t) => [t, 0])) as Record<SourceType, number>;

function demoAi(spec: Spec, model: AiPanelMember, i: number): AiObservation {
  const r = rng(`${spec.key}:${model.id}`);
  const base = spec.answers ?? 0;
  const answers = Math.max(0, Math.round(base * (i === 4 ? 0.85 : 0.95 + r() * 0.05)));
  const citedAnswers = Math.round(answers * (i === 4 ? 0.62 : 0.9 + r() * 0.1));
  // AI마다 한두 유형에 기울게 해서 '자주/드물게/거의 없음'이 고루 나오게 한다
  const own = SOURCE_TYPES[Math.floor(r() * 8)];
  const presence = zeros();
  for (const t of SOURCE_TYPES) {
    let p = r() < 0.45 ? 0 : r() * 0.12;
    if (spec.lean.includes(t)) p = 0.35 + r() * 0.55;
    if (t === own) p = Math.max(p, 0.5 + r() * 0.45);
    if (t === 'other') p = 0.15 + r() * (i === 2 || i === 3 ? 0.75 : 0.35);
    presence[t] = Math.min(citedAnswers, Math.round(citedAnswers * p));
  }
  const obs: AiObservation = { model, asked: base, answers, citedAnswers, presence };
  if (spec.composition) {
    const citations = Object.fromEntries(SOURCE_TYPES.map((t) => [t, Math.round(presence[t] * (1 + r() * 2))])) as Record<SourceType, number>;
    obs.citations = citations;
    const shares = composition(citations);
    if (shares) {
      const value = dietIndex(shares);
      const lvl = sampleLevel(citedAnswers);
      obs.index =
        lvl === 'insufficient' || lvl === 'none'
          ? { state: 'hidden', reason: '표본 부족' }
          : lvl === 'limited'
            ? { state: 'reference', value, low: Math.max(0, value - 9), high: Math.min(100, value + 11) }
            : { state: 'shown', value };
    }
  }
  return obs;
}

const DOMAIN_STEM: Record<SourceType, string> = {
  portal: 'portal-blog',
  social: 'video-sns',
  community: 'forum',
  directory: 'map-list',
  shopping: 'shop',
  media: 'news',
  reference: 'wiki',
  public: 'gov-agency',
  other: 'misc-site',
};

function demoDomains(spec: Spec, ais: AiObservation[]): DomainObservation[] {
  const r = rng(`${spec.key}:domains`);
  const out: DomainObservation[] = [];
  for (const t of SOURCE_TYPES) {
    const n = Math.min(6, Math.round(Math.max(...ais.map((a) => a.presence[t])) / 6));
    for (let j = 1; j <= n; j++) {
      const byModel: Record<string, number> = {};
      for (const a of ais) {
        const v = r() < 0.55 ? Math.round(a.presence[t] * r() * (1 / j)) : 0;
        if (v > 0) byModel[a.model.id] = v;
      }
      const answers = Object.values(byModel).reduce((s, v) => s + v, 0);
      if (answers) out.push({ domain: `${DOMAIN_STEM[t]}-${j}.example`, type: t, answers, byModel });
    }
  }
  // 보정 예시 하나: 원래 '기타'였던 도메인을 지도·목록으로 고친 경우
  // 원래 유형(기타)으로 집계된 도메인이므로, AI별 수는 그 AI의 '기타' 등장 답변 수를 넘지 않게 맞춘다
  const fix = out.find((d) => d.type === 'directory');
  if (fix) {
    fix.originalType = 'other';
    for (const a of ais) if (fix.byModel[a.model.id] !== undefined) fix.byModel[a.model.id] = Math.min(fix.byModel[a.model.id], a.presence.other);
    fix.answers = Object.values(fix.byModel).reduce((s, v) => s + v, 0);
  }
  return out.sort((a, b) => b.answers - a.answers).slice(0, 50);
}

const QUESTIONS: Record<Purpose, string[]> = {
  buy: ['가성비 좋은 제품 추천해 줘 (예시 질문)', '처음 사는 사람에게 맞는 제품은? (예시 질문)'],
  place: ['분위기 좋은 곳 추천해 줘 (예시 질문)', '주말에 가기 좋은 곳은? (예시 질문)'],
  content: ['요즘 볼 만한 작품 추천해 줘 (예시 질문)'],
  service: ['많이 쓰는 서비스 비교해 줘 (예시 질문)'],
};

function demoDiet(spec: Spec): CategoryDiet | null {
  if (spec.answers === null) return null;
  const ais = PANEL.map((m, i) => demoAi(spec, m, i));
  return {
    category: NODES.find((n) => n.key === spec.key)!,
    period: PERIOD,
    weekStart: WEEK,
    panel: PANEL,
    unit: '답변 1개 (등장률: 그 유형을 1번 이상 인용한 답변의 비율)',
    source: 'DEMO: 실제 수집 전 화면 확인용',
    ais,
    domains: demoDomains(spec, ais),
    domainLimit: 50,
    corrections: 1,
    sampleQuestions: QUESTIONS[spec.purpose],
  };
}

const NODES: CategoryNode[] = SPECS.map((s) => ({
  key: s.key,
  name: s.name,
  level: s.level,
  parent: s.parent,
  questions: s.answers,
  purpose: s.purpose,
  sample: null,
  metrics: { presence: s.answers !== null, composition: !!s.composition, domains: s.answers !== null },
}));
// 분야 목록의 표본 요약은 실제 식단과 같은 계산에서 나온다
for (const n of NODES) {
  const d = demoDiet(SPECS.find((s) => s.key === n.key)!);
  if (d) {
    const counts = d.ais.map((a) => a.answers).filter((v) => v > 0);
    n.sample = { min: Math.min(...counts), max: Math.max(...counts), models: counts.length };
  }
}

// 화면 검증용 시험 사례: 분야 목록에는 나오지 않고 주소로만 연다 (#/c/demo-case-…)
const CASE = (key: string, name: string): CategoryNode => ({
  key,
  name: `검증 시험: ${name} (예시)`,
  level: 2,
  parent: null,
  questions: 60,
  purpose: 'buy',
  sample: { min: 0, max: 60, models: 6 },
  metrics: { presence: true, composition: false, domains: true },
});
const caseDiet = (key: string, name: string, answers = 60) => {
  const spec = S(key, name, 2, null, 'buy', answers, ['portal']);
  const d = demoDiet(spec)!;
  return { ...d, category: CASE(key, name) };
};
const CASES: Record<string, () => unknown> = {
  // 답이 없는 AI, 등장 수가 인용 수보다 많은 AI, 유형 자료가 빠진 AI
  'demo-case-edge': () => {
    const d = caseDiet('demo-case-edge', '빈 표본과 잘못된 수');
    d.ais[1] = { ...d.ais[1], answers: 0, citedAnswers: 0, presence: zeros() };
    d.ais[2] = { ...d.ais[2], presence: { ...d.ais[2].presence, portal: d.ais[2].citedAnswers + 5 } };
    const p = { ...d.ais[3].presence } as Partial<Record<SourceType, number>>;
    delete p.reference;
    d.ais[3] = { ...d.ais[3], presence: p as Record<SourceType, number> };
    return d;
  },
  // 표본 차이가 크고, 한 AI의 분석 기간이 다르다
  'demo-case-mismatch': () => {
    const d = caseDiet('demo-case-mismatch', '기간 불일치와 표본 차이', 90);
    d.ais[4] = { ...d.ais[4], answers: 20, citedAnswers: 12, presence: Object.fromEntries(SOURCE_TYPES.map((t) => [t, Math.min(12, d.ais[4].presence[t])])) as Record<SourceType, number> };
    d.ais[0] = { ...d.ais[0], period: '2026-12-13 주 (DEMO)', weekStart: '2026-12-13' };
    return d;
  },
  // 모든 AI가 표본 부족
  'demo-case-sparse': () => caseDiet('demo-case-sparse', '모든 AI 표본 부족', 14),
  // 도메인 목록이 빠진 자료 (일부 누락)
  'demo-case-partial': () => {
    const d = caseDiet('demo-case-partial', '도메인 목록 누락');
    return { ...d, domains: undefined };
  },
  // 형식이 깨진 자료: 오류 화면
  'demo-case-broken': () => ({ category: CASE('demo-case-broken', '깨진 자료'), period: 'DEMO', ais: 'not-a-list' }),
  // 불러오기 실패: 네트워크 오류 화면
  'demo-case-error': () => {
    throw new Error('DEMO 불러오기 실패');
  },
};

const META: DataMeta = { period: PERIOD, source: 'DEMO (실제 수집 전)', totalCategories: null, featured: ['demo-places-cafe', 'demo-food-coffee', 'demo-content-film'] };

export const demoProvider: DataProvider = {
  isDemo: true,
  loadMeta: async () => META,
  loadCategories: async () => NODES,
  loadDiet: async (key) => {
    if (CASES[key]) return CASES[key]() as CategoryDiet;
    const spec = SPECS.find((s) => s.key === key);
    return spec ? demoDiet(spec) : null;
  },
  loadProfiles: async () => null,
  loadRankings: async () => null,
  // DEMO용 작은 표: 예시 답변에 나오는 사이트만 (실제 GenRank 표가 아님)
  loadDomainTypes: async () => ({
    source: 'DEMO',
    weekStart: '2026-12-20',
    count: 6,
    types: { portal: ['blog.naver.com'], social: ['youtube.com'], shopping: ['coupang.com'], community: ['clien.net'], public: ['kca.go.kr'], media: ['chosun.com'] },
  }),
};
