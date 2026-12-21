import type { CheckedAi } from '../data/validate';
import { SOURCE_TYPE_INFO, SOURCE_TYPES, type SourceType } from '../domain/sourceTypes';
import { IndexValue } from './IndexValue';
import { pct } from './format';

/** 구성비(합 100%)는 누적 막대가 맞다. 질문 단위 데이터가 있는 AI만 그린다 */
export function CompositionBars({ ais }: { ais: CheckedAi[] }) {
  const rows = ais.filter((a) => a.status === 'ok' && a.shares);
  return (
    <>
      <ul className="legend" aria-label="출처 유형 색">
        {SOURCE_TYPES.map((t) => (
          <li key={t}>
            <i style={{ background: SOURCE_TYPE_INFO[t].color }} aria-hidden="true" />
            {SOURCE_TYPE_INFO[t].label}
          </li>
        ))}
      </ul>
      <ul className="cmp">
        {rows.map((a) => {
          const s = a.shares as Record<SourceType, number>;
          const desc = SOURCE_TYPES.filter((t) => s[t] > 0)
            .map((t) => `${SOURCE_TYPE_INFO[t].label} ${pct(s[t])}`)
            .join(', ');
          return (
            <li key={a.obs.model.id}>
              <span className="cmp-ai">{a.obs.model.name}</span>
              <div className="cbar" role="img" aria-label={`${a.obs.model.name} 구성비: ${desc}`}>
                {SOURCE_TYPES.filter((t) => s[t] > 0).map((t) => (
                  <i key={t} style={{ flexGrow: s[t], background: SOURCE_TYPE_INFO[t].color }} title={`${SOURCE_TYPE_INFO[t].label} ${pct(s[t])}`} />
                ))}
              </div>
              <span className="cmp-idx">
                <small>편식 지수</small>
                {a.index ? <IndexValue index={a.index} /> : <span className="idx hidden">–</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
