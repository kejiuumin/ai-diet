// 답변 성분표용 사이트 → 출처 유형 표: public/data/diets/*.json의 도메인 목록에서 모은다. API를 부르지 않는다.
// 실행: node collect/build-domain-types.mjs [데이터 폴더=public/data]
// 유형은 GenRank.com이 도메인마다 정한 9분류 그대로다. 같은 도메인이 두 유형으로 갈리면 멈춘다.
// 공개 범위: 이미 공개한 분야별 상위 20개 도메인의 합집합이라 새로 드러나는 값이 없다 (URL·제목 없음).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const DIR = resolve(process.argv[2] ?? 'public/data');
const manifest = JSON.parse(readFileSync(join(DIR, 'manifest.json'), 'utf8'));
const map = new Map();
for (const f of readdirSync(join(DIR, 'diets'))) {
  for (const d of JSON.parse(readFileSync(join(DIR, 'diets', f), 'utf8')).domains) {
    const t = d.originalType ?? d.type;
    if (map.has(d.domain) && map.get(d.domain) !== t) {
      console.error(`유형이 갈림: ${d.domain} ${map.get(d.domain)} / ${t}`);
      process.exit(1);
    }
    map.set(d.domain, t);
  }
}
const types = {};
for (const [d, t] of [...map].sort((a, b) => a[0].localeCompare(b[0]))) (types[t] ??= []).push(d);
writeFileSync(
  join(DIR, 'domain-types.json'),
  JSON.stringify({ source: 'GenRank.com', weekStart: manifest.weekStart, note: 'GenRank.com이 도메인마다 정한 출처 유형 (분야별 상위 20개 도메인의 합집합)', count: map.size, types }),
);
console.log(map.size, Object.fromEntries(Object.entries(types).map(([k, v]) => [k, v.length])));
