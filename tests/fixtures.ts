// 시험용 자료 만들기. 숫자는 규칙을 시험하려고 정한 값이며 실제 데이터가 아니다.
import { SOURCE_TYPES, type SourceType } from '../src/domain/sourceTypes';
import type { AiObservation, CategoryDiet, DomainObservation } from '../src/data/model';

export const presence = (v: Partial<Record<SourceType, number>> = {}) => Object.fromEntries(SOURCE_TYPES.map((t) => [t, v[t] ?? 0])) as Record<SourceType, number>;

export const ai = (id: string, answers = 100, p: Partial<Record<SourceType, number>> = {}, extra: Partial<AiObservation> = {}): AiObservation => ({
  model: { id, name: id.toUpperCase() },
  asked: answers,
  answers,
  citedAnswers: answers,
  presence: presence(p),
  ...extra,
});

export const dom = (domain: string, type: SourceType, byModel: Record<string, number>): DomainObservation => ({
  domain,
  type,
  answers: Object.values(byModel).reduce((s, v) => s + v, 0),
  byModel,
});

export const diet = (ais: AiObservation[], domains: DomainObservation[] = []): CategoryDiet => ({
  category: { key: 'products-test', name: '시험 분야', level: 2, parent: null, questions: 100, purpose: 'buy', sample: null, metrics: { presence: true, composition: false, domains: true } },
  period: 'P',
  unit: 'u',
  source: 's',
  ais,
  domains,
  domainLimit: 50,
  corrections: 0,
  sampleQuestions: [],
});

import type { AiProfile, AiProfiles } from '../src/data/model';
import type { RecipeSources } from '../src/domain/recipe';
import type { CheckedDiet } from '../src/data/validate';

/** 전체 성향 시험용: AI별 유형 등장 수 (답변 수 공통) */
export const profiles = (rows: { id: string; answers?: number; cited?: number; collection?: string; p?: Partial<Record<SourceType, number>> }[]): AiProfiles => ({
  weekStart: 'W',
  overall: { answers: 0, types: Object.fromEntries(SOURCE_TYPES.map((t) => [t, { k: 0, n: 0, p: 0 }])) as never, note: '' },
  profiles: rows.map(({ id, answers = 1000, cited, collection = 'api', p = {} }): AiProfile => ({
    id,
    name: id.toUpperCase(),
    apiName: id,
    provider: 'x',
    collection,
    webSearch: true,
    effectiveFrom: '',
    scope: { categories: 10, note: '' },
    asked: answers,
    answers,
    citedAnswers: cited ?? answers,
    noCite: { k: answers - (cited ?? answers), n: answers, p: 0, lo: 0, hi: 0 },
    types: Object.fromEntries(SOURCE_TYPES.map((t) => [t, { k: p[t] ?? 0, n: answers, p: (p[t] ?? 0) / answers, lo: 0, hi: 0, vsOthers: { higher: 0, lower: 0, equal: 0, of: 10 } }])) as AiProfile['types'],
  })),
});

export const sources = (over: Partial<RecipeSources> = {}): RecipeSources => ({
  category: null as CheckedDiet | null,
  categoryName: '시험',
  categoryPurpose: null,
  parent: null,
  parentName: '',
  profiles: null,
  period: 'W 주',
  demo: false,
  ...over,
});
