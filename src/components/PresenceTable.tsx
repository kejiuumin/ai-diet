import type { CheckedAi } from '../data/validate';
import { SOURCE_TYPE_INFO, SOURCE_TYPES, type SourceType } from '../domain/sourceTypes';
import { rate } from '../domain/stats';
import { share } from './format';

/** AI × 유형 등장률 표. 칸마다 독립된 0~100% 막대 (합이 100%가 아님) */
export function PresenceTable({ ais, selected, onSelect }: { ais: CheckedAi[]; selected: SourceType; onSelect: (t: SourceType) => void }) {
  const cols = ais.filter((a) => a.status === 'ok');
  const weak = cols.some((a) => a.level === 'insufficient');
  return (
    <>
      <div className="table-scroll" role="region" aria-label="AI별 출처 유형 등장률 표 (가로로 밀어 보기)" tabIndex={0}>
        <table className="ptable">
          <caption className="sr-only">출처 유형별로, 그 유형을 1번 이상 인용한 답변의 비율 (AI별)</caption>
          <thead>
            <tr>
              <th scope="col">출처 유형</th>
              {cols.map((a) => (
                <th scope="col" key={a.obs.model.id}>
                  {a.obs.model.name}
                  <small>답변 {a.obs.answers}개{a.level === 'insufficient' ? '*' : ''}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {SOURCE_TYPES.map((t) => (
              <tr key={t} className={t === selected ? 'sel' : ''}>
                <th scope="row">
                  <button className="ptype" aria-pressed={t === selected} onClick={() => onSelect(t)}>
                    <i style={{ background: SOURCE_TYPE_INFO[t].color }} aria-hidden="true" />
                    {SOURCE_TYPE_INFO[t].label}
                  </button>
                </th>
                {cols.map((a) => {
                  const v = a.presence[t];
                  const r = v === null ? null : rate(v, a.obs.answers);
                  return (
                    <td key={a.obs.model.id} className={a.level === 'insufficient' ? 'weak' : ''}>
                      {r ? (
                        <>
                          <span className="pv">{share(r.k, r.n)}</span>
                          <span className="pbar" aria-hidden="true">
                            <i style={{ width: `${r.p * 100}%`, background: SOURCE_TYPE_INFO[t].color }} />
                          </span>
                        </>
                      ) : (
                        <span className="pv none">자료 없음</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="fine">
        칸의 숫자는 그 AI의 답변 중 해당 유형 출처가 1번 이상 등장한 비율이에요. 한 답변이 여러 유형을 인용하므로 세로로 더해도 100%가 아니에요.
        {weak && ' * 답변 30개 미만인 AI는 비율 대신 "그 유형이 나온 답변 수/전체 답변 수"로 적고, 등급과 범위를 매기지 않아요.'} 유형 이름을 누르면 아래에서 AI별로 비교해요.
      </p>
    </>
  );
}
