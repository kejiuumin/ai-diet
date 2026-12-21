// 통계 판정: 화면과 분리된 순수 함수. 기준값은 RULES 한 곳에만 둔다 (실데이터 검증 뒤 조정).
import { SOURCE_TYPES, type SourceType } from './sourceTypes';

export const RULES = {
  /** 90% 구간의 z 값 */
  z: 1.645,
  /** 표본 기준: 답변 수 (등장률의 분모) */
  sample: { limited: 30, sufficient: 80 },
  /** 레시피 등급 (90% 구간 기준, 잠정) */
  tier: { nearZeroHigh: 0.05, lowHigh: 0.15, highLow: 0.3 },
  /** 원하지 않은 한 유형이 이 하한을 넘으면 '쏠림' (잠정) */
  dominantLow: 0.6,
  /** 기타(other) 등장률 구간 하한이 이 값을 넘으면 경고 (잠정) */
  otherWarnLow: 0.5,
  /** 인용 없는 답변 비율이 이 값을 넘으면 경고 (잠정) */
  noCiteWarn: 0.2,
  /** 가장 적은 AI 표본이 가장 많은 AI의 이 비율 미만이면 경고 (잠정) */
  sampleGapRatio: 0.5,
} as const;

export type SampleLevel = 'sufficient' | 'limited' | 'insufficient' | 'none';
/**
 * 등급. moderate는 구간 전체가 '드물게'와 '자주' 사이에 있을 때(확실히 중간), uncertain은 구간이 경계에 걸쳐
 * 어느 쪽인지 말할 수 없을 때다. 둘은 다르다: 앞의 것은 판단이 되고, 뒤의 것은 판단을 미룬다.
 */
export type Tier = 'high' | 'moderate' | 'uncertain' | 'low' | 'near-zero' | 'insufficient' | 'none';

export interface Rate {
  k: number;
  n: number;
  p: number;
  low: number;
  high: number;
  /** 구간과 표본 판정에 쓴 유효 표본 수. 독립이 아닌 답변을 합산했을 때 n보다 작다 */
  nEff: number;
}

/**
 * 등장률과 Wilson 90% 구간. n이 0이면 null.
 * nEff: 여러 AI가 같은 질문에 한 답변을 합산하면 답변끼리 독립이 아니다. 그때는 구간과 표본 판정을
 * 더 작은 유효 표본(가장 많이 답한 AI의 답변 수 ≈ 질문 수)으로 계산해 넓게(보수적으로) 잡는다.
 */
export function rate(k: number, n: number, nEff: number = n, z: number = RULES.z): Rate | null {
  if (!(n > 0) || !(k >= 0) || k > n) return null;
  const m = Math.min(n, Math.max(1, nEff));
  const p = k / n;
  const den = 1 + (z * z) / m;
  const centre = (p + (z * z) / (2 * m)) / den;
  const half = (z * Math.sqrt((p * (1 - p)) / m + (z * z) / (4 * m * m))) / den;
  return { k, n, p, low: Math.max(0, centre - half), high: Math.min(1, centre + half), nEff: m };
}

export function sampleLevel(n: number | null | undefined): SampleLevel {
  if (!n || n <= 0) return 'none';
  if (n < RULES.sample.limited) return 'insufficient';
  if (n < RULES.sample.sufficient) return 'limited';
  return 'sufficient';
}

/** 레시피 등급: 구간이 한 등급 안에 다 들어갈 때만 말한다. 표본이 부족하면 판단하지 않는다 */
export function tierOf(r: Rate | null): Tier {
  if (!r) return 'none';
  if (r.nEff < RULES.sample.limited) return 'insufficient';
  if (r.high < RULES.tier.nearZeroHigh) return 'near-zero';
  if (r.high < RULES.tier.lowHigh) return 'low';
  if (r.low >= RULES.tier.highLow) return 'high';
  if (r.low >= RULES.tier.lowHigh && r.high < RULES.tier.highLow) return 'moderate';
  return 'uncertain';
}

/** 판단에 쓸 수 있는 등급인지 (표본 부족·데이터 없음이 아님) */
export const isJudged = (t: Tier) => t !== 'insufficient' && t !== 'none';

/** 두 구간이 겹치는지. 겹치면 차이를 말하지 않는다 */
export const overlaps = (a: Rate, b: Rate) => a.low <= b.high && b.low <= a.high;

/** 구성비: 유형별 인용 수 → 비율 (합 1). 인용이 없으면 null */
export function composition(citations: Partial<Record<SourceType, number>>): Record<SourceType, number> | null {
  const total = SOURCE_TYPES.reduce((s, t) => s + (citations[t] ?? 0), 0);
  if (!(total > 0)) return null;
  return Object.fromEntries(SOURCE_TYPES.map((t) => [t, (citations[t] ?? 0) / total])) as Record<SourceType, number>;
}

/** 편식 지수: 정규화한 허핀달-허시먼 지수 (유형 9개 고정, 0~100) */
export function dietIndex(shares: Record<SourceType, number>): number {
  const k = SOURCE_TYPES.length;
  const hhi = SOURCE_TYPES.reduce((s, t) => s + shares[t] ** 2, 0);
  return Math.round((100 * (hhi - 1 / k)) / (1 - 1 / k));
}

/** 분야 단위 표본 수준: AI별 답변 수의 범위로 정한다 */
export function categoryLevel(sample: { min: number; max: number; models: number } | null): SampleLevel {
  if (!sample || sample.models === 0 || sample.max <= 0) return 'none';
  if (sample.min >= RULES.sample.sufficient && sample.models >= 2) return 'sufficient';
  if (sample.max >= RULES.sample.limited) return 'limited';
  return 'insufficient';
}
