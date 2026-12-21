// 보충 분석 (읽기 전용)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const [RUN] = process.argv.slice(2);
const cats = JSON.parse(readFileSync(join(RUN, 'probe', 'categories.json'), 'utf8')).categories;
const panel = JSON.parse(readFileSync(join(RUN, 'models.json'), 'utf8')).body.models;
const PIDS = panel.map((m) => m.model_id), NAME = Object.fromEntries(panel.map((m) => [m.model_id, m.name]));
const L = (k) => JSON.parse(readFileSync(join(RUN, 'citations', k + '.json'), 'utf8')).body;
const kids = {}; for (const c of cats) if (c.parent_key) (kids[c.parent_key] ??= []).push(c.key);
const cur = cats.map((c) => ({ c, b: L(c.key) })).filter((x) => x.b.week_start === '2026-12-20');
const leaves = cur.filter((x) => !(kids[x.c.key] ?? []).length);
// 1) 지역 질문: questions vs regional_questions
console.log('regional examples', cats.filter((c) => c.regional_questions > 0).slice(0, 5).map((c) => [c.key, c.level, c.questions, c.regional_questions]));
const curKeys = new Set(cur.map((x) => x.c.key));
console.log('regional>0 & not analyzable', cats.filter((c) => c.regional_questions > 0 && !curKeys.has(c.key)).length, 'questions==0 categories', cats.filter((c) => c.questions === 0).length, 'questions==0 & regional>0', cats.filter((c) => c.questions === 0 && c.regional_questions > 0).length);
// 2) 분야 단위 부호 검정: 리프 분야에서 AI의 등장률 > 다른 5개 평균인 분야 비율
const pairs = [['serpapi/naver-ai-overview', 'portal'], ['google/gemini-3.5-flash-lite', 'social'], ['serpapi/google-ai-overview', 'social'], ['serpapi/google-ai-overview', 'community'], ['serpapi/naver-ai-mode', 'shopping'], ['anthropic/claude-haiku-5.5', 'media'], ['openai/gpt-6-luna', 'public'], ['openai/gpt-6-luna', 'community'], ['serpapi/naver-ai-overview', 'social'], ['serpapi/naver-ai-mode', 'social']];
for (const [id, t] of pairs) {
  let gt = 0, lt = 0, eq = 0;
  for (const { b } of leaves) {
    const T = b.types.find((x) => x.type === t);
    const r = (m) => { const n = b.answers.find((a) => a.model_id === m).answers; return n ? T.by_model.find((x) => x.model_id === m).responses / n : null; };
    const me = r(id); const o = PIDS.filter((m) => m !== id).map(r).filter((v) => v !== null);
    if (me === null || !o.length) continue;
    const om = o.reduce((s, v) => s + v, 0) / o.length;
    if (me > om) gt++; else if (me < om) lt++; else eq++;
  }
  console.log(`${NAME[id]} ${t}: 리프 분야 중 더 높음 ${gt} / 더 낮음 ${lt} / 같음 ${eq}`);
}
// 3) 수준별 합산 등급 (nEff=max n)
const Z = 1.645, w = (k, n) => { const p = k / n, d = 1 + Z * Z / n, c = p + Z * Z / (2 * n), h = Z * Math.sqrt(p * (1 - p) / n + Z * Z / (4 * n * n)); return [(c - h) / d, (c + h) / d]; };
for (const lv of [1, 2]) {
  const g = {}; let cells = 0;
  for (const { c, b } of cur.filter((x) => x.c.level === lv)) for (const m of PIDS) { const n = b.answers.find((a) => a.model_id === m).answers; if (n < 30) continue; for (const T of b.types) { cells++; const k = T.by_model.find((x) => x.model_id === m).responses; const [lo, hi] = w(k, n); const t = hi < 0.05 ? 'near-zero' : hi < 0.15 ? 'low' : lo >= 0.3 ? 'high' : lo >= 0.15 && hi < 0.3 ? 'moderate' : 'uncertain'; g[t] = (g[t] ?? 0) + 1; } }
  console.log('level', lv, 'AI×type cells with n>=30:', cells, g);
}
// 4) 리프 분야 수준: 6개 AI 모두 0인 유형 (분야×유형)
let allZero = 0, tot = 0; for (const { b } of leaves) for (const T of b.types) { tot++; if (T.by_model.every((x) => x.responses === 0)) allZero++; }
console.log('leaf category×type all-AI zero', allZero, '/', tot);
// 5) 패널 변경: weeks 배열에서 2026-12-06 이후 주 수
const after = cur.map((x) => x.b.weeks.filter((w) => w >= '2026-12-06').length); const h = {}; after.forEach((v) => (h[v] = (h[v] ?? 0) + 1)); console.log('weeks since 2026-12-06 per category', h);
// 6) 최신 관측 주가 오래된 분야의 모델 목록
for (const x of cats.filter((c) => L(c.key).week_start === '2026-10-25').slice(0, 2)) console.log('stale', x.key, L(x.key).answers.map((a) => a.model_id).join(','));
