// 공유 카드(화면·PNG)가 같이 쓰는 요약: AI마다 등장률이 높은 유형 3개
import type { CheckedDiet } from '../data/validate';
import { SOURCE_TYPES, type SourceType } from '../domain/sourceTypes';
import { RULES, rate, type Rate } from '../domain/stats';

export interface ShareRow {
  name: string;
  answers: number;
  weak: boolean;
  top: { type: SourceType; rate: Rate }[];
}

export function shareSummary(c: CheckedDiet): { rows: ShareRow[]; otherHeavy: string[] } {
  const ok = c.ais.filter((a) => a.status === 'ok');
  const rows = ok.map((a) => ({
    name: a.obs.model.name,
    answers: a.obs.answers,
    weak: a.level === 'insufficient',
    top: SOURCE_TYPES.filter((t) => t !== 'other')
      .flatMap((t) => {
        const v = a.presence[t];
        const r = v === null ? null : rate(v, a.obs.answers);
        return r && r.k > 0 ? [{ type: t, rate: r }] : [];
      })
      .sort((x, y) => y.rate.p - x.rate.p)
      .slice(0, 3),
  }));
  const otherHeavy = ok
    .filter((a) => {
      const v = a.presence.other;
      const r = v === null ? null : rate(v, a.obs.answers);
      return r && r.n >= RULES.sample.limited && r.low >= RULES.otherWarnLow;
    })
    .map((a) => a.obs.model.name);
  return { rows, otherHeavy };
}
