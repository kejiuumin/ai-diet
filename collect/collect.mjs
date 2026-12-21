// GenRank 분야별 인용 집계 수집 (사용자 승인 2026-12-21, 조건부)
// 실행: node collect/collect.mjs <probe 결과 폴더> <.env 경로>
//
// 승인 조건 (전부 코드로 확인하고, 하나라도 어긋나면 한 번도 호출하지 않고 끝낸다)
//  1. 확인 호출(probe) 5회가 모두 200이고 끝까지 돌았다
//  2. 호출 1회 = 일일·월간 할당량 1회 차감 (연속 호출의 잔여량 차이가 정확히 1)
//  3. 응답 구조: /categories 목록, /citations의 answers·types(by_model)·domains
//  4. 분당 한도가 2.5초 간격(분당 24회)을 허용한다
// 수집 중
//  - 2.5초 간격, 자동 재시도 없음
//  - 200이 아니거나, 형식이 이상하거나, 일일·월간 잔여량이 150 미만이면 즉시 중단
//  - 응답 원본·수집 시각·할당량 헤더를 그대로 보존 (키는 저장하지 않는다)
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [PROBE, ENV] = process.argv.slice(2);
const BASE = 'https://www.genrank.com/api/v2';
const GAP_MS = 2500;
const FLOOR = 150;
const HERE = dirname(fileURLToPath(import.meta.url));
const RUN = new Date().toISOString().replace(/[:.]/g, '-');
const OUT = join(HERE, 'raw', RUN);
mkdirSync(join(OUT, 'citations'), { recursive: true });

const report = { run: RUN, startedAt: new Date().toISOString(), gate: [], ok: false, calls: [], stoppedBy: null };
const save = () => writeFileSync(join(OUT, '_report.json'), JSON.stringify(report, null, 1));
const fail = (why) => {
  report.gate.push({ ok: false, check: why });
  report.stoppedBy = `gate: ${why}`;
  save();
  console.log('GATE FAIL:', why);
  process.exit(1);
};
const pass = (check, detail) => report.gate.push({ ok: true, check, detail });
const readJson = (p) => {
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
};

// ---------- 1. 확인 호출 결과 검사 ----------
const log = readJson(join(PROBE, '_log2.json'));
if (!Array.isArray(log) || log.length !== 5) fail(`확인 호출 기록이 5건이 아님 (${Array.isArray(log) ? log.length : '없음'})`);
// 원본 보존: 확인 호출 결과도 같은 폴더에 복사
mkdirSync(join(OUT, 'probe'), { recursive: true });
for (const n of ['_log2', ...log.map((r) => r.name)]) {
  const p = join(PROBE, `${n}.json`);
  if (existsSync(p)) writeFileSync(join(OUT, 'probe', `${n}.json`), readFileSync(p));
}
if (log.some((r) => r.status !== 200)) fail(`200이 아닌 응답: ${log.map((r) => `${r.name}=${r.status}`).join(', ')}`);
pass('확인 호출 5회 모두 200');

const num = (r, h) => (r[h] === undefined ? NaN : Number(r[h]));
for (const h of ['x-quota-remaining', 'x-quota-month-remaining']) {
  const vals = log.map((r) => num(r, h));
  if (vals.some((v) => !Number.isFinite(v))) fail(`${h} 헤더가 빠진 응답이 있음`);
  const diffs = vals.slice(1).map((v, i) => vals[i] - v);
  if (diffs.some((d) => d !== 1)) fail(`${h} 차감이 1이 아님: ${vals.join('→')}`);
  pass(`호출 1회 = ${h} 1 차감`, vals.join('→'));
}
const last = log[log.length - 1];
const rpm = num(last, 'x-ratelimit-limit');
if (!(rpm >= Math.ceil(60000 / GAP_MS) + 1)) fail(`분당 한도 ${rpm}회로는 2.5초 간격이 안 됨`);
const day0 = num(last, 'x-quota-remaining');
const month0 = num(last, 'x-quota-month-remaining');
pass('한도', { perMinute: rpm, dayLimit: num(last, 'x-quota-limit'), dayRemaining: day0, monthLimit: num(last, 'x-quota-month-limit'), monthRemaining: month0 });

const cats = readJson(join(PROBE, 'categories.json'));
if (!cats || !Array.isArray(cats.categories) || !cats.categories.length || cats.categories.some((c) => typeof c.key !== 'string')) fail('/categories 응답 구조가 예상과 다름');
if (typeof cats.total === 'number' && cats.total !== cats.categories.length) fail(`/categories 목록이 잘림 (total ${cats.total}, 받은 ${cats.categories.length})`);
const keys = cats.categories.map((c) => c.key);
if (keys.length > 700) fail(`분야 수 ${keys.length}개: 승인 범위(622개 내외)를 넘음`);
pass('분야 목록', { count: keys.length, total: cats.total });

const isCitations = (b) =>
  b && Array.isArray(b.answers) && Array.isArray(b.types) && Array.isArray(b.domains) && b.types.every((t) => typeof t.type === 'string' && Array.isArray(t.by_model));
const sample = readJson(join(PROBE, 'cit_coffee.json'));
if (!isCitations(sample)) fail('/citations 응답 구조가 예상과 다름 (answers·types·domains)');
pass('/citations 구조', { answers: sample.answers.length, types: sample.types.length, domains: sample.domains.length });

const need = keys.length + 2;
pass('예상 사용량', { calls: need, dayAfter: day0 - need, note: day0 - need < FLOOR ? `일일 잔여 ${FLOOR} 밑으로 내려가기 전에 멈춤: 일부만 수집됨` : '한도 안' });
report.ok = true;
save();
if (process.env.DRY === '1') {
  console.log('GATE OK (DRY: 호출하지 않음)');
  process.exit(0);
}

// ---------- 2. 수집 ----------
const KEY = readFileSync(ENV, 'utf8').match(/^GENRANK_API_KEY=(\S+)/m)?.[1];
if (!KEY) {
  report.stoppedBy = 'API 키를 읽지 못함';
  save();
  process.exit(1);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(file, path, q, check) {
  const u = new URL(BASE + path);
  for (const [k, v] of Object.entries({ language: 'ko', ...q })) u.searchParams.set(k, String(v));
  await sleep(GAP_MS);
  const at = new Date().toISOString();
  let status = 0;
  let text = '';
  let headers = {};
  try {
    const r = await fetch(u, { headers: { Authorization: `Bearer ${KEY}` } });
    status = r.status;
    headers = Object.fromEntries([...r.headers].filter(([k]) => /quota|ratelimit|retry|etag|date/i.test(k)));
    text = await r.text();
  } catch (e) {
    text = String(e);
  }
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    /* 원본 문자열로 보존 */
  }
  writeFileSync(join(OUT, file), JSON.stringify({ fetchedAt: at, request: u.pathname + u.search, status, headers, body: body ?? text }));
  const row = { file, at, status, day: Number(headers['x-quota-remaining']), month: Number(headers['x-quota-month-remaining']) };
  report.calls.push(row);
  let why = null;
  if (status !== 200) why = `HTTP ${status}`;
  else if (!check(body)) why = '응답 구조 이상';
  else if (!(row.day >= FLOOR)) why = `일일 잔여 ${headers['x-quota-remaining'] ?? '알 수 없음'}`;
  else if (!(row.month >= FLOOR)) why = `월간 잔여 ${headers['x-quota-month-remaining'] ?? '알 수 없음'}`;
  if (why) report.stoppedBy = `${file}: ${why}`;
  if (report.calls.length % 20 === 0 || why) save();
  console.log(JSON.stringify(row), why ?? '');
  return !why;
}

const any = (b) => b && typeof b === 'object';
let go = (await get('models.json', '/models', {}, any)) && (await get('runs.json', '/runs', {}, any));
for (const k of keys) {
  if (!go) break;
  go = await get(`citations/${k}.json`, `/categories/${encodeURIComponent(k)}/citations`, { limit: 50, urls: 0 }, isCitations);
}
report.finishedAt = new Date().toISOString();
report.collected = report.calls.filter((c) => c.status === 200 && c.file.startsWith('citations/')).length;
report.planned = keys.length;
save();
console.log(go ? 'DONE' : `STOPPED: ${report.stoppedBy}`, `${report.collected}/${keys.length}`);
