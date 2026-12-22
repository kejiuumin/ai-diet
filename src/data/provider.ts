// 화면이 쓰는 데이터 공급자 하나를 고른다.
// 기본은 실데이터(public/data). 브라우저 테스트처럼 DEMO가 필요한 빌드만 `--mode demo`(VITE_DATA=demo)로 고른다.
// DEMO 자료는 필요할 때만 불러온다(동적 import): 실데이터 빌드에 DEMO 값이 섞여 배포되지 않게.
import { realProvider } from './real';
import type { DataProvider } from './model';

const demo = () => import('./demo').then((m) => m.demoProvider);

export const provider: DataProvider =
  import.meta.env.VITE_DATA === 'demo'
    ? {
        isDemo: true,
        loadMeta: () => demo().then((p) => p.loadMeta()),
        loadCategories: () => demo().then((p) => p.loadCategories()),
        loadDiet: (key) => demo().then((p) => p.loadDiet(key)),
        loadProfiles: () => demo().then((p) => p.loadProfiles()),
        loadRankings: async () => null,
        loadDomainTypes: () => demo().then((p) => p.loadDomainTypes()),
      }
    : realProvider;
