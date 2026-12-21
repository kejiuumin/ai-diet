import type { Rate } from '../domain/stats';

export const pct = (x: number) => (x >= 0.995 ? '100%' : x < 0.005 && x > 0 ? '<1%' : `${Math.round(x * 100)}%`);
export const rangeText = (r: Rate) => `${Math.round(r.low * 100)}~${Math.round(r.high * 100)}%`;
