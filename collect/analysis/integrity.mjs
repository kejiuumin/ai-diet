// 무결성 검사: 원본은 읽기만 한다. 결과는 scratchpad/analysis/에만 쓴다.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const [RUN, OUT] = process.argv.slice(2);
const rep = JSON.parse(readFileSync(join(RUN, '_report.json'), 'utf8'));
const cats = JSON.parse(readFileSync(join(RUN, 'probe', 'categories.json'), 'utf8')).categories;
const keys = cats.map((c) => c.key);
const files = readdirSync(join(RUN, 'citations'));
const res = { report: { startedAt: rep.startedAt, finishedAt: rep.finishedAt, ok: rep.ok, stoppedBy: rep.stoppedBy, collected: rep.collected, callsInReport: rep.calls.length }, status: {}, parseFail: [], bodyNotObject: [], missingFiles: [], extraFiles: [], dupKeysInList: keys.length - new Set(keys).size, dupCallsInReport: 0, keyMismatch: [], weekStart: {}, metaWeek: {}, methodology: {}, quota: null, gaps: { minMs: null, maxMs: null } };
const callFiles = rep.calls.map((c) => c.file);
res.dupCallsInReport = callFiles.length - new Set(callFiles).size;
const fileSet = new Set(files.map((f) => f.replace(/\.json$/, '')));
res.missingFiles = keys.filter((k) => !fileSet.has(k));
res.extraFiles = [...fileSet].filter((k) => !keys.includes(k));
for (const f of files) {
  let raw;
  try { raw = JSON.parse(readFileSync(join(RUN, 'citations', f), 'utf8')); } catch (e) { res.parseFail.push(f); continue; }
  res.status[raw.status] = (res.status[raw.status] ?? 0) + 1;
  if (typeof raw.body !== 'object' || raw.body === null) { res.bodyNotObject.push(f); continue; }
  const b = raw.body;
  if (b.category?.key !== f.replace(/\.json$/, '')) res.keyMismatch.push(f);
  const w = String(b.week_start); res.weekStart[w] = (res.weekStart[w] ?? 0) + 1;
  const mw = String(b.meta?.week_start); res.metaWeek[mw] = (res.metaWeek[mw] ?? 0) + 1;
  const mv = String(b.meta?.methodology_version); res.methodology[mv] = (res.methodology[mv] ?? 0) + 1;
}
const last = rep.calls.at(-1); res.quota = { day: last.day, month: last.month, firstCall: rep.calls[0].day };
const t = rep.calls.map((c) => Date.parse(c.at)); const d = t.slice(1).map((x, i) => x - t[i]);
res.gaps = { minMs: Math.min(...d), maxMs: Math.max(...d) };
res.callStatus = rep.calls.reduce((m, c) => ((m[c.status] = (m[c.status] ?? 0) + 1), m), {});
writeFileSync(join(OUT, 'integrity.json'), JSON.stringify(res, null, 1));
console.log(JSON.stringify(res, null, 1));
