import type { CheckedAi } from '../data/validate';
import { SOURCE_TYPES } from '../domain/sourceTypes';
import { rate } from '../domain/stats';

export const NARROW = '(max-width: 640px)';

/** 접힌 줄에 보여 줄 요약: 등장률이 높은 유형 3개(기타 제외), 빠진 유형 수 */
export function labelSummary(ai: CheckedAi) {
  if (ai.status !== 'ok') return { top: [], missing: 0 };
  const top = SOURCE_TYPES.filter((t) => t !== 'other' && ai.presence[t] !== null)
    .map((t) => ({ type: t, k: ai.presence[t]!, n: ai.obs.answers, p: rate(ai.presence[t]!, ai.obs.answers)!.p }))
    .sort((a, b) => b.p - a.p)
    .slice(0, 3);
  const missing = SOURCE_TYPES.filter((t) => ai.presence[t] === null).length;
  return { top, missing };
}

