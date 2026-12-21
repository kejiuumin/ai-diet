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
    // 한 번 검색이 평균 5ms 미만 (입력 지연이 느껴지지 않는 수준). 다른 테스트와 동시에 돌거나 CI처럼 느린 기계도 감안한 상한
    expect((performance.now() - t0) / 200).toBeLessThan(10);
  });
  it('부모가 고리를 이뤄도 멈추지 않는다', () => {
    const loop = buildCatalog([node('a', 'A', 2, 'b'), node('b', 'B', 2, 'a')]);
    expect(loop.entries).toHaveLength(2);
  });
});

import { suggestCategories } from '../src/domain/catalog';
describe('알고 싶은 것 → 분야 후보', () => {
  const cats = [
    { key: 'products', name: '제품', level: 1, parent: null },
    { key: 'products-coffee', name: '커피', level: 2, parent: 'products' },
    { key: 'products-coffee-beans', name: '커피 원두', level: 3, parent: 'products-coffee' },
    { key: 'software-ai-coding', name: 'AI 코딩 도구', level: 3, parent: null },
  ].map((c) => ({ questions: 1, purpose: null, sample: null, metrics: { presence: true, composition: false, domains: true }, ...c })) as never;
  const cat = buildCatalog(cats);
  it('문장 안의 분야 이름을 찾고, 더 구체적인 이름을 앞에 둔다', () => {
    expect(suggestCategories(cat, '커피 원두 추천해 줘').map((e) => e.node.key)[0]).toBe('products-coffee-beans');
    expect(suggestCategories(cat, '요즘 쓸 만한 AI 코딩 도구는?').map((e) => e.node.key)).toContain('software-ai-coding');
  });
  it('맞는 분야가 없으면 억지로 고르지 않는다', () => {
    expect(suggestCategories(cat, '딥러닝 논문 쓰는 법')).toEqual([]);
    expect(suggestCategories(cat, '커')).toEqual([]);
  });
});

import { pathFromBase } from '../src/route';
describe('정적 페이지 주소 → 앱 경로', () => {
  it('사이트 뿌리(<base>) 기준 경로를 돌려준다', () => {
    expect(pathFromBase('/ai-diet/c/products-food-coffee/', 'https://x.github.io/ai-diet/')).toBe('c/products-food-coffee/');
    expect(pathFromBase('/ai-diet/', 'https://x.github.io/ai-diet/')).toBe('');
    expect(pathFromBase('/ai-diet/index.html', 'https://x.github.io/ai-diet/index.html')).toBe('');
    expect(pathFromBase('/other/', 'https://x.github.io/ai-diet/')).toBe('');
  });
});
