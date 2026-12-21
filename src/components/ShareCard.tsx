import type { CheckedDiet } from '../data/validate';
import { SOURCE_TYPE_INFO } from '../domain/sourceTypes';
import { sampleRange } from './cardText';
import { pct } from './format';
import { shareSummary } from './shareSummary';

/** 공유용 요약 카드 (4:5). PNG 저장은 shareCanvas.ts가 같은 구성으로 그린다 */
export function ShareCard({ checked, demo }: { checked: CheckedDiet; demo: boolean }) {
  const { rows, otherHeavy } = shareSummary(checked);
  return (
    <div className="share-card">
      <div className="sc-top">
        <span className="sc-logo">AI DIET</span>
        <span>{checked.diet.period}</span>
      </div>
      <p className="sc-kicker">분야별 AI 정보 식단 · 자주 등장한 출처</p>
      <h2 className="clamp-2">{checked.diet.category.name}</h2>
      <ul className="sc-rows">
        {rows.map((r) => (
          <li key={r.name}>
            <span className="sc-ai" title={r.name}>
              {r.name}
              {r.weak && '*'}
            </span>
            <span className="sc-top3">
              {r.top.length
                ? r.top.map((x) => (
                    <span key={x.type}>
                      <i style={{ background: SOURCE_TYPE_INFO[x.type].color }} aria-hidden="true" />
                      {SOURCE_TYPE_INFO[x.type].label} {pct(x.rate.p)}
                    </span>
                  ))
                : '인용 없음'}
            </span>
          </li>
        ))}
      </ul>
      <p className="sc-def">숫자: 답변 중 그 유형 출처가 1번 이상 나온 비율(등장률){rows.some((r) => r.weak) ? ' · * 표본 부족, 참고용' : ''}</p>
      {otherHeavy.length > 0 && <p className="sc-warn">⚠ {otherHeavy.join(', ')}: 답변 절반 이상에 '기타' 출처</p>}
      <p className="sc-q">당신의 AI는 무엇을 먹고 있을까?</p>
      <div className="sc-foot">
        <span>
          출처: GenRank.com 데이터 기반 분석 · {sampleRange(rows.map((r) => r.answers))}
        </span>
        {demo && <b className="sc-demo">DEMO 데이터</b>}
      </div>
    </div>
  );
}
