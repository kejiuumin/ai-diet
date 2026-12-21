// AI 한 곳의 전체 출처 성향(리프 분야 합산)을 사람이 읽는 문장 재료로 바꾼다. 화면과 분리된 순수 함수.
// 기준값은 잠정이다 (실데이터 한 주 분포를 보고 정함, 데이터가 쌓이면 다시 본다).
import type { AiProfile } from '../data/model';
import { SOURCE_TYPES, type SourceType } from './sourceTypes';

export const PROFILE_RULES = {
  /** 분야 단위 일관성: 비교한 분야 중 이 비율 이상에서 다른 AI 평균보다 높으면(낮으면) '두드러지게 많이(적게)' */
  consistent: 0.8,
  /** 90% 범위 상한이 이 값 미만이면 '거의 없음' */
  rareHigh: 0.05,
  /** 등장률이 이 값 이상인 유형만 '자주 먹는 출처'로 든다 */
  mainMin: 0.2,
} as const;

export interface TypeStat {
  type: SourceType;
  p: number;
  lo: number;
  hi: number;
  /** 다른 AI 평균보다 높았던 분야 수 / 비교한 분야 수 */
  higher: number;
  lower: number;
  of: number;
}

export interface ProfileSummary {
  /** 등장률이 높은 유형 (기타 제외, 20% 이상, 높은 순, 최대 3개) */
  main: TypeStat[];
  /** 기준과 상관없이 등장률이 높은 유형 2개 (기타 제외). main이 비었을 때 '상대적으로 많은' 유형으로 쓴다 */
  top: TypeStat[];
  /** 다른 AI보다 분야를 바꿔도 꾸준히 많이 인용한 유형 */
  more: TypeStat[];
  /** 다른 AI보다 꾸준히 적게 인용한 유형 */
  less: TypeStat[];
  /** 거의 인용하지 않은 유형 (90% 범위 상한 5% 미만, 기타 제외) */
  rare: TypeStat[];
  /** 기타(분류 안 된 출처) 등장률 */
  other: TypeStat;
  noCite: number;
}

export const typeStats = (p: AiProfile): TypeStat[] =>
  SOURCE_TYPES.map((t) => {
    const x = p.types[t];
    return { type: t, p: x.p, lo: x.lo, hi: x.hi, higher: x.vsOthers.higher, lower: x.vsOthers.lower, of: x.vsOthers.of };
  });

export function summarize(p: AiProfile): ProfileSummary {
  const all = typeStats(p);
  const named = all.filter((s) => s.type !== 'other');
  const share = (n: number, of: number) => (of > 0 ? n / of : 0);
  return {
    main: named.filter((s) => s.p >= PROFILE_RULES.mainMin).sort((a, b) => b.p - a.p).slice(0, 3),
    top: [...named].sort((a, b) => b.p - a.p).slice(0, 2),
    more: named.filter((s) => share(s.higher, s.of) >= PROFILE_RULES.consistent).sort((a, b) => b.higher / b.of - a.higher / a.of),
    less: named.filter((s) => share(s.lower, s.of) >= PROFILE_RULES.consistent).sort((a, b) => b.lower / b.of - a.lower / a.of),
    rare: named.filter((s) => s.hi < PROFILE_RULES.rareHigh).sort((a, b) => a.p - b.p),
    other: all.find((s) => s.type === 'other')!,
    noCite: p.noCite.p,
  };
}

/** 수집 방식 설명: 측정 환경이 실제 앱과 다를 수 있음을 함께 알린다 */
export function collectionText(collection: string): string {
  if (collection === 'serp') return '검색 결과 화면에 붙는 AI 요약을 수집';
  if (collection === 'api') return '모델 API에 웹 검색을 켜고 질문';
  return collection;
}

export interface Affinity {
  id: string;
  name: string;
  collection: string;
  /** 원하는 유형 등장률 평균 − 줄이고 싶은 유형 등장률 평균 (−1~1) */
  score: number;
  parts: { type: SourceType; p: number; sign: 1 | -1 }[];
}

/**
 * 원하는 출처 구성과 '관측된 출처 성향'이 가까운 순서. 추천·평가가 아니라 지난 관측의 비교다.
 * 점수 = 원하는 유형 등장률의 평균 − 줄이고 싶은 유형 등장률의 평균 (전체 분야 합산 기준). 고른 유형이 없으면 빈 목록.
 */
export function affinity(profiles: AiProfile[], want: SourceType[], avoid: SourceType[]): Affinity[] {
  if (!want.length && !avoid.length) return [];
  const mean = (xs: number[]) => (xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : 0);
  return profiles
    .map((p) => {
      const parts = [...want.map((t) => ({ type: t, p: p.types[t].p, sign: 1 as const })), ...avoid.map((t) => ({ type: t, p: p.types[t].p, sign: -1 as const }))];
      const score = mean(want.map((t) => p.types[t].p)) - mean(avoid.map((t) => p.types[t].p));
      return { id: p.id, name: p.name, collection: p.collection, score, parts };
    })
    .sort((a, b) => b.score - a.score);
}
