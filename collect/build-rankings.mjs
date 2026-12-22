// 수집한 순위 원본 → 화면용 public/data/rankings.json. API를 부르지 않고, 원본은 읽기만 한다.
// 실행: node collect/build-rankings.mjs [원본 폴더=collect/raw/rankings] [출력=public/data/rankings.json]
//
// 공개 범위: 분야마다 상위 TOP개 이름·순위·지난주 순위만. 점수(score)·id는 담지 않는다.
// GenRank.com이 발표한 순위를 고치지 않고 그대로 옮긴다 (가공한 값을 GenRank.com 발표처럼 보이지 않게, 원래 순위만).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const SRC = resolve(process.argv[2] ?? 'collect/raw/rankings');
const OUT = resolve(process.argv[3] ?? 'public/data/rankings.json');
const TOP = 3;
const WEEK = JSON.parse(readFileSync('public/data/manifest.json', 'utf8')).weekStart;

const categories = {};
const skipped = { otherWeek: [], empty: [], notFound: [], error: [] };
let previousWeek = null;
let methodology = null;
for (const f of readdirSync(SRC).filter((f) => f.endsWith('.json') && !f.startsWith('_')).sort()) {
  const key = f.slice(0, -5);
  const raw = JSON.parse(readFileSync(join(SRC, f), 'utf8'));
  if (raw.status === 404) {
    skipped.notFound.push(key);
    continue;
  }
  if (raw.status !== 200) {
    skipped.error.push(key);
    continue;
  }
  const b = raw.body;
  if (b.week_start !== WEEK) {
    skipped.otherWeek.push(`${key}:${b.week_start}`);
    continue;
  }
  if (!b.rankings.length) {
    skipped.empty.push(key);
    continue;
  }
  previousWeek ??= b.previous_week;
  methodology ??= b.methodology_version;
  categories[key] = {
    total: b.total,
    top: b.rankings
      .filter((r) => r.rank <= TOP)
      .sort((a, b) => a.rank - b.rank)
      .map((r) => ({ name: r.name, rank: r.rank, prev: r.previous_rank ?? null })),
  };
}

const out = {
  source: 'GenRank.com',
  note: 'GenRank.com 분야별 AI 추천 브랜드 순위의 상위 3개를 그대로 옮김 (점수 제외)',
  week: WEEK,
  previousWeek,
  methodology,
  top: TOP,
  categories,
};
writeFileSync(OUT, JSON.stringify(out));
console.log(JSON.stringify({ written: Object.keys(categories).length, skipped: Object.fromEntries(Object.entries(skipped).map(([k, v]) => [k, v.length])), examples: skipped }, null, 1).slice(0, 1500));
