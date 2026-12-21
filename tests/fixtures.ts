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
