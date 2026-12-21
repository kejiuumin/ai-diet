// 종합 분석 (읽기 전용). 원본: collect/raw/<run>/. 결과: scratchpad/analysis/.
// 용어: n = answers[m].answers (그 AI가 그 분야에서 실제로 답한 수, API 정의)
//       k_t = types[t].by_model[m].responses (유형 t의 사이트를 1개 이상 인용한 답변 수, API 정의)
//       등장률 = k_t / n.  인용 구성비(유형별 인용 수 / 전체 인용 수)는 이 자료로 계산하지 않는다.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const [RUN, OUT] = process.argv.slice(2);
const CUR = '2026-12-20';
const TYPES = ['portal', 'social', 'community', 'directory', 'shopping', 'media', 'reference', 'public', 'other'];
const Z = 1.645;
const wilson = (k, n) => { if (!n) return null; const p = k / n, d = 1 + Z * Z / n, c = p + Z * Z / (2 * n), h = Z * Math.sqrt(p * (1 - p) / n + Z * Z / (4 * n * n)); return { p, lo: Math.max(0, (c - h) / d), hi: Math.min(1, (c + h) / d) }; };
const tier = (k, n) => { if (n < 30) return 'insufficient'; const r = wilson(k, n); if (r.hi < 0.05) return 'near-zero'; if (r.hi < 0.15) return 'low'; if (r.lo >= 0.30) return 'high'; if (r.lo >= 0.15 && r.hi < 0.30) return 'moderate'; return 'uncertain'; };
const qt = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * p, f = Math.floor(i); return s[f] + (s[Math.ceil(i)] - s[f]) * (i - f); };
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10), pc = (x) => (x == null ? null : Math.round(x * 1000) / 10);
const dist = (a) => ({ count: a.length, mean: r1(a.reduce((s, v) => s + v, 0) / (a.length || 1)), min: r1(qt(a, 0)), p25: r1(qt(a, 0.25)), median: r1(qt(a, 0.5)), p75: r1(qt(a, 0.75)), p90: r1(qt(a, 0.9)), max: r1(qt(a, 1)) });
const cnt = (m, k) => (m[k] = (m[k] ?? 0) + 1);

const cats = JSON.parse(readFileSync(join(RUN, 'probe', 'categories.json'), 'utf8')).categories;
const catBy = new Map(cats.map((c) => [c.key, c]));
const panel = JSON.parse(readFileSync(join(RUN, 'models.json'), 'utf8')).body.models;
const PIDS = panel.map((m) => m.model_id);
const NAME = Object.fromEntries(panel.map((m) => [m.model_id, m.name]));
const runs = JSON.parse(readFileSync(join(RUN, 'runs.json'), 'utf8')).body.runs;

const R = { formulas: {}, states: {}, stateLists: {}, values: {}, sample: {}, types: {}, quality: {}, stats: {}, hierarchy: {} };
R.formulas = {
  n: 'answers[m].answers (AI m이 그 분야에서 답한 수)',
  presence: 'types[t].by_model[m].responses ÷ answers[m].answers',
  pooledAiMicro: 'Σ_분야 responses ÷ Σ_분야 answers (같은 AI, 리프 분야만 — 상위 분야는 하위 분야를 포함할 수 있어 이중 집계 방지)',
  noCite: '(answers − cited_answers) ÷ answers',
  catMinN: '분야 안 6개 AI의 n 중 최솟값 (n=0 AI 포함)',
  catMaxN: '분야 안 6개 AI의 n 중 최댓값 = 레시피 합산의 유효 표본',
};

// ---------- 1. 분야 상태 ----------
const cur = []; // 현재 주 + 구조 완전
for (const key of cats.map((c) => c.key)) {
  const raw = JSON.parse(readFileSync(join(RUN, 'citations', key + '.json'), 'utf8'));
  const b = raw.body;
  let state;
  const why = [];
  if (raw.status !== 200) state = 'failed';
  else if (b.week_start === null) state = 'no-observation';
  else if (b.week_start !== CUR) state = 'stale-week';
  else {
    const am = new Map((b.answers ?? []).map((a) => [a.model_id, a]));
    if (!Array.isArray(b.answers) || !b.answers.length) why.push('answers 비어 있음');
    for (const id of PIDS) if (!am.has(id)) why.push(`answers에 ${id} 없음`);
    for (const id of am.keys()) if (!PIDS.includes(id)) why.push(`패널 밖 AI ${id}`);
    const ts = new Set((b.types ?? []).map((t) => t.type));
    for (const t of TYPES) if (!ts.has(t)) why.push(`types에 ${t} 없음`);
    for (const t of b.types ?? []) for (const id of PIDS) if (!(t.by_model ?? []).some((m) => m.model_id === id)) why.push(`${t.type}.by_model에 ${id} 없음`);
    for (const a of b.answers ?? []) for (const f of ['asked', 'answers', 'cited_answers']) if (!Number.isInteger(a[f]) || a[f] < 0) why.push(`${a.model_id}.${f}=${a[f]}`);
    state = why.length ? 'incomplete' : 'analyzable';
  }
  cnt(R.states, state);
  (R.stateLists[state] ??= []).push(why.length ? `${key}: ${why.slice(0, 3).join('; ')}` : key);
  if (state === 'analyzable') cur.push({ key, level: catBy.get(key).level, b });
}
for (const s of ['no-observation', 'stale-week']) R.stateLists[s + 'ByLevel'] = (R.stateLists[s] ?? []).reduce((m, k) => (cnt(m, catBy.get(k).level), m), {});

// 값 종류: 0 / null / 필드 없음 (분석 가능 분야)
const vk = {};
const tally = (path, v) => { const s = (vk[path] ??= { present: 0, zero: 0, null: 0, missing: 0 }); if (v === undefined) s.missing++; else if (v === null) s.null++; else if (v === 0) s.zero++; else s.present++; };
for (const { b } of cur) {
  for (const a of b.answers) for (const f of ['asked', 'answers', 'cited_answers']) tally('answers[].' + f, a[f]);
  for (const t of b.types) for (const m of t.by_model) for (const f of ['responses', 'questions', 'answers']) tally('types[].by_model[].' + f, m[f]);
  for (const d of b.domains) for (const f of ['responses', 'questions', 'models', 'type']) tally('domains[].' + f, d[f]);
}
R.values = vk;

// ---------- 계층: 상위 분야가 하위를 포함하는가 ----------
const byKey = new Map(cur.map((c) => [c.key, c]));
const kids = {};
for (const c of cats) if (c.parent_key) (kids[c.parent_key] ??= []).push(c.key);
let parentEqSum = 0, parentGtSum = 0, parentLtSum = 0; const ex = [];
for (const c of cur) {
  const ch = (kids[c.key] ?? []).map((k) => byKey.get(k)).filter(Boolean);
  if (!ch.length) continue;
  const id = PIDS[0];
  const pa = c.b.answers.find((a) => a.model_id === id).asked;
  const sa = ch.reduce((s, x) => s + x.b.answers.find((a) => a.model_id === id).asked, 0);
  if (pa === sa) parentEqSum++; else if (pa > sa) parentGtSum++; else parentLtSum++;
  if (ex.length < 4) ex.push({ parent: c.key, level: c.level, parentAsked: pa, childrenAskedSum: sa, children: ch.length });
}
const leaves = cur.filter((c) => !(kids[c.key] ?? []).length);
R.hierarchy = { note: `${PIDS[0]} 기준 asked 비교`, parentEqualsChildrenSum: parentEqSum, parentGreater: parentGtSum, parentLess: parentLtSum, examples: ex, leafCategories: leaves.length, leafAskedSumGPT: leaves.reduce((s, c) => s + c.b.answers.find((a) => a.model_id === PIDS[0]).asked, 0), runQuestionsTotal: runs.find((r) => r.week_start === CUR)?.questions_total, categoryListQuestions: { leafSum: leaves.reduce((s, c) => s + catBy.get(c.key).questions, 0) } };

// ---------- 2. 표본 ----------
const cell = []; // {key, level, id, asked, n, cited}
for (const c of cur) for (const a of c.b.answers) cell.push({ key: c.key, level: c.level, id: a.model_id, asked: a.asked, n: a.answers, cited: a.cited_answers });
const perCat = cur.map((c) => { const ns = c.b.answers.map((a) => a.answers); return { key: c.key, level: c.level, min: Math.min(...ns), max: Math.max(...ns), questions: catBy.get(c.key).questions, regional: catBy.get(c.key).regional_questions }; });
const th = (arr, f) => Object.fromEntries([10, 30, 50, 80].map((t) => [`>=${t}`, { count: arr.filter((x) => f(x) >= t).length, pct: pc(arr.filter((x) => f(x) >= t).length / arr.length) }]));
R.sample = {
  denominatorCategories: cur.length,
  cellAnswers: dist(cell.map((x) => x.n)),
  cellCited: dist(cell.map((x) => x.cited)),
  cellAsked: dist(cell.map((x) => x.asked)),
  catMinN: dist(perCat.map((x) => x.min)),
  catMaxN: dist(perCat.map((x) => x.max)),
  thresholdsByMinN: th(perCat, (x) => x.min),
  thresholdsByMaxN: th(perCat, (x) => x.max),
  thresholdsCells: th(cell, (x) => x.n),
  byLevel: Object.fromEntries([1, 2, 3].map((l) => { const p = perCat.filter((x) => x.level === l); return [l, { categories: p.length, maxN: dist(p.map((x) => x.max)), thresholdsByMaxN: th(p, (x) => x.max) }]; })),
  perAi: Object.fromEntries(PIDS.map((id) => { const c = cell.filter((x) => x.id === id); const A = c.reduce((s, x) => s + x.asked, 0), N = c.reduce((s, x) => s + x.n, 0), C = c.reduce((s, x) => s + x.cited, 0); return [NAME[id], { answers: dist(c.map((x) => x.n)), zeroAnswerCategories: c.filter((x) => x.n === 0).length, askedGtAnswersCategories: c.filter((x) => x.asked > x.n).length, sumAsked: A, sumAnswers: N, answerRate: pc(N / A), sumCited: C, citedRate: pc(C / N), noCiteRate: pc((N - C) / N) }]; })),
};
const lf = leaves.map((c) => c.key);
R.sample.leafOnlyPerAiNote = '아래 per-AI 합계는 모든 분석 가능 분야 합계(상위 분야 중복 포함). 리프만의 합계는 types 섹션 참고';

// ---------- 3. 유형 ----------
const leafCur = leaves;
const micro = {};
for (const id of PIDS) {
  let N = 0; const K = Object.fromEntries(TYPES.map((t) => [t, 0]));
  for (const c of leafCur) { N += c.b.answers.find((a) => a.model_id === id).answers; for (const t of c.b.types) K[t.type] += t.by_model.find((m) => m.model_id === id).responses; }
  micro[NAME[id]] = { leafAnswers: N, ...Object.fromEntries(TYPES.map((t) => [t, pc(K[t] / N)])) };
}
let allN = 0; const allK = Object.fromEntries(TYPES.map((t) => [t, 0]));
for (const c of leafCur) for (const id of PIDS) { allN += c.b.answers.find((a) => a.model_id === id).answers; for (const t of c.b.types) allK[t.type] += t.by_model.find((m) => m.model_id === id).responses; }
micro['전체 6개 AI'] = { leafAnswers: allN, ...Object.fromEntries(TYPES.map((t) => [t, pc(allK[t] / allN)])) };
// AI별 특이: 다른 5개 AI의 합산 대비
const distinct = [];
for (const t of TYPES) for (const id of PIDS) {
  const me = micro[NAME[id]][t]; let oN = 0, oK = 0;
  for (const c of leafCur) for (const o of PIDS) if (o !== id) { oN += c.b.answers.find((a) => a.model_id === o).answers; oK += c.b.types.find((x) => x.type === t).by_model.find((m) => m.model_id === o).responses; }
  const others = pc(oK / oN);
  if (me - others >= 10 && me >= 1.8 * others) distinct.push({ ai: NAME[id], type: t, ai_pct: me, others_pct: others, kind: '유독 높음' });
  if (me < 2 && others >= 5) distinct.push({ ai: NAME[id], type: t, ai_pct: me, others_pct: others, kind: '거의 없음' });
}
// 분야별(분야 단위) 등장률 분포: 6개 AI 합산 등장률 = Σ_m k / Σ_m n
const catPooled = cur.map((c) => { const N = c.b.answers.reduce((s, a) => s + a.answers, 0); const o = { key: c.key, level: c.level, N, maxN: Math.max(...c.b.answers.map((a) => a.answers)) }; for (const t of c.b.types) o[t.type] = N ? t.by_model.reduce((s, m) => s + m.responses, 0) / N : null; return o; });
R.types = {
  formula: '리프 분야만 합산. AI별 = Σ responses ÷ Σ answers; 전체 = 6개 AI 전부 합산. 단위 %',
  leafCategories: leafCur.length,
  microByAi: micro,
  distinct,
  categoryPooledDistribution: Object.fromEntries(TYPES.map((t) => [t, (() => { const v = catPooled.filter((x) => x.N > 0).map((x) => x[t] * 100); return { ...dist(v), zeroCategories: v.filter((x) => x === 0).length }; })()])),
  categoryPooledDenominator: '분야 단위 = Σ_6AI responses ÷ Σ_6AI answers, 분석 가능 분야 전부(N>0)',
  other: (() => { const v = catPooled.filter((x) => x.N > 0); const top = [...v].sort((a, b) => b.other - a.other).slice(0, 10).map((x) => ({ key: x.key, name: catBy.get(x.key).name_ko, other_pct: pc(x.other), N: x.N })); return { ge50: v.filter((x) => x.other >= 0.5).length, ge30: v.filter((x) => x.other >= 0.3).length, of: v.length, top, byLevel1Root: (() => { const root = (k) => { let c = catBy.get(k); while (c.parent_key) c = catBy.get(c.parent_key); return c.name_ko; }; const g = {}; for (const x of v) { const r = root(x.key); (g[r] ??= []).push(x.other); } return Object.fromEntries(Object.entries(g).map(([r, a]) => [r, { categories: a.length, medianOtherPct: pc(qt(a, 0.5)) }])); })() }; })(),
};
// responses vs questions (by_model)
let rq = { equal: 0, responsesGt: 0, responsesLt: 0 };
for (const c of cur) for (const t of c.b.types) for (const m of t.by_model) { if (m.responses === m.questions) rq.equal++; else if (m.responses > m.questions) rq.responsesGt++; else rq.responsesLt++; }
R.types.responsesVsQuestions = rq;

// ---------- 4. 품질 ----------
let dEq = 0, dDiff = 0; const dEx = [];
let presGtCited = 0, citedGtN = 0, nGtAsked = 0;
for (const c of cur) {
  for (const a of c.b.answers) { if (a.cited_answers > a.answers) citedGtN++; if (a.answers > a.asked) nGtAsked++; }
  for (const t of c.b.types) for (const m of t.by_model) {
    const a = c.b.answers.find((x) => x.model_id === m.model_id);
    if (m.answers === a.answers) dEq++; else { dDiff++; if (dEx.length < 5) dEx.push({ key: c.key, type: t.type, model: m.model_id, by_model_answers: m.answers, answers: a.answers, asked: a.asked }); }
    if (m.responses > a.cited_answers) presGtCited++;
  }
}
// 도메인 상위 50
const domN = cur.map((c) => c.b.domains.length);
let typeNoDomain = 0, typeWithPresence = 0; const tnd = {};
let domSumMismatch = 0, domGtType = 0, domModelsMismatch = 0;
for (const c of cur) {
  const pooledK = Object.fromEntries(c.b.types.map((t) => [t.type, t.by_model.reduce((s, m) => s + m.responses, 0)]));
  const maxTypeKByModel = Object.fromEntries(c.b.types.map((t) => [t.type, Object.fromEntries(t.by_model.map((m) => [m.model_id, m.responses]))]));
  const domTypes = new Set(c.b.domains.map((d) => d.type));
  for (const t of TYPES) if (pooledK[t] > 0) { typeWithPresence++; if (!domTypes.has(t)) { typeNoDomain++; cnt(tnd, t); } }
  for (const d of c.b.domains) {
    const s = d.by_model.reduce((x, m) => x + m.responses, 0);
    if (s !== d.responses) domSumMismatch++;
    if (d.models !== d.by_model.filter((m) => m.responses > 0).length) domModelsMismatch++;
    for (const m of d.by_model) if (maxTypeKByModel[d.type]?.[m.model_id] !== undefined && m.responses > maxTypeKByModel[d.type][m.model_id]) { domGtType++; break; }
  }
}
// 50개 제한: 50개인 분야에서 50번째 도메인의 responses
const capped = cur.filter((c) => c.b.domains.length >= 50);
R.quality = {
  denominatorEquality: { formula: 'types[].by_model[].answers === answers[].answers (같은 분야·AI)', equal: dEq, differ: dDiff, examples: dEx },
  relations: { citedGtAnswers: citedGtN, answersGtAsked: nGtAsked, typeResponsesGtCited: presGtCited, of: `AI 칸 ${cell.length}개 / 유형×AI 칸 ${cur.length * 54}개` },
  domains: {
    perCategory: dist(domN), capped50: capped.length, of: cur.length,
    capped50LastDomainResponses: dist(capped.map((c) => Math.min(...c.b.domains.map((d) => d.responses)))),
    typesPresentButNoDomainInList: { count: typeNoDomain, of: typeWithPresence, byType: tnd, formula: '분야에서 그 유형 등장 답변(6AI 합) > 0인데 도메인 목록에 그 유형 도메인이 하나도 없는 경우' },
    domainResponsesNeSumByModel: domSumMismatch, domainModelsNeCount: domModelsMismatch, domainByModelGtTypeResponses: domGtType, domainsTotal: cur.reduce((s, c) => s + c.b.domains.length, 0),
  },
  regional: { categoriesWithRegionalQuestions: perCat.filter((x) => x.regional > 0).length, of: perCat.length, regionalShare: dist(perCat.filter((x) => x.regional > 0).map((x) => (x.regional / x.questions) * 100)), note: 'categories.json의 questions·regional_questions. 응답 meta.scope=national' },
  questionsVsAsked: (() => { let eq = 0, diff = 0; const e = []; for (const c of cur) { const q = catBy.get(c.key).questions, a = Math.max(...c.b.answers.map((x) => x.asked)); if (q === a) eq++; else { diff++; if (e.length < 5) e.push({ key: c.key, listQuestions: q, maxAsked: a, regional: catBy.get(c.key).regional_questions }); } } return { equal: eq, differ: diff, examples: e }; })(),
  panelInCurrentWeek: [...new Set(cur.flatMap((c) => c.b.answers.map((a) => a.model_id)))],
  weeksAvailable: dist(cur.map((c) => c.b.weeks.length)),
};

// ---------- 5. 통계 ----------
const tiers = {}; const tiersPooled = {};
for (const c of cur) for (const t of c.b.types) for (const m of t.by_model) { const n = c.b.answers.find((a) => a.model_id === m.model_id).answers; cnt(tiers, tier(m.responses, n)); }
for (const c of cur) { const nEff = Math.max(...c.b.answers.map((a) => a.answers)); const N = c.b.answers.reduce((s, a) => s + a.answers, 0); for (const t of c.b.types) { const K = t.by_model.reduce((s, m) => s + m.responses, 0); if (nEff < 30) { cnt(tiersPooled, 'insufficient'); continue; } const p = K / N; cnt(tiersPooled, tier(Math.round(p * nEff), nEff)); } }
const hw = (n, p) => { const r = wilson(Math.round(p * n), n); return pc((r.hi - r.lo) / 2); };
R.stats = {
  tierCellsAiCategoryType: { formula: 'AI×분야×유형 칸마다 k=responses, n=answers, Wilson 90%', total: cur.length * 54, ...tiers },
  tierPooledCategoryType: { formula: '분야×유형, p=Σ6AI responses÷Σ6AI answers, 유효표본 nEff=max_AI answers', total: cur.length * 9, ...tiersPooled },
  halfWidthPctAtP20: Object.fromEntries([8, 10, 20, 30, 50, 80, 150, 300].map((n) => [n, hw(n, 0.2)])),
  halfWidthPctAtP50: Object.fromEntries([8, 10, 20, 30, 50, 80, 150, 300].map((n) => [n, hw(n, 0.5)])),
};
writeFileSync(join(OUT, 'analysis.json'), JSON.stringify(R, null, 1));
writeFileSync(join(OUT, 'categoryPooled.json'), JSON.stringify(catPooled));
console.log(JSON.stringify(R, (k, v) => (Array.isArray(v) && v.length > 12 && typeof v[0] === 'string' ? [...v.slice(0, 12), `…+${v.length - 12}`] : v), 1));
