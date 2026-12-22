/// <reference types="node" />
// 실데이터(public/data) 검사: 변환 결과가 화면의 자료 검사를 통과하는지, 공개 범위를 지키는지 확인한다.
// 원본과의 수치 대조는 collect/verify-data.mjs가 한다 (원본은 저장소에 없다).
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { checkDiet } from '../src/data/validate';

const DIR = 'public/data';
const has = existsSync(join(DIR, 'manifest.json'));
const read = (p: string) => JSON.parse(readFileSync(join(DIR, p), 'utf8'));

describe.skipIf(!has)('실데이터', () => {
  const manifest = has ? read('manifest.json') : null;
  const cats: { key: string; status: string; level: number; graded?: boolean; sample: { min: number } | null }[] = has ? read('categories.json') : [];
  const files = has ? readdirSync(join(DIR, 'diets')) : [];

  it('목록·상태·파일 수가 맞는다', () => {
    expect(cats.length).toBe(manifest.counts.total);
    const ok = cats.filter((c) => c.status === 'ok');
    expect(ok.length).toBe(manifest.counts.ok);
    expect(files.length).toBe(ok.length);
    expect(cats.filter((c) => c.status === 'no-observation').length).toBe(manifest.counts.noObservation);
    expect(cats.filter((c) => c.status === 'stale').length).toBe(manifest.counts.stale);
    expect(new Set(cats.map((c) => c.key)).size).toBe(cats.length);
  });

  it('모든 분야 식단이 자료 검사를 오류 없이 통과한다', () => {
    const problems: string[] = [];
    for (const f of files) {
      const r = checkDiet(read(join('diets', f)));
      if (r.fatal) problems.push(`${f}: ${r.issues.map((i) => i.code).join(",")}`);
      else for (const i of r.issues) if (i.level === 'error') problems.push(`${f}: ${i.code}`);
    }
    expect(problems).toEqual([]);
  });

  it('등급 대상은 모든 AI의 답변이 기준 이상인 분야뿐이다', () => {
    for (const c of cats.filter((x) => x.graded)) expect(c.sample!.min).toBeGreaterThanOrEqual(manifest.rules.minAnswersForGrade);
    // 소분류는 표본이 작아 등급 대상이 없어야 한다 (이번 주 실측)
    expect(cats.filter((c) => c.level === 3 && c.graded)).toEqual([]);
  });

  it('공개 범위: URL을 담지 않고, 도메인은 분야당 상한 이하, 출처를 표기한다', () => {
    expect(manifest.source).toBe('GenRank.com');
    expect(manifest.attribution).toContain('GenRank.com');
    for (const f of files) {
      const text = readFileSync(join(DIR, 'diets', f), 'utf8');
      expect(text).not.toMatch(/https?:\/\//);
      expect(JSON.parse(text).domains.length).toBeLessThanOrEqual(manifest.rules.domainTop);
    }
  });

  it('AI 성향: 6곳 모두 9개 유형, 등장률은 0~1, 범위가 값을 감싼다', () => {
    const { profiles } = read('ai-profiles.json');
    expect(profiles.length).toBe(manifest.panel.length);
    for (const p of profiles) {
      expect(Object.keys(p.types).length).toBe(9);
      for (const t of Object.values(p.types) as { p: number; lo: number; hi: number; n: number }[]) {
        expect(t.p).toBeGreaterThanOrEqual(0);
        expect(t.p).toBeLessThanOrEqual(1);
        expect(t.lo).toBeLessThanOrEqual(t.p);
        expect(t.hi).toBeGreaterThanOrEqual(t.p);
        expect(t.n).toBe(p.answers);
      }
    }
  });
});

describe.skipIf(!has)('실데이터 분야 검색 (622개)', async () => {
  const { buildCatalog, searchCatalog } = await import('../src/domain/catalog');
  const cats = has ? JSON.parse(readFileSync(join(DIR, 'categories.json'), 'utf8')) : [];
  const c = buildCatalog(cats);
  it('이름·초성·여러 단어로 찾는다', () => {
    expect(searchCatalog(c, '커피')[0].node.name).toBe('커피');
    expect(searchCatalog(c, 'ㅋㅍ').some((e) => e.node.name === '커피')).toBe(true);
    expect(searchCatalog(c, 'AI 코딩').some((e) => e.node.key === 'software-ai-coding')).toBe(true);
  });
  it('모든 분야가 경로를 가진다 (부모를 찾지 못한 분야 없음)', () => {
    expect(c.entries).toHaveLength(cats.length);
    for (const e of c.entries) if (e.node.parent) expect(c.byKey.has(e.node.parent)).toBe(true);
  });
});

describe.skipIf(!existsSync(join(DIR, 'rankings.json')))('GenRank 브랜드 순위 (rankings.json)', () => {
  const rk = existsSync(join(DIR, 'rankings.json')) ? read('rankings.json') : null;
  const manifest = has ? read('manifest.json') : null;
  const ok = new Set((has ? read('categories.json') : []).filter((c: { status: string }) => c.status === 'ok').map((c: { key: string }) => c.key));

  it('식단과 같은 주이고, 관측 있는 분야만 담는다', () => {
    expect(rk.week).toBe(manifest.weekStart);
    for (const k of Object.keys(rk.categories)) expect(ok.has(k), k).toBe(true);
  });
  it('공개 범위: 분야마다 상위 3개 이름·순위·지난주 순위만 (점수·id 없음), 순위 그대로', () => {
    for (const [k, v] of Object.entries<{ total: number; top: { name: string; rank: number; prev: number | null }[] }>(rk.categories)) {
      expect(v.top.length, k).toBeGreaterThan(0);
      expect(v.top.length, k).toBeLessThanOrEqual(3);
      v.top.forEach((r, i) => {
        expect(Object.keys(r).sort()).toEqual(['name', 'prev', 'rank']);
        expect(r.rank).toBe(i + 1);
      });
      expect(v.total).toBeGreaterThanOrEqual(v.top.length);
    }
  });
});
