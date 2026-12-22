// 화면이 쓰는 데이터 모양 (뷰 모델). 실제 수집 파일은 Provider가 이 모양으로 바꿔 넘긴다.
// 기본 지표는 등장률(그 유형을 1번 이상 인용한 답변 수 ÷ 답변 수)이다.
// 구성비(유형별 인용 수)와 편식 지수는 질문 단위 데이터가 있는 분야에만 들어온다.
import type { SourceType } from '../domain/sourceTypes';
import type { Purpose } from '../domain/labels';
import type { DomainTypes } from '../domain/answerCheck';

export interface AiPanelMember {
  id: string;
  name: string;
}

/** 측정 AI 상세 (GenRank /models). 실데이터에만 있다 */
export interface AiPanelDetail extends AiPanelMember {
  /** GenRank가 쓰는 원래 이름 */
  apiName: string;
  provider: string;
  /** 수집 방식: api(모델 API에 웹 검색을 켜서) / serp(검색 결과 화면의 AI 요약을 수집) */
  collection: string;
  webSearch: boolean;
  effectiveFrom: string;
}

/** 분야 상태: ok(이번 주 관측) · no-observation(관측 없음) · stale(옛 주만 있음, AI 구성이 달라 표시하지 않음) */
export type CategoryStatus = 'ok' | 'no-observation' | 'stale';

export interface CategoryNode {
  key: string;
  name: string;
  level: 1 | 2 | 3;
  parent: string | null;
  /** 측정 질문 수 (알 수 없으면 null) */
  questions: number | null;
  /** 정보 목적 (분야 key로 짐작, 모르면 null) */
  purpose: Purpose | null;
  /** AI별 답변 수 요약. 아직 수집하지 않은 분야는 null */
  sample: { min: number; max: number; models: number } | null;
  /** 이 분야에서 볼 수 있는 지표 */
  metrics: { presence: boolean; composition: boolean; domains: boolean };
  /** 분야 상태. 없으면 sample로 판단한다 (DEMO) */
  status?: CategoryStatus;
  /** status가 stale일 때 마지막 관측 주 */
  lastWeek?: string;
  /** 모든 AI의 답변이 등급 기준 이상인지 (실데이터) */
  graded?: boolean;
  /** '기타' 유형 등장률 (6개 AI 합산, 0~1). 분류되지 않은 출처가 얼마나 많은지 */
  otherShare?: number | null;
}

/** 편식 지수 표시 상태: Provider가 표본 기준을 적용해 정한다 */
export type IndexDisplay =
  | { state: 'shown'; value: number }
  | { state: 'reference'; value: number; low: number; high: number }
  | { state: 'hidden'; reason: string };

export interface AiObservation {
  model: AiPanelMember;
  /** 이 AI에게 물은 질문 칸 수 (모르면 null) */
  asked: number | null;
  /** AI 답변이 있었던 수: 등장률의 분모 */
  answers: number;
  /** 출처를 하나 이상 인용한 답변 수 */
  citedAnswers: number;
  /** 유형별로 그 유형을 1번 이상 인용한 답변 수: 등장률의 분자 */
  presence: Record<SourceType, number>;
  /** 유형별 인용 수: 구성비용. 질문 단위 데이터가 있을 때만 */
  citations?: Record<SourceType, number> | null;
  /** 편식 지수: 구성비가 있을 때만 */
  index?: IndexDisplay | null;
  /** 이 AI 자료의 기간이 분야 기간과 다를 때만 */
  period?: string;
  /** 이 AI 자료의 주 시작일 (GenRank week_start 형식 YYYY-MM-DD, 일요일). 분야와 다를 때만 */
  weekStart?: string;
}

export interface DomainObservation {
  domain: string;
  type: SourceType;
  /** 분류 보정 전의 원래 유형 (보정했을 때만) */
  originalType?: SourceType;
  /** 이 도메인을 인용한 서로 다른 답변 수 */
  answers: number;
  /** AI id → 그 AI의 답변 중 이 도메인을 인용한 수 */
  byModel: Record<string, number>;
}

export interface CategoryDiet {
  category: CategoryNode;
  /** 분석 기간 표기 (화면용 문구) */
  period: string;
  /** 주 시작일 (GenRank week_start: YYYY-MM-DD, 일요일). 있으면 기간 비교는 이 값으로 한다 */
  weekStart?: string;
  /** 이 주에 측정한 AI 목록 (GenRank 패널). 있으면 자료가 빠진 AI를 알린다 */
  panel?: AiPanelMember[];
  /** 집계 단위 설명 */
  unit: string;
  /** 데이터 출처 설명 */
  source: string;
  ais: AiObservation[];
  /** 관측 도메인 (많이 인용된 순) */
  domains: DomainObservation[];
  /** 도메인 목록의 상한 (API 상위 50개 제한 등). 없으면 null */
  domainLimit: number | null;
  /** 분류 보정 건수 */
  corrections: number;
  /** 이 분야에서 실제로 물은 질문 예시 */
  sampleQuestions: string[];
}

export interface DataMeta {
  /** 데이터 기준 기간 */
  period: string;
  source: string;
  /** 출처 표기 문장 (실데이터) */
  attribution?: string;
  weekStart?: string;
  methodologyVersion?: string;
  /** 분야 상태별 수 (실데이터) */
  counts?: { total: number; ok: number; noObservation: number; stale: number; graded: number; leaves: number };
  panel?: AiPanelDetail[];
  /** 등급 기준 등 (잠정) */
  rules?: { minAnswersForGrade: number; ciLevel: number; domainTop: number; provisional: boolean };
  /** 원천 분야 수 (GenRank 전체 분야 수 등). 모르면 null */
  totalCategories: number | null;
  /** 첫 화면에서 보여 줄 분야 */
  featured: string[];
}

/** 비율과 90% 범위 */
export interface RateCI {
  k: number;
  n: number;
  p: number;
  lo: number;
  hi: number;
}

/** AI 한 곳의 전체 출처 성향 (리프 분야 합산) */
export interface AiProfile extends AiPanelDetail {
  scope: { categories: number; note: string };
  asked: number;
  answers: number;
  citedAnswers: number;
  /** 출처를 하나도 인용하지 않은 답변 */
  noCite: RateCI;
  /** 유형별 등장률과, 분야마다 다른 AI 평균보다 높았던/낮았던 분야 수 */
  types: Record<SourceType, RateCI & { vsOthers: { higher: number; lower: number; equal: number; of: number } }>;
}

export interface AiProfiles {
  weekStart: string;
  profiles: AiProfile[];
  /** 6개 AI 합산 (성향이 서로 달라 등급에는 쓰지 않는다) */
  overall: { answers: number; types: Record<SourceType, { k: number; n: number; p: number }>; note: string };
}

/** GenRank.com 분야별 AI 추천 브랜드 순위 (상위 몇 개만, 발표 그대로) */
export interface BrandRank {
  name: string;
  rank: number;
  /** 지난주 순위. 새로 들어왔거나 비교할 수 없으면 null */
  prev: number | null;
}
export interface Rankings {
  source: string;
  week: string;
  previousWeek: string | null;
  methodology: string | null;
  top: number;
  categories: Record<string, { total: number; top: BrandRank[] }>;
}

export interface DataProvider {
  /** 개발용 임시 데이터면 true: 화면에 DEMO 표시를 띄운다 */
  readonly isDemo: boolean;
  loadMeta(): Promise<DataMeta>;
  loadCategories(): Promise<CategoryNode[]>;
  /** 분야 식단. 분야가 없거나 아직 데이터가 없으면 null */
  loadDiet(key: string): Promise<CategoryDiet | null>;
  /** AI별 전체 출처 성향. 없으면 null (DEMO) */
  loadProfiles(): Promise<AiProfiles | null>;
  /** GenRank.com 브랜드 순위. 없으면 null (DEMO) */
  loadRankings(): Promise<Rankings | null>;
  /** 사이트 → GenRank 출처 유형 표 (답변 성분표용) */
  loadDomainTypes(): Promise<DomainTypes | null>;
}
