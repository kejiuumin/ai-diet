// 수집 원본 분석: 분야별·AI별 표본 분포와 결측률. API를 부르지 않는다 (저장된 원본만 읽는다).
// 등급은 매기지 않는다. 기준값을 정하기 전에 분포부터 본다.
// 실행: node collect/analyze.mjs <collect/raw/수집폴더>
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const RUN = process.argv[2];
const TYPES = ['portal', 'social', 'community', 'directory', 'shopping', 'media', 'reference', 'public', 'other'];
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const q = (arr, p) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const i = (s.length - 1) * p;
  return Math.round((s[Math.floor(i)] + (s[Math.ceil(i)] - s[Math.floor(i)]) * (i - Math.floor(i))) * 10) / 10;
};
const dist = (arr) => ({ n: arr.length, min: q(arr, 0), p10: q(arr, 0.1), p25: q(arr, 0.25), median: q(arr, 0.5), p75: q(arr, 0.75), p90: q(arr, 0.9), max: q(arr, 1) });
const band = (n) => (n === 0 ? '0' : n < 30 ? '1-29' : n < 80 ? '30-79' : '80+');

const cats = read(join(RUN, 'probe', 'categories.json')).categories;
const catByKey = new Map(cats.map((c) => [c.key, c]));
const modelsFile = join(RUN, 'models.json');
const panel = existsSync(modelsFile) ? (read(modelsFile).body?.models ?? []) : [];
const panelIds = panel.map((m) => m.model_id);

const files = readdirSync(join(RUN, 'citations')).filter((f) => f.endsWith('.json'));
const out = {
  files: files.length,
  categoriesListed: cats.length,
  panel: panel.map((m) => ({ id: m.model_id, name: m.name, weight: m.weight, effective_from: m.effective_from })),
  status: {},
  weeks: {},
  noWeek: [],
  emptyAnswers: [],
  perModel: {},
  perLevel: {},
  catMinBand: { 0: 0, '1-29': 0, '30-79': 0, '80+': 0 },
  checks: { denomEqual: 0, denomDiff: 0, denomDiffExamples: [], citedGtAnswers: 0, answersGtAsked: 0, presenceGtCited: 0, missingTypes: 0, missingModelInTypes: 0, unknownModel: 0 },
  domains: { count: [], capped: 0 },
  askedVsAnswers: [],
  noCiteShare: [],
};

for (const f of files) {
  const key = f.replace(/\.json$/, '');
  const raw = read(join(RUN, 'citations', f));
  out.status[raw.status] = (out.status[raw.status] ?? 0) + 1;
  if (raw.status !== 200) continue;
  const b = raw.body;
  const level = b.category?.level ?? catByKey.get(key)?.level ?? '?';
  out.perLevel[level] ??= { categories: 0, noWeek: 0, emptyAnswers: 0, minAnswers: [], medianAnswers: [] };
  const L = out.perLevel[level];
  L.categories++;
  if (!b.week_start) {
    out.noWeek.push(key);
    L.noWeek++;
    continue;
  }
  out.weeks[b.week_start] = (out.weeks[b.week_start] ?? 0) + 1;
  if (!Array.isArray(b.answers) || !b.answers.length) {
    out.emptyAnswers.push(key);
    L.emptyAnswers++;
    continue;
  }
  const ans = new Map(b.answers.map((a) => [a.model_id, a]));
  const counts = [];
  for (const id of new Set([...panelIds, ...ans.keys()])) {
    const a = ans.get(id);
    out.perModel[id] ??= { present: 0, missing: 0, answers: [], bands: { 0: 0, '1-29': 0, '30-79': 0, '80+': 0 } };
    const M = out.perModel[id];
    if (!a) {
      M.missing++;
      continue;
    }
    if (panelIds.length && !panelIds.includes(id)) out.checks.unknownModel++;
    M.present++;
    M.answers.push(a.answers);
    M.bands[band(a.answers)]++;
    counts.push(a.answers);
    if (a.cited_answers > a.answers) out.checks.citedGtAnswers++;
    if (a.asked != null && a.answers > a.asked) out.checks.answersGtAsked++;
    if (a.asked > 0) out.askedVsAnswers.push(Math.round((a.answers / a.asked) * 1000) / 1000);
    if (a.answers > 0) out.noCiteShare.push(Math.round(((a.answers - a.cited_answers) / a.answers) * 1000) / 1000);
  }
  const usable = counts.filter((n) => n > 0);
  const min = usable.length ? Math.min(...usable) : 0;
  out.catMinBand[band(min)]++;
  L.minAnswers.push(min);
  L.medianAnswers.push(q(usable, 0.5) ?? 0);

  const seenTypes = new Set((b.types ?? []).map((t) => t.type));
  out.checks.missingTypes += TYPES.filter((t) => !seenTypes.has(t)).length;
  for (const t of b.types ?? []) {
    const byM = new Map((t.by_model ?? []).map((m) => [m.model_id, m]));
    for (const [id, a] of ans) {
      const m = byM.get(id);
      if (!m) {
        out.checks.missingModelInTypes++;
        continue;
      }
      // 확인할 것 1: types[].by_model[].answers = answers[].answers ?
      if (m.answers === a.answers) out.checks.denomEqual++;
      else {
        out.checks.denomDiff++;
        if (out.checks.denomDiffExamples.length < 5) out.checks.denomDiffExamples.push({ key, type: t.type, model: id, byModelAnswers: m.answers, answers: a.answers });
      }
      if (m.responses > a.cited_answers) out.checks.presenceGtCited++;
    }
  }
  const nd = (b.domains ?? []).length;
  out.domains.count.push(nd);
  if (nd >= 50) out.domains.capped++;
}

const summary = {
  ...out,
  perModel: Object.fromEntries(Object.entries(out.perModel).map(([id, M]) => [id, { present: M.present, missing: M.missing, answers: dist(M.answers), bands: M.bands }])),
  perLevel: Object.fromEntries(Object.entries(out.perLevel).map(([l, L]) => [l, { categories: L.categories, noWeek: L.noWeek, emptyAnswers: L.emptyAnswers, minAnswers: dist(L.minAnswers), medianAnswers: dist(L.medianAnswers) }])),
  domains: { perCategory: dist(out.domains.count), capped50: out.domains.capped },
  askedVsAnswers: dist(out.askedVsAnswers),
  noCiteShare: dist(out.noCiteShare),
  noWeekCount: out.noWeek.length,
  emptyAnswersCount: out.emptyAnswers.length,
};
writeFileSync(join(RUN, '_analysis.json'), JSON.stringify(summary, null, 1));
console.log(JSON.stringify(summary, (k, v) => (k === 'noWeek' || k === 'emptyAnswers' ? (v.length > 10 ? [...v.slice(0, 10), `…+${v.length - 10}`] : v) : v), 1));
