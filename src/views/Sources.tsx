import { useMemo, useState } from 'react';
import { GENRANK_SOURCES } from '../genrank';
import { provider } from '../data/provider';
import type { CategoryNode } from '../data/model';
import { SOURCE_TYPE_INFO, SOURCE_TYPES, type SourceType } from '../domain/sourceTypes';
import { CategoryPicker } from '../components/CategoryPicker';
import { DemoTag } from '../components/Badges';
import { ErrorState, Loading, Empty } from '../components/States';
import { useDiet } from '../hooks/useDiet';

type Sort = 'answers' | 'models' | 'name';

export default function Sources({ categories, initialKey }: { categories: CategoryNode[]; initialKey: string }) {
  const [key, setKey] = useState(initialKey);
  const st = useDiet(key);
  const [q, setQ] = useState('');
  const [type, setType] = useState<SourceType | 'all'>('all');
  const [ai, setAi] = useState('all');
  const [scope, setScope] = useState<'all' | 'shared' | 'single'>('all');
  const [sort, setSort] = useState<Sort>('answers');
  const node = categories.find((c) => c.key === key);

  const choose = (k: string) => {
    setKey(k);
    history.replaceState(null, '', k ? `#/sources?c=${encodeURIComponent(k)}` : '#/sources');
  };

  const data = st.kind === 'ok' ? st.result : null;
  const models = data ? data.ais.filter((a) => a.status === 'ok').map((a) => a.obs.model) : [];
  const nameOf = new Map(models.map((m) => [m.id, m.name]));
  const rows = useMemo(() => {
    if (!data) return [];
    const query = q.trim().toLowerCase();
    return data.domains
      .filter((d) => (type === 'all' || d.type === type) && (!query || d.domain.toLowerCase().includes(query)))
      .filter((d) => ai === 'all' || (d.byModel[ai] ?? 0) > 0)
      .filter((d) => {
        const n = Object.values(d.byModel).filter((v) => v > 0).length;
        return scope === 'all' || (scope === 'shared' ? n >= 2 : n === 1);
      })
      .sort((a, b) =>
        sort === 'name'
          ? a.domain.localeCompare(b.domain)
          : sort === 'models'
            ? Object.values(b.byModel).filter((v) => v > 0).length - Object.values(a.byModel).filter((v) => v > 0).length || b.answers - a.answers
            : b.answers - a.answers,
      );
  }, [data, q, type, ai, scope, sort]);

  // 선택한 유형이 등장은 했는데 목록에 도메인이 없으면 알린다
  const outside =
    data && type !== 'all' && !data.domains.some((d) => d.type === type) && data.ais.some((a) => a.status === 'ok' && (a.presence[type] ?? 0) > 0);
  const shared = data ? data.domains.filter((d) => Object.values(d.byModel).filter((v) => v > 0).length >= 2).length : 0;

  return (
    <div className="sources">
      <p className="kicker">DISCOVER · 출처 탐험</p>
      <h1>AI들이 실제로 인용한 사이트</h1>
      <p className="lead">분야를 고르면 그 분야 답변에서 관측된 도메인을 보여 줘요. 관측되지 않은 사이트는 넣지 않아요.</p>
      <p className="genrank-link">
        <a href={GENRANK_SOURCES} target="_blank" rel="noopener">
          전체 분야의 인용 사이트 주간 순위는 GenRank.com 'AI가 인용한 출처'에서<span className="sr-only"> (새 창)</span>
        </a>
      </p>

      <div className="sources-pick">
        <CategoryPicker categories={categories} value={key} onChange={choose} />
      </div>

      {!key ? (
        <Empty title="분야를 먼저 골라 주세요." />
      ) : st.kind === 'loading' || st.kind === 'idle' ? (
        <Loading what="도메인 목록을" />
      ) : st.kind === 'error' ? (
        <ErrorState title="도메인 목록을 불러오지 못했습니다" />
      ) : st.kind === 'none' ? (
        <Empty title={`${node?.name ?? '이 분야'}는 아직 관측 데이터가 없어요.`} />
      ) : st.kind === 'fatal' ? (
        <ErrorState title="이 분야의 자료를 보여 줄 수 없습니다">
          <ul>
            {st.result.issues.map((i, n) => (
              <li key={n}>{i.message}</li>
            ))}
          </ul>
        </ErrorState>
      ) : (
        data && (
          <>
            <div className="notice" role="note">
              <b>목록은 일부예요.</b> {data.diet.domainLimit ? `분야·주마다 많이 인용된 도메인 상위 ${data.diet.domainLimit}개까지만 보여 줘요(GenRank.com 집계 목록의 앞부분). ` : ''}
              등장률이 낮은 유형일수록 목록에서 빠졌을 가능성이 커요. 기준: {data.diet.period}.
              {data.issues.some((i) => i.code === 'domains-missing' || i.code === 'domain-invalid') && ' 이 분야는 도메인 자료 일부가 빠져 있어요.'}
            </div>
            {provider.isDemo && (
              <p className="fine">
                <DemoTag /> DEMO 도메인은 '.example'로 끝나는 가짜 주소예요. 실제 사이트로 이동하지 않아요.
              </p>
            )}

            <p className="src-summary">
              <b>{data.diet.category.name}</b> · 도메인 {data.domains.length}개 · AI 2곳 이상 공통 {shared}개 · 한 AI만 {data.domains.length - shared}개
            </p>

            <div className="src-filters">
              <div>
                <label className="field-label" htmlFor="dq">
                  도메인 검색
                </label>
                <input id="dq" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="예: blog" autoComplete="off" />
              </div>
              <div>
                <label className="field-label" htmlFor="dt">
                  출처 유형
                </label>
                <select id="dt" value={type} onChange={(e) => setType(e.target.value as SourceType | 'all')}>
                  <option value="all">전체 유형</option>
                  {SOURCE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {SOURCE_TYPE_INFO[t].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="da">
                  인용한 AI
                </label>
                <select id="da" value={ai} onChange={(e) => setAi(e.target.value)}>
                  <option value="all">모든 AI</option>
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="ds">
                  공통·고유
                </label>
                <select id="ds" value={scope} onChange={(e) => setScope(e.target.value as typeof scope)}>
                  <option value="all">전체</option>
                  <option value="shared">AI 2곳 이상이 인용</option>
                  <option value="single">AI 한 곳만 인용</option>
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="do">
                  정렬
                </label>
                <select id="do" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                  <option value="answers">인용한 답변 많은 순</option>
                  <option value="models">인용한 AI 많은 순</option>
                  <option value="name">이름순</option>
                </select>
              </div>
            </div>

            {outside && (
              <p className="notice">
                {SOURCE_TYPE_INFO[type as SourceType].label} 출처는 답변에 등장했지만 도메인 목록(상위 {data.diet.domainLimit ?? '–'}개)에는 들지 않았어요. 어떤 사이트였는지는 이 자료로 알 수 없어요.
              </p>
            )}

            <p className="fine" aria-live="polite">
              {rows.length}개 표시
            </p>
            {rows.length ? (
              <div className="table-scroll" role="region" aria-label="관측 도메인 표 (가로로 밀어 보기)" tabIndex={0}>
                <table className="dtable">
                  <caption className="sr-only">{data.diet.category.name} 분야에서 관측된 도메인</caption>
                  <thead>
                    <tr>
                      <th scope="col">도메인</th>
                      <th scope="col">출처 유형</th>
                      <th scope="col">인용한 답변</th>
                      <th scope="col">인용한 AI</th>
                      <th scope="col">사이트</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((d) => {
                      const by = Object.entries(d.byModel).filter(([, v]) => v > 0);
                      return (
                        <tr key={d.domain}>
                          <th scope="row">
                            {d.domain}
                            <small>{by.length >= 2 ? `공통 · AI ${by.length}곳` : '한 AI만'}</small>
                          </th>
                          <td>
                            <span className="tcell-type">
                              <i style={{ background: SOURCE_TYPE_INFO[d.type].color }} aria-hidden="true" />
                              {SOURCE_TYPE_INFO[d.type].label}
                            </span>
                            {d.originalType && <small>보정 (원래 {SOURCE_TYPE_INFO[d.originalType].label})</small>}
                          </td>
                          <td className="num">{d.answers}개</td>
                          <td>
                            <ul className="ai-chips">
                              {by.map(([id, v]) => (
                                <li key={id}>
                                  {nameOf.get(id) ?? id} <small>{v}</small>
                                </li>
                              ))}
                            </ul>
                          </td>
                          <td>
                            {provider.isDemo ? (
                              <span className="fine">DEMO 주소</span>
                            ) : (
                              <a href={`https://${d.domain}`} target="_blank" rel="noopener noreferrer">
                                열기<span className="sr-only"> ({d.domain}, 새 창)</span>
                              </a>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty title="조건에 맞는 도메인이 없어요.">
                <button className="btn small" onClick={() => (setQ(''), setType('all'), setAi('all'), setScope('all'))}>
                  조건 지우기
                </button>
              </Empty>
            )}
          </>
        )
      )}
    </div>
  );
}
