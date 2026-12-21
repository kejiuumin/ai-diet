// 분야 색인과 검색: 622개 규모의 '합성' 분야로 시험한다 (DEMO 데이터에는 넣지 않는다)
import { describe, expect, it } from 'vitest';
import { buildCatalog, descendants, initialsOf, normalize, searchCatalog } from '../src/domain/catalog';
import type { CategoryNode } from '../src/data/model';

const node = (key: string, name: string, level: 1 | 2 | 3, parent: string | null, sample: CategoryNode['sample'] = null): CategoryNode => ({
  key,
  name,
  level,
  parent,
  questions: null,
  purpose: null,
  sample,
  metrics: { presence: !!sample, composition: false, domains: !!sample },
});

/** 대분류 4 × 중분류 12 × 소분류 12 + 상위 = 4 + 48 + 576 = 628 (시험용 합성 목록) */
function synthetic(): CategoryNode[] {
  const out: CategoryNode[] = [];
  const roots = ['식품', '장소', '콘텐츠', '서비스'];
  roots.forEach((r, i) => {
    out.push(node(`r${i}`, r, 1, null));
    for (let m = 0; m < 12; m++) {
      out.push(node(`r${i}-m${m}`, `${r} 묶음 ${m}`, 2, `r${i}`));
      for (let l = 0; l < 12; l++) out.push(node(`r${i}-m${m}-l${l}`, `${r} 분야 ${m}-${l}`, 3, `r${i}-m${m}`, l % 3 ? { min: 40 + l, max: 90, models: 6 } : null));
    }
  });
  out.push(node('r0-m0-coffee', '커피 원두', 3, 'r0-m0', { min: 90, max: 120, models: 6 }));
  out.push(node('r1-m0-cafe', '카페·디저트', 3, 'r1-m0', { min: 10, max: 20, models: 6 }));
  return out;
}

describe('정규화', () => {
  it('띄어쓰기·기호·전각을 지우고 소문자로', () => {
    expect(normalize(' 카페 · 디저트 ')).toBe('카페디저트');
    expect(normalize('ＡＢＣ-def')).toBe('abcdef');
  });
  it('초성', () => {
    expect(initialsOf('커피 원두')).toBe('ㅋㅍ ㅇㄷ');
  });
});

describe('색인과 검색 (합성 630개)', () => {
  const cats = synthetic();
  const cat = buildCatalog(cats);
  it('계층을 유지한다', () => {
    expect(cat.roots.map((r) => r.node.name)).toEqual(['식품', '장소', '콘텐츠', '서비스']);
    expect(cat.children.get('r0')).toHaveLength(12);
    expect(descendants(cat, 'r0')).toHaveLength(12 + 12 * 12 + 1);
    expect(cat.byKey.get('r0-m0-coffee')!.pathText).toBe('식품 › 식품 묶음 0');
  });
  it('부분 일치·띄어쓰기 무시·여러 낱말', () => {
    expect(searchCatalog(cat, '커피원두').map((e) => e.node.key)).toEqual(['r0-m0-coffee']);
    expect(searchCatalog(cat, '카페 디저트')[0].node.key).toBe('r1-m0-cafe');
    expect(searchCatalog(cat, '장소 카페')[0].node.key).toBe('r1-m0-cafe'); // 경로 + 이름
  });
  it('초성 검색', () => {
    expect(searchCatalog(cat, 'ㅋㅍ').map((e) => e.node.key)).toContain('r0-m0-coffee');
  });
  it('이름이 정확히 같으면 먼저', () => {
    expect(searchCatalog(cat, '식품')[0].node.key).toBe('r0');
  });
  it('결과 없음', () => {
    expect(searchCatalog(cat, '존재하지않는분야')).toEqual([]);
  });
  it('표본 수준으로 거른다', () => {
    const none = searchCatalog(cat, '', 'none');
    expect(none.every((e) => e.node.sample === null)).toBe(true);
    expect(cat.levelCounts.none + cat.levelCounts.limited + cat.levelCounts.sufficient + cat.levelCounts.insufficient).toBe(cats.length);
  });
  it('색인 만들기와 검색이 빠르다 (630개, 검색 200번)', () => {
    const t0 = performance.now();
    const c = buildCatalog(cats);
    for (let i = 0; i < 200; i++) searchCatalog(c, ['커피', '분야 3', 'ㅅㅍ', '묶음'][i % 4]);
    expect(performance.now() - t0).toBeLessThan(500);
  });
  it('부모가 고리를 이뤄도 멈추지 않는다', () => {
    const loop = buildCatalog([node('a', 'A', 2, 'b'), node('b', 'B', 2, 'a')]);
    expect(loop.entries).toHaveLength(2);
  });
});
