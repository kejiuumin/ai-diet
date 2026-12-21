// 수집 원본 → 화면용 정적 데이터 변환. API를 부르지 않고, 원본은 읽기만 한다.
// 실행: node collect/build-data.mjs <collect/raw/수집폴더> [출력 폴더=public/data]
//
// 공개 범위 (GenRank 이용 조건: 지수의 전부·상당 부분을 데이터베이스로 다시 제공하려면 서면 라이선스 필요)
// - 원본 응답을 그대로 옮기지 않는다. 화면에 필요한 값만 가공해 담는다.
// - URL·페이지 제목은 담지 않는다. 도메인은 분야당 상위 DOMAIN_TOP개만 담는다.
// - 출처는 "GenRank.com", 가공·분석 주체는 AI DIET로 표기한다.
//
// 용어 (API 문서 정의)
//   answers[m].answers                 AI m이 그 분야에서 답한 수 = 등장률의 분모
//   answers[m].cited_answers           출처를 1개 이상 인용한 답변 수
//   types[t].by_model[m].responses     유형 t의 사이트를 1개 이상 인용한 답변 수 = 등장률의 분자
//   domains[d].by_model[m].responses   도메인 d를 인용한 답변 수
import { readFileSync, readdirSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const RUN = process.argv[2];
const OUT = resolve(process.argv[3] ?? 'public/data');
if (!RUN || !existsSync(join(RUN, '_report.json'))) {
  console.error('사용법: node collect/build-data.mjs <collect/raw/수집폴더> [출력 폴더]');
  process.exit(1);
}
const DOMAIN_TOP = 20;
const MIN_N = 30; // 잠정 기준: AI 한 곳 답변 30개 미만이면 등급을 매기지 않는다
const TYPES = ['portal', 'social', 'community', 'directory', 'shopping', 'media', 'reference', 'public', 'other'];
/** 화면 이름 (원래 이름은 apiName으로 함께 둔다) */
const KO_NAME = {
  'openai/gpt-6-luna': 'GPT-6 Luna',
  'serpapi/naver-ai-overview': '네이버 AI 브리핑',
  'anthropic/claude-haiku-5.5': 'Claude Haiku 5.5',
  'google/gemini-3.5-flash-lite': 'Gemini 3.5 Flash-Lite',
  'serpapi/google-ai-overview': '구글 AI 개요',
  'serpapi/naver-ai-mode': '네이버 AI 탭',
};
const Z = 1.645;
const wilson = (k, n) => {
  if (!n) return null;
  const p = k / n, d = 1 + (Z * Z) / n, c = p + (Z * Z) / (2 * n), h = Z * Math.sqrt((p * (1 - p)) / n + (Z * Z) / (4 * n * n));
  return { p: round(p), lo: round(Math.max(0, (c - h) / d)), hi: round(Math.min(1, (c + h) / d)) };
};
const round = (x) => Math.round(x * 10000) / 10000;
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const fail = (m) => { console.error('중단: ' + m); process.exit(1); };

// ---------- 원본 읽기 ----------
const report = read(join(RUN, '_report.json'));
if (!report.ok || report.stoppedBy) fail('수집이 정상 완료되지 않았음');
const catsRaw = read(join(RUN, 'probe', 'categories.json')).categories;
const modelsBody = read(join(RUN, 'models.json')).body;
const panelRaw = modelsBody.models;
const PIDS = panelRaw.map((m) => m.model_id);
for (const id of PIDS) if (!KO_NAME[id]) fail(`화면 이름이 없는 AI: ${id}`);
const runs = read(join(RUN, 'runs.json')).body.runs;

const bodies = new Map();
for (const c of catsRaw) {
  const raw = read(join(RUN, 'citations', `${c.key}.json`));
  if (raw.status !== 200 || typeof raw.body !== 'object') fail(`${c.key}: 정상 응답이 아님`);
  if (raw.body.category?.key !== c.key) fail(`${c.key}: 분야 key 불일치`);
  bodies.set(c.key, raw.body);
}
const weeks = [...new Set([...bodies.values()].map((b) => b.week_start).filter(Boolean))].sort();
const WEEK = weeks.at(-1);
const run = runs.find((r) => r.week_start === WEEK);
if (!run || run.status !== 'completed') fail(`${WEEK} 주의 측정이 완료 상태가 아님`);
const methodology = [...new Set([...bodies.values()].map((b) => b.meta?.methodology_version))];
if (methodology.length !== 1) fail('방법론 버전이 섞여 있음');

// ---------- 분야 상태 ----------
const kids = {};
for (const c of catsRaw) if (c.parent_key) (kids[c.parent_key] ??= []).push(c.key);
const statusOf = (b) => {
  if (b.week_start === null) return 'no-observation';
  if (b.week_start !== WEEK) return 'stale';
  const ids = b.answers.map((a) => a.model_id);
  if (PIDS.some((id) => !ids.includes(id)) || ids.some((id) => !PIDS.includes(id))) fail(`${b.category.key}: 현재 주인데 AI 구성이 다름`);
  if (b.types.length !== TYPES.length) fail(`${b.category.key}: 유형 수가 ${b.types.length}`);
  return 'ok';
};

const panel = panelRaw.map((m) => ({ id: m.model_id, name: KO_NAME[m.model_id], apiName: m.name, provider: m.provider, collection: m.collection, webSearch: m.web_search, effectiveFrom: m.effective_from }));
const panelRef = panel.map((m) => ({ id: m.id, name: m.name }));
const periodLabel = (w) => {
  const [y, mo, d] = w.split('-').map(Number);
  return `${y}년 ${mo}월 ${d}일 주`;
};

const categories = [];
const diets = new Map();
for (const c of catsRaw) {
  const b = bodies.get(c.key);
  const status = statusOf(b);
  const node = {
    key: c.key,
    name: c.name_ko,
    level: c.level,
    parent: c.parent_key ?? null,
    questions: status === 'ok' ? Math.max(...b.answers.map((a) => a.asked)) : 0,
    purpose: null,
    sample: null,
    metrics: { presence: status === 'ok', composition: false, domains: status === 'ok' },
    status,
    ...(status === 'stale' ? { lastWeek: b.week_start } : {}),
  };
  if (status === 'ok') {
    const ns = b.answers.map((a) => a.answers);
    node.sample = { min: Math.min(...ns), max: Math.max(...ns), models: ns.filter((n) => n > 0).length };
    node.graded = Math.min(...ns) >= MIN_N;
    const N = ns.reduce((s, v) => s + v, 0);
    const other = b.types.find((t) => t.type === 'other').by_model.reduce((s, m) => s + m.responses, 0);
    node.otherShare = N ? round(other / N) : null;
    diets.set(c.key, {
      category: node,
      period: periodLabel(WEEK),
      weekStart: WEEK,
      panel: panelRef,
      unit: '답변 1개 (등장률: 그 유형을 1번 이상 인용한 답변의 비율)',
      source: 'GenRank.com 데이터를 AI DIET가 가공·분석',
      ais: b.answers.map((a) => {
        const presence = Object.fromEntries(TYPES.map((t) => [t, b.types.find((x) => x.type === t).by_model.find((m) => m.model_id === a.model_id).responses]));
        return { model: { id: a.model_id, name: KO_NAME[a.model_id] }, asked: a.asked, answers: a.answers, citedAnswers: a.cited_answers, presence };
      }),
      domains: b.domains.slice(0, DOMAIN_TOP).map((d) => ({
        domain: d.domain,
        type: d.type,
        answers: d.responses,
        byModel: Object.fromEntries(d.by_model.filter((m) => m.responses > 0).map((m) => [m.model_id, m.responses])),
      })),
      domainLimit: DOMAIN_TOP,
      corrections: 0,
      sampleQuestions: [],
    });
  }
  categories.push(node);
}

// ---------- AI 전체 성향 (리프 분야만: 상위 분야는 하위 분야 질문을 포함하므로 중복 집계를 피한다) ----------
const leaves = categories.filter((c) => c.status === 'ok' && !(kids[c.key] ?? []).some((k) => bodies.get(k).week_start === WEEK));
const leafKeys = leaves.map((c) => c.key);
const cell = (key, id) => {
  const b = bodies.get(key);
  const a = b.answers.find((x) => x.model_id === id);
  return { n: a.answers, asked: a.asked, cited: a.cited_answers, k: Object.fromEntries(b.types.map((t) => [t.type, t.by_model.find((m) => m.model_id === id).responses])) };
};
const profiles = PIDS.map((id) => {
  let n = 0, asked = 0, cited = 0;
  const k = Object.fromEntries(TYPES.map((t) => [t, 0]));
  for (const key of leafKeys) {
    const x = cell(key, id);
    n += x.n; asked += x.asked; cited += x.cited;
    for (const t of TYPES) k[t] += x.k[t];
  }
  const types = Object.fromEntries(TYPES.map((t) => {
    // 분야 단위 일관성: 리프 분야마다 이 AI의 등장률과 다른 AI 평균을 비교
    let higher = 0, lower = 0, equal = 0;
    for (const key of leafKeys) {
      const me = cell(key, id);
      if (!me.n) continue;
      const others = PIDS.filter((o) => o !== id).map((o) => cell(key, o)).filter((o) => o.n > 0).map((o) => o.k[t] / o.n);
      if (!others.length) continue;
      const om = others.reduce((s, v) => s + v, 0) / others.length;
      const mine = me.k[t] / me.n;
      if (mine > om + 1e-12) higher++; else if (mine < om - 1e-12) lower++; else equal++;
    }
    return [t, { k: k[t], n, ...wilson(k[t], n), vsOthers: { higher, lower, equal, of: higher + lower + equal } }];
  }));
  const m = panel.find((p) => p.id === id);
  return { ...m, scope: { categories: leafKeys.length, note: '리프 분야 합산' }, asked, answers: n, citedAnswers: cited, noCite: { k: n - cited, n, ...wilson(n - cited, n) }, types };
});
let allN = 0;
const allK = Object.fromEntries(TYPES.map((t) => [t, 0]));
for (const key of leafKeys) for (const id of PIDS) { const x = cell(key, id); allN += x.n; for (const t of TYPES) allK[t] += x.k[t]; }
const overall = { answers: allN, types: Object.fromEntries(TYPES.map((t) => [t, { k: allK[t], n: allN, p: round(allK[t] / allN) }])), note: '6개 AI 합산(성향이 서로 달라 등급에는 쓰지 않는다)' };

// ---------- 쓰기 ----------
if (existsSync(join(OUT, 'diets'))) rmSync(join(OUT, 'diets'), { recursive: true });
mkdirSync(join(OUT, 'diets'), { recursive: true });
const counts = categories.reduce((m, c) => ((m[c.status] = (m[c.status] ?? 0) + 1), m), {});
const manifest = {
  source: 'GenRank.com',
  attribution: '출처: GenRank.com · AI DIET가 가공·분석한 값이며 GenRank.com의 공식 발표가 아님',
  weekStart: WEEK,
  period: periodLabel(WEEK),
  collectedAt: report.startedAt,
  methodologyVersion: methodology[0],
  apiVersion: [...bodies.values()][0].meta.api_version,
  run: { questionsTotal: run.questions_total, completedAt: run.completed_at },
  panel,
  counts: { total: categories.length, ok: counts.ok ?? 0, noObservation: counts['no-observation'] ?? 0, stale: counts.stale ?? 0, graded: categories.filter((c) => c.graded).length, leaves: leafKeys.length },
  rules: { minAnswersForGrade: MIN_N, ciLevel: 0.9, domainTop: DOMAIN_TOP, provisional: true },
};
const write = (p, v) => writeFileSync(join(OUT, p), JSON.stringify(v));
write('manifest.json', manifest);
write('categories.json', categories);
write('ai-profiles.json', { weekStart: WEEK, profiles, overall });
for (const [key, d] of diets) write(join('diets', `${key}.json`), d);
console.log(JSON.stringify({ out: OUT, week: WEEK, ...manifest.counts, diets: diets.size }, null, 1));
