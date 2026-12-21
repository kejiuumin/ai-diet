import { RULES, type Rate } from '../domain/stats';

export const pct = (x: number) => (x >= 0.995 ? '100%' : x < 0.005 && x > 0 ? '<1%' : `${Math.round(x * 100)}%`);
/** 답변이 등급 기준(30개) 미만이면 비율 대신 개수로만 말한다: 작은 표본의 %는 실제보다 정확해 보이기 때문이다 */
export const isSmall = (n: number) => n < RULES.sample.limited;
/** 등장 표기: 표본이 작으면 '3/8', 충분하면 '38%' */
export const share = (k: number, n: number) => (isSmall(n) ? `${k}/${n}` : pct(k / n));
/** 화면 낭독기용 긴 표기 */
export const shareLong = (k: number, n: number) => (isSmall(n) ? `답변 ${n}개 중 ${k}개` : pct(k / n));
export const rangeText = (r: Rate) => `${Math.round(r.low * 100)}~${Math.round(r.high * 100)}%`;
