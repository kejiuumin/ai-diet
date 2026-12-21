import type { CheckedAi } from '../data/validate';
import { SOURCE_TYPE_INFO, SOURCE_TYPES } from '../domain/sourceTypes';
import { rate } from '../domain/stats';
import { LevelBadge } from './Badges';
import { IndexValue } from './IndexValue';
import { isSmall, share } from './format';

const EMPTY = {
  'no-answers': '이 분야에서 답한 기록이 없습니다.',
  invalid: '자료에 오류가 있어 표시하지 않습니다.',
} as const;

/** AI 한 곳의 정보 영양 성분표. 식품 성분표의 '% 기준치'처럼 유형마다 독립된 비율(등장률)을 적는다 */
export function NutritionLabel({ ai }: { ai: CheckedAi }) {
  const { obs, status, period } = ai;
  return (
    <article className={`nlabel ${status === 'ok' ? '' : 'empty'}`} aria-label={`${obs.model.name} 정보 영양 성분표`}>
      <header>
        <h3>정보 영양 성분표</h3>
        <p className="nl-ai">{obs.model.name}</p>
        <p className="nl-serving">
          <span>1회 제공량</span>
          <b>답변 1개</b>
        </p>
        <p className="nl-serving">
          <span>분석 표본</span>
          {status === 'invalid' ? (
            <span>–</span>
          ) : (
            <span>
              <b>답변 {obs.answers}개</b> (인용 {obs.citedAnswers}개)
            </span>
          )}
        </p>
        <p className="nl-serving">
          <span>표본 수준</span>
          <LevelBadge level={ai.level} />
        </p>
      </header>
      {ai.index && (
        <div className="nl-index">
          <span>편식 지수</span>
          <IndexValue index={ai.index} />
        </div>
      )}
      {status === 'ok' ? (
        <table>
          <caption className="sr-only">{obs.model.name}: 출처 유형별 등장률</caption>
          <thead>
            <tr>
              <th scope="col">출처 유형</th>
              <th scope="col">등장률</th>
            </tr>
          </thead>
          <tbody>
            {SOURCE_TYPES.map((t) => {
              const v = ai.presence[t];
              const r = v === null ? null : rate(v, obs.answers);
              return (
                <tr key={t} className={!r || r.k === 0 ? 'zero' : ''}>
                  <th scope="row">
                    <i style={{ background: SOURCE_TYPE_INFO[t].color }} aria-hidden="true" />
                    {SOURCE_TYPE_INFO[t].label}
                  </th>
                  <td>
                    {r ? (
                      <>
                        <span className="nl-bar" aria-hidden="true">
                          <i style={{ width: `${r.p * 100}%`, background: SOURCE_TYPE_INFO[t].color }} />
                        </span>
                        <b>{share(r.k, r.n)}</b>
                      </>
                    ) : (
                      <b>자료 없음</b>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="nl-empty">{EMPTY[status]}</p>
      )}
      <footer>
        {ai.status === 'ok' && isSmall(ai.obs.answers) ? '답변 30개 미만이라 "나온 답변 수/전체 답변 수"로 적어요' : '등장률: 답변 중 그 유형이 1번 이상 나온 비율(합 ≠ 100%)'} · {period} · GenRank.com 공식 9분류
      </footer>
    </article>
  );
}
