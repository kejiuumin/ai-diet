// GenRank 분야별 AI 추천 브랜드 순위 수집 (사용자 승인 2026-12-22: 관측 있는 분야 561개 전부)
// 실행: node collect/collect-rankings.mjs <.env 경로>
//
// - 대상: public/data/categories.json에서 status 'ok'인 분야. 표본이 큰 분야(등급 분야)부터.
// - 호출 1회 = 할당량 1. 2.5초 간격, 자동 재시도 없음.
// - 이어 받기: collect/raw/rankings/ 에 200으로 받은 분야는 건너뛴다 (하루 한도를 넘으면 다음 날 다시 실행).
// - 200이 아니거나, 형식이 이상하거나, 일일·월간 잔여량이 150 미만이면 즉시 멈춘다.
// - 응답 원본·시각·할당량 헤더를 보존한다. 키는 저장하지 않는다.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [ENV] = process.argv.slice(2);
const BASE = 'https://www.genrank.com/api/v2';
const GAP_MS = 2500;
const FLOOR = 150;
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'raw', 'rankings');
mkdirSync(OUT, { recursive: true });

const cat = JSON.parse(readFileSync(join(HERE, '..', 'public', 'data', 'categories.json'), 'utf8'));
const ok = cat.filter((c) => c.status === 'ok');
// 등급 분야(답변이 많은 분야)와 상위 분야부터
ok.sort((a, b) => (a.level ?? 9) - (b.level ?? 9) || (b.questions ?? 0) - (a.questions ?? 0));
const done = (k) => {
  const p = join(OUT, `${k}.json`);
  if (!existsSync(p)) return false;
  try {
    return JSON.parse(readFileSync(p, 'utf8')).status === 200;
  } catch {
    return false;
  }
};
const todo = ok.filter((c) => !done(c.key));
console.log(`대상 ${ok.length}개, 받은 것 ${ok.length - todo.length}개, 남은 것 ${todo.length}개`);
if (process.env.DRY === '1') process.exit(0);

const KEY = readFileSync(ENV, 'utf8').match(/^GENRANK_API_KEY=(\S+)/m)?.[1];
if (!KEY) {
  console.log('API 키를 읽지 못함');
  process.exit(1);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isRankings = (b) => b && b.category && typeof b.week_start === 'string' && Array.isArray(b.rankings) && b.rankings.every((r) => typeof r.name === 'string' && Number.isInteger(r.rank));

const log = [];
let stop = null;
for (const c of todo) {
  const u = new URL(`${BASE}/categories/${encodeURIComponent(c.key)}/rankings`);
  u.searchParams.set('language', 'ko');
  u.searchParams.set('limit', '10');
  await sleep(GAP_MS);
  const at = new Date().toISOString();
  let status = 0;
  let text = '';
  let headers = {};
  try {
    const r = await fetch(u, { headers: { Authorization: `Bearer ${KEY}` } });
    status = r.status;
    headers = Object.fromEntries([...r.headers].filter(([k]) => /quota|ratelimit|retry|etag|date|stale/i.test(k)));
    text = await r.text();
  } catch (e) {
    text = String(e);
  }
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    /* 문자열 그대로 보존 */
  }
  writeFileSync(join(OUT, `${c.key}.json`), JSON.stringify({ fetchedAt: at, request: u.pathname + u.search, status, headers, body: body ?? text }));
  const row = { key: c.key, at, status, day: Number(headers['x-quota-remaining']), month: Number(headers['x-quota-month-remaining']) };
  log.push(row);
  // 404(순위 없음)는 기록하고 계속한다: 순위가 없는 분야일 수 있다
  if (status === 404) {
    console.log(JSON.stringify(row), '순위 없음');
  } else if (status !== 200) stop = `HTTP ${status}`;
  else if (!isRankings(body)) stop = '응답 구조 이상';
  if (!stop && !(row.day >= FLOOR)) stop = `일일 잔여 ${headers['x-quota-remaining'] ?? '알 수 없음'}`;
  if (!stop && !(row.month >= FLOOR)) stop = `월간 잔여 ${headers['x-quota-month-remaining'] ?? '알 수 없음'}`;
  if (log.length % 20 === 0 || stop) console.log(JSON.stringify(row), stop ?? '');
  if (stop) break;
}
writeFileSync(join(OUT, `_log-${new Date().toISOString().replace(/[:.]/g, '-')}.json`), JSON.stringify({ calls: log, stoppedBy: stop }, null, 1));
const got = ok.filter((c) => done(c.key)).length;
console.log(stop ? `STOPPED: ${stop}` : 'DONE', `받은 분야 ${got}/${ok.length}`);
