// 실데이터 공급자: collect/build-data.mjs가 만든 정적 파일(public/data)을 읽는다.
// 브라우저는 GenRank API를 부르지 않는다 (키 노출·CORS). 값은 GenRank.com 데이터를 AI DIET가 가공한 것이다.
import { purposeFromKey } from '../domain/labels';
import type { DomainTypes } from '../domain/answerCheck';
import type { AiProfiles, CategoryDiet, CategoryNode, DataMeta, DataProvider, Rankings } from './model';

const BASE = `${import.meta.env.BASE_URL}data/`;

interface Manifest {
  source: string;
  attribution: string;
  weekStart: string;
  period: string;
  methodologyVersion: string;
  counts: NonNullable<DataMeta['counts']>;
  panel: NonNullable<DataMeta['panel']>;
  rules: NonNullable<DataMeta['rules']>;
}

const cache = new Map<string, Promise<unknown>>();
function get<T>(path: string): Promise<T> {
  let p = cache.get(path);
  if (!p) {
    p = fetch(BASE + path).then((r) => {
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
      return r.json();
    });
    // 실패한 요청은 다음에 다시 시도할 수 있게 캐시에서 뺀다
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return p as Promise<T>;
}

const withPurpose = (c: CategoryNode): CategoryNode => ({ ...c, purpose: c.purpose ?? purposeFromKey(c.key) });

export const realProvider: DataProvider = {
  isDemo: false,
  async loadMeta() {
    const m = await get<Manifest>('manifest.json');
    // 첫 화면 예시 분야: 모든 AI가 등급 기준을 넘는 중분류 중 답변이 많은 순
    const cats = await this.loadCategories();
    const featured = cats
      .filter((c) => c.level === 2 && c.graded)
      .sort((a, b) => (b.sample?.min ?? 0) - (a.sample?.min ?? 0))
      .slice(0, 3)
      .map((c) => c.key);
    return {
      period: m.period,
      source: m.attribution,
      attribution: m.attribution,
      weekStart: m.weekStart,
      methodologyVersion: m.methodologyVersion,
      counts: m.counts,
      panel: m.panel,
      rules: m.rules,
      totalCategories: m.counts.total,
      featured,
    };
  },
  async loadCategories() {
    return (await get<CategoryNode[]>('categories.json')).map(withPurpose);
  },
  async loadDiet(key) {
    if (!/^[a-z0-9-]+$/.test(key)) return null;
    const cats = await this.loadCategories();
    const node = cats.find((c) => c.key === key);
    if (!node || node.status !== 'ok') return null;
    const d = await get<CategoryDiet | null>(`diets/${key}.json`);
    return d ? { ...d, category: withPurpose(d.category) } : null;
  },
  loadProfiles: () => get<AiProfiles>('ai-profiles.json'),
  // 순위 파일이 없거나 깨져도 식단 화면은 그대로 보여 준다
  loadDomainTypes: () => get<DomainTypes | null>('domain-types.json'),
  loadRankings: () => get<Rankings | null>('rankings.json').catch(() => null),
};
