import type React from 'react';
import { SOURCE_TYPE_INFO, SOURCE_TYPES } from '../domain/sourceTypes';
import { RULES } from '../domain/stats';
import { LEVEL_INFO, TIER_INFO } from '../domain/labels';
import type { DataMeta } from '../data/model';
import { collectionText } from '../domain/profile';

// 차례 링크: 주소(#/…)로 화면을 바꾸는 앱이라, 링크 대신 해당 절로 스크롤하고 초점을 옮긴다
function jump(e: React.MouseEvent) {
  const a = (e.target as HTMLElement).closest('a');
  const id = a?.getAttribute('href')?.slice(1);
  if (!id) return;
  e.preventDefault();
  const el = document.getElementById(id);
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  el?.focus({ preventScroll: true });
}

const P = (x: number) => `${Math.round(x * 100)}%`;

/** 분석 방법과 데이터 신뢰도. '확정'과 '잠정'을 구분해 적는다 */
export default function Method({ meta }: { meta: DataMeta | null }) {
  const c = meta?.counts;
  const panel = meta?.panel ?? [];
  const top = meta?.rules?.domainTop ?? 20;
  return (
    <article className="method">
      <p className="kicker">DISCOVER · 분석 방법</p>
      <h1>AI DIET는 무엇을, 어떻게 재나요?</h1>
      <nav className="toc" aria-label="이 페이지 차례" onClick={jump}>
        <a href="#m-what">재는 것</a>
        <a href="#m-not">재지 않는 것</a>
        <a href="#m-data">이번 데이터</a>
        <a href="#m-ais">측정한 AI</a>
        <a href="#m-types">출처 유형</a>
        <a href="#m-metrics">등장률</a>
        <a href="#m-sample">표본과 90% 범위</a>
        <a href="#m-recipe">레시피 판정</a>
        <a href="#m-domains">도메인 목록</a>
        <a href="#m-compare">비교 규칙</a>
        <a href="#m-limits">알려진 한계</a>
      </nav>

      <section id="m-what" tabIndex={-1}>
        <h2>재는 것</h2>
        <p>
          GenRank.com은 매주 여러 AI에게 같은 질문을 던지고 답변을 기록합니다. 답변에는 AI가 참고한 웹 페이지(인용 출처)가 붙습니다. AI DIET는 이 <b>인용 출처의 유형</b>을 분야별로 모아
          보여 주고, 그 관측을 바탕으로 원하는 출처를 요청하는 질문(정보 레시피)을 만듭니다.
        </p>
        <p>
          쓰는 자료는 GenRank.com 공개 API의 분야별 인용 집계입니다. 측정 방식과 자료 정의는{' '}
          <a href="https://www.genrank.com/data/api" target="_blank" rel="noopener">
            GenRank.com API 문서
          </a>
          에서 직접 확인할 수 있어요. 분야별 브랜드 순위는{' '}
          <a href="https://www.genrank.com" target="_blank" rel="noopener">
            GenRank.com
          </a>
          에서 볼 수 있어요.
        </p>
      </section>

      <section id="m-not" tabIndex={-1}>
        <h2>재지 않는 것</h2>
        <ul className="not-list">
          <li>
            <b>AI가 학습한 데이터 전체</b> 답변에 표시된 인용 출처만 봅니다.
          </li>
          <li>
            <b>답의 정확성·진실성</b> 어떤 출처를 인용했는지와 답이 맞는지는 별개입니다.
          </li>
          <li>
            <b>출처의 품질·신뢰성</b> 유형은 사이트의 종류일 뿐 품질 평가가 아닙니다.
          </li>
          <li>
            <b>AI의 우열</b> 어떤 유형의 비중이 높다고 더 좋은 AI라는 뜻이 아닙니다.
          </li>
          <li>
            <b>앞으로의 답변</b> 지난 관측입니다. 같은 AI도 다음 주, 다른 질문, 다른 앱 버전에서 다르게 답할 수 있습니다.
          </li>
          <li>
            <b>프롬프트의 효과</b> GenRank.com은 정해진 질문만 측정합니다. 레시피의 조건이 실제로 출처를 바꾸는지는 측정하지 않습니다.
          </li>
        </ul>
      </section>


      <section id="m-data" tabIndex={-1}>
        <h2>이번 데이터</h2>
        {c && meta ? (
          <>
            <dl className="basis">
              <div>
                <dt>기준 주</dt>
                <dd>{meta.period}</dd>
              </div>
              <div>
                <dt>GenRank.com 측정 방법 버전</dt>
                <dd>{meta.methodologyVersion ?? '–'}</dd>
              </div>
              <div>
                <dt>분야</dt>
                <dd>
                  전체 {c.total.toLocaleString()}개 중 기준 주 관측 {c.ok.toLocaleString()}개
                </dd>
              </div>
              <div>
                <dt>등급까지 매기는 분야</dt>
                <dd>
                  {c.graded}개 (AI 한 곳당 답변 {meta.rules?.minAnswersForGrade ?? RULES.sample.limited}개 이상)
                </dd>
              </div>
            </dl>
            <ul>
              <li>
                기준 주에 관측이 없는 분야 {c.noObservation}개는 '관측 데이터 없음'으로, 현재 AI 구성으로 바뀌기 전(2026년 12월 6일 이전)에만 관측된 분야 {c.stale}개는 '최근 관측 주'만 보여 주고
                수치는 쓰지 않습니다.
              </li>
              <li>
                가장 세부 분야(3단계)는 질문이 적어 AI 한 곳당 답변이 대개 8개 이하입니다. 이런 분야는 비율·등급 대신 <b>'8개 중 5개'처럼 개수만</b> 보여 주고, 판단이 필요하면 답변이 충분한 가장 가까운
                상위 분야를 안내합니다.
              </li>
              <li>
                AI별 전체 성향은 중복을 피하려고 하위 분야가 없는 분야 {c.leaves}개의 답변만 합쳐 계산합니다. 상위 분야의 집계에는 하위 분야의 질문이 이미 들어 있기 때문입니다.
              </li>
              <li>지역별 질문은 따로 집계되어 이 전국 데이터에 섞지 않았습니다.</li>
            </ul>
          </>
        ) : (
          <p>{meta ? `${meta.period} · ${meta.source}` : '데이터 정보를 불러오는 중이에요.'} 실제 수집 데이터가 연결되면 이 자리에 분야 수와 기준 주를 보여 줍니다.</p>
        )}
        <p className="fine">
          {meta?.attribution ?? '출처: GenRank.com'}. AI DIET는 원문 URL과 제목을 공개하지 않고, 분야마다 가공한 비율과 상위 {top}개 도메인만 보여 줍니다.
        </p>
      </section>

      <section id="m-ais" tabIndex={-1}>
        <h2>측정한 AI {panel.length ? `${panel.length}곳` : ''}</h2>
        <p>모든 AI가 같은 주에 같은 질문을 한 번씩 받습니다. 다만 수집 방식이 둘로 나뉘어, 같은 줄에 놓고 볼 때 주의가 필요합니다.</p>
        {panel.length > 0 && (
          <table className="rule-table">
            <thead>
              <tr>
                <th scope="col">AI</th>
                <th scope="col">수집 방식</th>
                <th scope="col">현재 구성으로 측정한 시작일</th>
              </tr>
            </thead>
            <tbody>
              {panel.map((m) => (
                <tr key={m.id}>
                  <th scope="row">{m.name}</th>
                  <td>
                    {m.collection === 'serp' ? '검색형' : '대화형'} · {collectionText(m.collection)}
                  </td>
                  <td>{m.effectiveFrom.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <ul>
          <li>
            <b>대화형</b>은 GenRank.com이 모델 API에 웹 검색을 켜고 질문한 결과입니다. 여러분이 쓰는 앱과 모델 버전, 설정이 다를 수 있습니다.
          </li>
          <li>
            <b>검색형</b>(네이버 AI 브리핑·AI 탭, 구글 AI 개요)은 검색 결과 화면에 붙는 AI 요약을 수집한 것입니다. 프롬프트를 넣는 방식이 아니어서, 레시피에서 AI를 고르지 않으면 기준에서 뺍니다.
          </li>
        </ul>
      </section>

      <section id="m-types" tabIndex={-1}>
        <h2>출처 유형 9가지</h2>
        <p>GenRank.com이 출처마다 붙인 분류를 그대로 씁니다. 한국어 이름은 AI DIET가 붙인 것이고, 옆의 영문이 원래 분류 값입니다.</p>
        <ul className="type-grid">
          {SOURCE_TYPES.map((t) => (
            <li key={t}>
              <i style={{ background: SOURCE_TYPE_INFO[t].color }} aria-hidden="true" />
              <b>{SOURCE_TYPE_INFO[t].label}</b>
              <code>{t}</code>
            </li>
          ))}
        </ul>
        <p>
          '논문', '공식 기업 자료'처럼 9분류에 없는 출처는 관측할 수 없어, 레시피에서 <b>관측 데이터 없음</b>으로 따로 표시합니다. 분류가 이상해 보이는 사이트가 있어도 AI DIET가 임의로 고치지 않습니다.
        </p>
      </section>

      <section id="m-metrics" tabIndex={-1}>
        <h2>등장률: 그 유형을 인용한 답변의 비율</h2>
        <p>
          등장률 = 그 유형 출처를 1번 이상 인용한 답변 수 ÷ 답변 수. 유형마다 따로 세므로 9개 유형의 합은 100%가 아닙니다. 답변 하나가 공공과 언론을 함께 인용하면 두 유형 모두에 1번씩 셉니다.
        </p>
        <div className="example">
          <p>
            예) 답변 10개 중 4개가 공공 출처를 인용했다면 공공 <b>등장률은 40%</b>입니다. 그 4개 답변이 다른 출처를 훨씬 많이 함께 인용했더라도 등장률은 그대로입니다.
          </p>
        </div>
        <p>
          <b>계산하지 않는 숫자</b>: GenRank.com의 분야 집계는 유형별 '인용한 답변 수'만 주고 유형별 인용 건수는 주지 않습니다. 그래서 전체 인용 중 각 유형이 차지한 비율(구성비)과, 한 유형에 얼마나
          몰렸는지를 나타내는 편식 지수는 지금 데이터로 계산하지 않습니다.
        </p>
      </section>

      <section id="m-sample" tabIndex={-1}>
        <h2>
          표본 수준과 90% 범위 <span className="badge">기준은 잠정</span>
        </h2>
        <table className="rule-table">
          <thead>
            <tr>
              <th scope="col">AI별 답변 수</th>
              <th scope="col">표시</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{RULES.sample.limited}개 미만</td>
              <td>
                {LEVEL_INFO.insufficient.mark} {LEVEL_INFO.insufficient.label}: 숫자는 기록으로만 보여 주고 판단하지 않음
              </td>
            </tr>
            <tr>
              <td>
                {RULES.sample.limited}~{RULES.sample.sufficient - 1}개
              </td>
              <td>
                {LEVEL_INFO.limited.mark} {LEVEL_INFO.limited.label}: 90% 범위와 함께 판단
              </td>
            </tr>
            <tr>
              <td>{RULES.sample.sufficient}개 이상</td>
              <td>
                {LEVEL_INFO.sufficient.mark} {LEVEL_INFO.sufficient.label}
              </td>
            </tr>
          </tbody>
        </table>
        <p>
          <b>90% 범위</b>는 관측된 등장률이 표본 때문에 얼마나 흔들릴 수 있는지를 보여 줍니다(Wilson 구간). 답변 30개에서 0번 관측되면 등장률이 약 8% 아래일 가능성이 크다고 말할 수 있고, 80개면 약 3%
          아래라고 말할 수 있습니다. 같은 틀의 질문이 반복되는 분야는 실제 흔들림이 더 클 수 있습니다. 이 범위는 '기준 주의 이 질문들'에 대한 것이고, 다음 주의 값을 예측하지 않습니다.
        </p>
      </section>

      <section id="m-recipe" tabIndex={-1}>
        <h2>
          레시피의 등장 수준 판정 <span className="badge">기준은 잠정</span>
        </h2>
        <p>
          90% 범위 전체가 한 구간 안에 들어갈 때만 수준을 말하고, 걸치면 판단을 보류합니다. AI마다 출처 습관이 크게 달라 <b>여러 AI를 합산하지 않습니다</b>. 쓸 AI를 고르면 그 AI의 관측을, 고르지
          않으면 대화형 AI 중 그 유형을 가장 드물게 인용한 AI를 기준으로 삼습니다(어느 대화형 AI에 붙여 넣어도 조건이 약해지지 않게).
        </p>
        <p>
          근거는 <b>고른 분야 → 상위 분야 → AI 전체 성향</b> 순서로, 기준이 되는 모든 AI의 답변이 {RULES.sample.limited}개 이상인 가장 가까운 단계에서 가져옵니다. 넓은 단계를 썼다면 결과에 그
          사실을 알립니다. 분야를 고르지 않아도 AI 전체 성향으로 레시피를 만들 수 있지만, 고른 주제와 다를 수 있습니다.
        </p>
        <table className="rule-table">
          <thead>
            <tr>
              <th scope="col">판정</th>
              <th scope="col">조건</th>
              <th scope="col">프롬프트 변화</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                {TIER_INFO.high.mark} {TIER_INFO.high.label}
              </td>
              <td>범위 하한 {P(RULES.tier.highLow)} 이상</td>
              <td>기본 조건</td>
            </tr>
            <tr>
              <td>
                {TIER_INFO.moderate.mark} {TIER_INFO.moderate.label}
              </td>
              <td>
                범위 전체가 {P(RULES.tier.lowHigh)}~{P(RULES.tier.highLow)} 안
              </td>
              <td>우선 요청</td>
            </tr>
            <tr>
              <td>
                {TIER_INFO.uncertain.mark} {TIER_INFO.uncertain.label}
              </td>
              <td>범위가 경계({P(RULES.tier.lowHigh)} 또는 {P(RULES.tier.highLow)})에 걸침</td>
              <td>우선 요청</td>
            </tr>
            <tr>
              <td>
                {TIER_INFO.low.mark} {TIER_INFO.low.label}
              </td>
              <td>범위 상한 {P(RULES.tier.lowHigh)} 미만</td>
              <td>최소 1개 요구, 못 찾으면 명시, 다른 출처로 위장 금지</td>
            </tr>
            <tr>
              <td>
                {TIER_INFO['near-zero'].mark} {TIER_INFO['near-zero'].label}
              </td>
              <td>범위 상한 {P(RULES.tier.nearZeroHigh)} 미만</td>
              <td>존재부터 확인, 대체 금지, 분류 근거 요구</td>
            </tr>
            <tr>
              <td>
                {TIER_INFO.insufficient.mark} {TIER_INFO.insufficient.label}
              </td>
              <td>답변 {RULES.sample.limited}개 미만 (더 넓은 단계에도 근거가 없을 때)</td>
              <td>관측 미반영, 선택한 조건만</td>
            </tr>
            <tr>
              <td>
                {TIER_INFO.none.mark} {TIER_INFO.none.label}
              </td>
              <td>관측이 없거나 그 유형 자료가 빠짐 (0건과 구분)</td>
              <td>관측 미반영, 선택한 조건만</td>
            </tr>
          </tbody>
        </table>
        <p>
          그 밖에 '기타' 출처가 답변 절반 이상에 나오면 출처 성격을 직접 밝히라는 조건을, 출처 없는 답변이 {P(RULES.noCiteWarn)} 이상이면 주장마다 링크를 붙이라는 조건을, 고르지 않은 유형이 범위 하한 {P(RULES.dominantLow)} 이상으로 쏠려 있으면 그 유형에만 기대지 말라는 조건을 더합니다. 줄이고 싶다고 고른 유형이 관측에서 자주 나왔다면 다른 유형을 먼저 찾아 달라는 조건을 더합니다. 조건마다 근거(관측 데이터·사용자 선택·정보 목적·분야 특성·기본 안전)를 함께 보여 줍니다. 이 프롬프트가 실제 AI의 출처 선택을 바꾸는지는 아직 검증하지 않았습니다.
        </p>
      </section>

      <section id="m-domains" tabIndex={-1}>
        <h2>도메인 목록의 한계</h2>
        <p>
          GenRank.com 집계는 분야·주마다 많이 인용된 도메인 목록의 앞부분만 담고 있고, AI DIET는 그중 상위 {top}개만 보여 줍니다. 등장률이 낮은 유형일수록 목록에서 빠지기 쉬워, 등장은 했는데
          사이트를 보여 줄 수 없는 경우가 있습니다. 이때는 '목록 밖'이라고 표시하고, 관측되지 않은 사이트를 채워 넣지 않습니다.
        </p>
      </section>

      <section id="m-compare" tabIndex={-1}>
        <h2>비교 규칙</h2>
        <ul>
          <li>같은 분야, 같은 분석 기간의 자료끼리만 나란히 비교합니다.</li>
          <li>AI 간 순위는 매기지 않습니다. 90% 범위가 겹치지 않을 때만 '뚜렷한 차이'라고 말합니다.</li>
          <li>AI별 답변 수가 크게 다르면(가장 적은 쪽이 가장 많은 쪽의 {P(RULES.sampleGapRatio)} 미만) 따로 알립니다.</li>
          <li>숫자가 맞지 않는 자료는 그리지 않고, 그 사실을 화면에 알립니다.</li>
        </ul>
      </section>
      <section id="m-limits" tabIndex={-1}>
        <h2>알려진 한계</h2>
        <ul>
          <li>
            <b>'기타'가 많습니다.</b> 2026년 12월 20일 주 기준, 관측된 분야 561개의 절반에서 답변의 72% 이상에 '기타'로 분류된 출처가 등장했고, 543개 분야에서는 50% 이상이었습니다. 9개 유형만으로
            출처 성격을 다 설명할 수 없어, 레시피는 이런 경우 출처마다 성격을 직접 밝히라고 요청합니다.
          </li>
          <li>
            <b>분야가 주로 제품·서비스 추천 질문입니다.</b> GenRank.com의 분야는 브랜드·제품을 고르는 질문이 중심이라, '딥러닝 연구'처럼 일반적인 주제에는 맞는 분야가 없을 수 있습니다. 이때 레시피는
            AI 전체 성향을 근거로 씁니다.
          </li>
          <li>
            <b>한 주의 관측입니다.</b> 질문 하나에 AI마다 답변 1개씩이라, 같은 질문을 다시 물으면 다른 출처가 나올 수 있습니다. 주가 바뀌면 값도 바뀝니다.
          </li>
          <li>
            <b>기준값은 잠정입니다.</b> 답변 {RULES.sample.limited}개, 범위 경계 {P(RULES.tier.lowHigh)}·{P(RULES.tier.highLow)} 같은 기준은 데이터를 더 보며 바꿀 수 있습니다.
          </li>
        </ul>
      </section>
      <p className="fine">데이터 출처: GenRank.com · 비율·범위·판정은 AI DIET가 계산한 값이며 GenRank.com의 공식 발표가 아닙니다.</p>
    </article>
  );
}
