// 검산: 변환 결과(public/data)를 원본과 다시 맞춰 본다. 원본·결과 모두 읽기만 한다.
// 실행: node collect/verify-data.mjs <collect/raw/수집폴더> [public/data]
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const [RUN, OUT = 'public/data'] = process.argv.slice(2);
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const errs = [];
const bad = (m) => errs.length < 30 && errs.push(m);
const cats = read(join(OUT, 'categories.json'));
const raw = (k) => read(join(RUN, 'citations', `${k}.json`)).body;
let checkedCells = 0, checkedDomains = 0;
for (const c of cats) {
  const b = raw(c.key);
  if (c.name !== b.category.name_ko) bad(`${c.key}: 이름 다름`);
  if (c.status !== 'ok') continue;
  const d = read(join(OUT, 'diets', `${c.key}.json`));
  for (const ai of d.ais) {
    const a = b.answers.find((x) => x.model_id === ai.model.id);
    if (!a) { bad(`${c.key}: 원본에 ${ai.model.id} 없음`); continue; }
    if (ai.answers !== a.answers || ai.asked !== a.asked || ai.citedAnswers !== a.cited_answers) bad(`${c.key}/${ai.model.id}: 표본 다름`);
    for (const t of b.types) {
      checkedCells++;
      const r = t.by_model.find((m) => m.model_id === ai.model.id).responses;
      if (ai.presence[t.type] !== r) bad(`${c.key}/${ai.model.id}/${t.type}: ${ai.presence[t.type]} ≠ ${r}`);
    }
  }
  if (d.ais.length !== b.answers.length) bad(`${c.key}: AI 수 다름`);
  d.domains.forEach((x, i) => {
    checkedDomains++;
    const o = b.domains[i];
    if (x.domain !== o.domain || x.type !== o.type || x.answers !== o.responses) bad(`${c.key}: 도메인 ${i} 다름`);
    const s = Object.values(x.byModel).reduce((p, v) => p + v, 0);
    if (s !== o.responses) bad(`${c.key}: 도메인 ${x.domain} AI별 합 다름`);
  });
  if (JSON.stringify(d).includes('http')) bad(`${c.key}: URL이 들어 있음`);
}
const files = readdirSync(join(OUT, 'diets')).length;
if (files !== cats.filter((c) => c.status === 'ok').length) bad(`diets 파일 수 ${files}`);
console.log(JSON.stringify({ categories: cats.length, dietFiles: files, checkedCells, checkedDomains, errors: errs.length }, null, 1));
if (errs.length) { console.log(errs.join('\n')); process.exit(1); }
