// 분야 식단 '읽는 법' 문장. 데이터가 정한 사실만 쓰고, 구간이 겹치면 AI 간 차이를 말하지 않는다.
import type { CheckedDiet } from '../data/validate';
import { SOURCE_TYPE_INFO, SOURCE_TYPES } from './sourceTypes';
import { RULES, overlaps, rate, tierOf, type Rate } from './stats';

export interface Insight {
  kind: 'top' | 'diff' | 'other' | 'nocite' | 'domains' | 'limit';
  text: string;
}

const P = (r: Rate) => `${Math.round(r.p * 100)}%`;

export function readDiet(c: CheckedDiet): Insight[] {
  const out: Insight[] = [];
  const ok = c.ais.filter((a) => a.status === 'ok');
  const judged = ok.filter((a) => a.level === 'limited' || a.level === 'sufficient');
  if (!judged.length) {
    out.push({ kind: 'limit', text: `모든 AI의 답변이 ${RULES.sample.limited}개 미만이라 등장률로 판단하지 않아요. 아래 숫자는 참고용 기록이에요.` });
  }

  // 자주 등장한 유형: AI 여러 곳에서 '자주 등장'인 유형
  const highBy = SOURCE_TYPES.filter((t) => t !== 'other').map((t) => ({
    t,
    ais: judged.filter((a) => {
      const v = a.presence[t];
      return v !== null && tierOf(rate(v, a.obs.answers)) === 'high';
    }),
  }));
  const top = highBy.filter((x) => x.ais.length).sort((a, b) => b.ais.length - a.ais.length)[0];
  if (top)
    out.push({
      kind: 'top',
      text: `${SOURCE_TYPE_INFO[top.t].label} 출처가 AI ${top.ais.length}곳(${top.ais.map((a) => a.obs.model.name).join(', ')})의 답변에 자주 등장했어요.`,
    });

  // AI 간 차이: 같은 기간이고, 구간이 겹치지 않는 가장 큰 차이 하나
  if (c.comparable && judged.length >= 2) {
    let best: { t: string; hi: { name: string; r: Rate }; lo: { name: string; r: Rate } } | null = null;
    for (const t of SOURCE_TYPES) {
      const rs = judged.flatMap((a) => {
        const v = a.presence[t];
        const r = v === null ? null : rate(v, a.obs.answers);
        return r ? [{ name: a.obs.model.name, r }] : [];
      });
      if (rs.length < 2) continue;
      const hi = rs.reduce((m, x) => (x.r.p > m.r.p ? x : m));
      const lo = rs.reduce((m, x) => (x.r.p < m.r.p ? x : m));
      if (!overlaps(hi.r, lo.r) && (!best || hi.r.p - lo.r.p > best.hi.r.p - best.lo.r.p)) best = { t, hi, lo };
    }
    if (best)
      out.push({
        kind: 'diff',
        text: `${SOURCE_TYPE_INFO[best.t as keyof typeof SOURCE_TYPE_INFO].label} 등장률은 ${best.hi.name}(${P(best.hi.r)})와 ${best.lo.name}(${P(best.lo.r)}) 사이에 뚜렷한 차이가 있어요. 두 AI의 90% 범위가 겹치지 않아요.`,
      });
    else out.push({ kind: 'diff', text: 'AI 사이의 등장률 차이는 90% 범위가 겹쳐, 뚜렷한 차이라고 말하지 않아요.' });
  }

  // 기타 비중
  const otherHeavy = judged.filter((a) => {
    const v = a.presence.other;
    const r = v === null ? null : rate(v, a.obs.answers);
    return r && r.low >= RULES.otherWarnLow;
  });
  if (otherHeavy.length)
    out.push({ kind: 'other', text: `${otherHeavy.map((a) => a.obs.model.name).join(', ')}의 답변 절반 이상에 '기타'로 분류된 출처가 등장해요. 유형 분류가 설명하지 못하는 부분이 커요.` });

  // 인용 없는 답변
  const noCite = ok.filter((a) => a.obs.answers >= RULES.sample.limited && (a.obs.answers - a.obs.citedAnswers) / a.obs.answers >= RULES.noCiteWarn);
  if (noCite.length)
    out.push({ kind: 'nocite', text: noCite.map((a) => `${a.obs.model.name}는 답변 ${a.obs.answers}개 중 ${a.obs.answers - a.obs.citedAnswers}개`).join(', ') + '에서 출처를 하나도 인용하지 않았어요.' });

  // 공통·고유 도메인
  if (c.domains.length) {
    const shared = c.domains.filter((d) => Object.values(d.byModel).filter((v) => v > 0).length >= 2).length;
    out.push({
      kind: 'domains',
      text: `관측 도메인 ${c.domains.length}개 중 ${shared}개는 AI 2곳 이상이, ${c.domains.length - shared}개는 AI 한 곳만 인용했어요${c.diet.domainLimit ? ` (상위 ${c.diet.domainLimit}개 목록 기준)` : ''}.`,
    });
  }
  return out;
}
