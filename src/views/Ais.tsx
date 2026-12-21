// AI 식습관: AI 6곳이 전체 분야에서 어떤 출처 유형을 인용했는지 (리프 분야 합산).
// 이 데이터에서 가장 튼튼한 관측이다. 다만 측정 환경의 기록일 뿐, AI의 품질이나 앞으로의 답을 말하지 않는다.
import type { AiProfile, DataMeta } from '../data/model';
import { SOURCE_TYPE_INFO, SOURCE_TYPES } from '../domain/sourceTypes';
import { collectionText, PROFILE_RULES, summarize, type TypeStat } from '../domain/profile';
import { pct } from '../components/format';
import { ErrorState, Loading, Empty } from '../components/States';
import { useProfiles } from '../hooks/useProfiles';

const label = (s: TypeStat) => SOURCE_TYPE_INFO[s.type].label;
const swatch = (s: TypeStat) => <i className="sw" style={{ background: SOURCE_TYPE_INFO[s.type].color }} aria-hidden="true" />;
export const aiAnchor = (id: string) => `ai-${id.replace(/[^a-z0-9]+/gi, '-')}`;

function AiCard({ p }: { p: AiProfile }) {
  const s = summarize(p);
  return (
    <article className="ai-card" id={aiAnchor(p.id)} aria-labelledby={`${aiAnchor(p.id)}-h`}>
      <header>
        <h2 id={`${aiAnchor(p.id)}-h`}>{p.name}</h2>
        <p className="ai-how">
          {p.provider} · {collectionText(p.collection)} · 답변 {p.answers.toLocaleString()}개
        </p>
      </header>
      <dl className="ai-facts">
        <div>
          <dt>자주 인용한 출처</dt>
          <dd>
            {s.main.length ? (
              <ul>
                {s.main.map((x) => (
                  <li key={x.type}>
                    {swatch(x)}
                    {label(x)} <b>{pct(x.p)}</b>
                  </li>
                ))}
              </ul>
            ) : (
              <span className="muted">
                20%를 넘는 유형이 없어요. 많은 순:{' '}
                {s.top.map((x, i) => (
                  <span key={x.type}>
                    {i > 0 && ', '}
                    {label(x)} <b>{pct(x.p)}</b>
                  </span>
                ))}
              </span>
            )}
          </dd>
        </div>
        {s.more.length > 0 && (
          <div>
            <dt>다른 AI보다 꾸준히 많이</dt>
            <dd>
              <ul>
                {s.more.map((x) => (
                  <li key={x.type}>
                    {swatch(x)}
                    {label(x)}{' '}
                    <small>
                      분야 {x.of}개 중 {x.higher}개에서
                    </small>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        )}
        {s.rare.length > 0 && (
          <div>
            <dt>거의 인용하지 않은 출처</dt>
            <dd>
              <ul>
                {s.rare.map((x) => (
                  <li key={x.type}>
                    {swatch(x)}
                    {label(x)} <b>{pct(x.p)}</b>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        )}
        <div className="ai-small">
          <dt>분류 안 된 출처(기타)</dt>
          <dd>{pct(s.other.p)}</dd>
          <dt>출처 없는 답변</dt>
          <dd>{pct(s.noCite)}</dd>
        </div>
      </dl>
      <a className="btn use-btn" href={`#/recipe?ai=${encodeURIComponent(p.id)}`} aria-label={`${p.name}를 쓸 때 보완 레시피 만들기`}>
        이 AI용 보완 레시피 만들기
      </a>
    </article>
  );
}

export default function Ais({ meta }: { meta: DataMeta | null }) {
  const st = useProfiles();
  if (st.kind === 'loading') return <Loading what="AI 식습관을" />;
  if (st.kind === 'error') return <ErrorState title="AI 식습관을 불러오지 못했습니다" />;
  if (st.kind === 'none') return <Empty title="AI 식습관은 실제 관측 데이터가 있을 때만 보여 줘요." />;
  const { profiles } = st.data;
  const scope = profiles[0]?.scope.categories ?? 0;
  return (
    <div className="ais">
      <p className="kicker">DISCOVER · AI 식습관</p>
      <h1>AI 6곳은 어떤 출처를 먹을까?</h1>
      <p className="lead">
        같은 질문을 받아도 AI마다 인용하는 출처의 종류가 뚜렷하게 달라요. 분야 {scope}개의 답변을 모두 합쳐, 각 AI가 어떤 유형의 출처를 얼마나 자주 인용했는지 보여 드려요.
      </p>
      <dl className="basis">
        <div>
          <dt>관측 기간</dt>
          <dd>{meta?.period ?? st.data.weekStart}</dd>
        </div>
        <div>
          <dt>범위</dt>
          <dd>가장 작은 분야 {scope}개 합산</dd>
        </div>
        <div>
          <dt>지표</dt>
          <dd>등장률 (그 유형을 1번 이상 인용한 답변 ÷ 답변)</dd>
        </div>
        <div>
          <dt>출처</dt>
          <dd>GenRank.com 데이터를 AI DIET가 가공</dd>
        </div>
      </dl>
      <aside className="notice" aria-label="읽기 전에">
        <p>
          <b>읽기 전에:</b> GenRank.com이 정한 측정 환경(모델 API에 웹 검색을 켜거나, 검색 결과의 AI 요약을 수집)의 기록이에요. 여러분이 쓰는 앱은 모델이나 설정이 다를 수 있어요.
          많이 인용한 출처가 더 정확하다는 뜻이 아니고, 앞으로의 답을 보장하지도 않아요.
        </p>
      </aside>

      <div className="ai-grid">
        {profiles.map((p) => (
          <AiCard key={p.id} p={p} />
        ))}
      </div>

      <section className="ai-compare" aria-labelledby="cmp-h">
        <h2 id="cmp-h" className="sec-title">
          한눈에 비교
        </h2>
        <div className="table-scroll" role="region" aria-label="AI별 출처 유형 등장률 비교 표 (가로로 밀어 보기)" tabIndex={0}>
          <table className="ptable">
            <caption className="sr-only">출처 유형별 등장률을 AI끼리 비교. ▲는 분야를 바꿔도 다른 AI보다 꾸준히 많았던 칸, ▽는 꾸준히 적었던 칸</caption>
            <thead>
              <tr>
                <th scope="col">출처 유형</th>
                {profiles.map((p) => (
                  <th scope="col" key={p.id}>
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SOURCE_TYPES.map((t) => (
                <tr key={t}>
                  <th scope="row">
                    <span className="ptype static">
                      <i style={{ background: SOURCE_TYPE_INFO[t].color }} aria-hidden="true" />
                      {SOURCE_TYPE_INFO[t].label}
                    </span>
                  </th>
                  {profiles.map((p) => {
                    const x = p.types[t];
                    const v = x.vsOthers;
                    const mark = t === 'other' || !v.of ? '' : v.higher / v.of >= PROFILE_RULES.consistent ? '▲' : v.lower / v.of >= PROFILE_RULES.consistent ? '▽' : '';
                    return (
                      <td key={p.id}>
                        <span className="pv">
                          {pct(x.p)}
                          {mark && (
                            <span className="cmp-mark" title={mark === '▲' ? '분야를 바꿔도 다른 AI보다 꾸준히 많음' : '분야를 바꿔도 다른 AI보다 꾸준히 적음'}>
                              {' '}
                              {mark}
                              <span className="sr-only">{mark === '▲' ? ' 꾸준히 많음' : ' 꾸준히 적음'}</span>
                            </span>
                          )}
                        </span>
                        <span className="pbar" aria-hidden="true">
                          <i style={{ width: `${x.p * 100}%`, background: SOURCE_TYPE_INFO[t].color }} />
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="fine">
          칸의 숫자는 그 AI의 답변 중 해당 유형이 1번 이상 나온 비율이에요(세로 합 ≠ 100%). ▲·▽는 분야마다 이 AI와 다른 AI 평균을 비교해 {Math.round(PROFILE_RULES.consistent * 100)}% 이상의 분야에서
          같은 방향이었다는 뜻이에요. 답변은 분야별로 묶여 있어 전체 비율만으로는 차이를 단정하기 어려워서, 분야를 바꿔도 같은지를 함께 봐요. 기준은 잠정이에요.
        </p>
      </section>
    </div>
  );
}
