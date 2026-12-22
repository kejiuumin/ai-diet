import { setPageMeta } from '../pageMeta';
import { groupIssues, type Issue } from '../data/validate';
import { useCallback, useEffect, useState } from 'react';
import { provider } from '../data/provider';
import type { CategoryNode, Rankings } from '../data/model';
import { SOURCE_TYPE_INFO, SOURCE_TYPES, type SourceType } from '../domain/sourceTypes';
import { categoryLevel, rate, tierOf } from '../domain/stats';
import { readDiet } from '../domain/insights';
import { pct } from '../components/format';
import { nearestGraded } from '../domain/catalog';
import { genrankCategoryUrl } from '../genrank';
import { PresenceTable } from '../components/PresenceTable';
import { RateDots } from '../components/RateDots';
import { LabelDeck } from '../components/LabelDeck';
import { CompositionBars } from '../components/CompositionBars';
import { ShareCard } from '../components/ShareCard';
import { Dialog } from '../components/Dialog';
import { LevelBadge, DemoTag } from '../components/Badges';
import { ErrorState, Loading, Empty } from '../components/States';
import { drawShareCard, savePng } from '../components/shareCanvas';
import { rememberCategory, useDiet } from '../hooks/useDiet';

export default function CategoryView({ categoryKey, categories }: { categoryKey: string; categories: CategoryNode[] }) {
  const st = useDiet(categoryKey);
  const [type, setType] = useState<SourceType>('portal');
  const [share, setShare] = useState(false);
  const [saving, setSaving] = useState<'idle' | 'busy' | 'done' | 'fail'>('idle');
  const closeShare = useCallback(() => setShare(false), []);
  const node = categories.find((c) => c.key === categoryKey);
  useEffect(() => {
    if (st.kind === 'ok') rememberCategory(categoryKey);
  }, [st.kind, categoryKey]);
  const pageName = node?.name ?? (st.kind === 'ok' ? st.result.diet.category.name : '');
  useEffect(() => {
    if (pageName) setPageMeta(`${pageName}의 AI 정보 식단`, `${pageName} 분야에서 AI 답변이 인용한 출처 유형의 등장률을 AI별로 비교해 보세요. 데이터 출처: GenRank.com`);
  }, [pageName]);

  if (st.kind === 'loading' || st.kind === 'idle') return <Loading what="분야 식단을" />;
  if (st.kind === 'error') return <ErrorState title="자료를 불러오지 못했습니다">{<p>네트워크 문제일 수 있어요. 잠시 뒤 다시 열어 주세요.</p>}</ErrorState>;
  if (st.kind === 'none')
    return node ? (
      <div className="catview">
        <Crumbs node={node} categories={categories} />
        <h1>{node.name}</h1>
        <LevelBadge level="none" />
        <Empty title={node.status === 'stale' ? '이 분야는 최근 관측이 없어요.' : '이 분야는 아직 관측 데이터가 없어요.'}>
          {node.status === 'stale' ? (
            <p>
              마지막 관측은 {node.lastWeek} 주예요. 그 뒤 GenRank.com의 측정 AI 구성이 바뀌어(2026-12-06), 지금 AI들과 섞어 비교하지 않도록 표시하지 않아요.
              선택한 조건만으로 정보 레시피를 만들 수 있어요.
            </p>
          ) : node.status === 'no-observation' ? (
            <p>GenRank.com에서 이 분야의 AI 답변 인용이 아직 관측되지 않았어요. 선택한 조건만으로 정보 레시피를 만들 수 있어요.</p>
          ) : (
            <p>데이터를 수집하면 이곳에 AI별 정보 식단이 나와요. 지금은 선택한 조건만으로 정보 레시피를 만들 수 있어요.</p>
          )}
          <div className="state-actions">
            <a className="btn" href={`#/recipe?c=${encodeURIComponent(node.key)}`}>
              조건만으로 레시피 만들기
            </a>
            <GenRankLink categoryKey={node.key} name={node.name} />
            <a className="btn ghost" href="#/explore">
              다른 분야 고르기
            </a>
          </div>
        </Empty>
        <Kids node={node} categories={categories} />
      </div>
    ) : (
      <Empty title="없는 분야입니다.">
        <a className="btn" href="#/explore">
          분야 다시 고르기
        </a>
      </Empty>
    );
  if (st.kind === 'fatal')
    return (
      <ErrorState title="이 분야의 자료를 보여 줄 수 없습니다">
        <p>자료 검사에서 문제가 발견되어, 잘못된 숫자를 보여 주지 않도록 화면을 멈췄습니다.</p>
        <ul>
          {st.result.issues.map((i, n) => (
            <li key={n}>{i.message}</li>
          ))}
        </ul>
      </ErrorState>
    );

  const c = st.result;
  const { diet, ais, issues, comparable } = c;
  const cat = node ?? diet.category;
  const okAis = ais.filter((a) => a.status === 'ok');
  const counts = okAis.map((a) => a.obs.answers);
  const level = categoryLevel(okAis.length ? { min: Math.min(...counts), max: Math.max(...counts), models: okAis.length } : null);
  const readings = readDiet(c);
  const warns = groupIssues(issues);
  const dotRows = okAis.map((a) => {
    const v = a.presence[type];
    const r = v === null ? null : rate(v, a.obs.answers);
    return { id: a.obs.model.id, name: a.obs.model.name, rate: r, tier: tierOf(r) };
  });
  const topDomains = c.domains.slice(0, 5);
  // 답변이 적은 분야: 모든 AI가 등급 기준을 넘는 가장 가까운 상위 분야를 함께 안내한다
  const graded = level === 'insufficient' ? nearestGraded(cat, categories) : null;

  const save = async () => {
    setSaving('busy');
    try {
      await savePng(await drawShareCard(c, provider.isDemo), `ai-diet-${cat.name}`);
      setSaving('done');
    } catch {
      setSaving('fail');
    }
  };

  return (
    <div className="catview">
      <Crumbs node={cat} categories={categories} />
      <div className="cat-head">
        <div>
          <p className="kicker">DISCOVER · 분야별 AI 식단</p>
          <h1>{cat.name}의 AI 정보 식단</h1>
        </div>
        <div className="cat-actions">
          <button className="btn" onClick={() => setShare(true)}>
            공유 카드
          </button>
          <a className="btn primary" href={`#/recipe?c=${encodeURIComponent(cat.key)}`}>
            이 분야로 레시피 만들기
          </a>
        </div>
      </div>
      <dl className="basis">
        <div>
          <dt>표본 수준</dt>
          <dd>
            <LevelBadge level={level} title />
          </dd>
        </div>
        <div>
          <dt>관측 기간</dt>
          <dd>{diet.period}</dd>
        </div>
        <div>
          <dt>측정 질문</dt>
          <dd>{cat.questions != null ? `${cat.questions}개` : '–'}</dd>
        </div>
        <div>
          <dt>AI별 답변</dt>
          <dd>{counts.length ? `${Math.min(...counts)}~${Math.max(...counts)}개 (AI ${okAis.length}곳)` : '–'}</dd>
        </div>
        <div>
          <dt>지표</dt>
          <dd>등장률{c.hasComposition ? ' · 구성비 · 편식 지수' : ''}</dd>
        </div>
        {cat.otherShare != null && (
          <div>
            <dt>분류 안 된 출처</dt>
            <dd title="GenRank 9분류 중 '기타'로 분류된 사이트가 1번 이상 나온 답변의 비율 (AI 6곳 합산)">기타 {pct(cat.otherShare)}</dd>
          </div>
        )}
        <div>
          <dt>분류</dt>
          <dd>GenRank.com 공식 9분류{diet.corrections ? ` · 보정 ${diet.corrections}건` : ''}</dd>
        </div>
      </dl>

      {level === 'insufficient' && (
        <aside className="notice" aria-label="표본 안내">
          <p>
            <b>이 분야는 AI 한 곳당 답변이 {Math.max(...counts)}개 이하예요.</b> 그래서 비율 대신 "나온 답변 수/전체 답변 수"로 보여 주고, 등급이나 범위는 매기지 않아요.
            AI끼리의 차이도 우연일 수 있어요.
          </p>
          {graded && (
            <p>
              더 넓게 보려면 상위 분야{' '}
              <a href={`#/c/${encodeURIComponent(graded.key)}`}>
                {graded.name} (AI당 답변 {graded.sample!.min}개 이상)
              </a>
              를 보세요.
            </p>
          )}
        </aside>
      )}

      {readings.length > 0 && (
        <section className="readings-box" aria-labelledby="read-h">
          <h2 id="read-h">
            이 분야를 읽는 법 {provider.isDemo && <DemoTag />}
          </h2>
          <ul className="readings">
            {readings.map((r, i) => (
              <li key={i} className={`rd-${r.kind}`}>
                {r.text}
              </li>
            ))}
          </ul>
          <p className="fine">지난 관측의 기록이에요. AI의 품질이나 정확성을 뜻하지 않고, 앞으로의 답변을 보장하지 않아요.</p>
        </section>
      )}

      {warns.excluded.length > 0 && (
        <div className="notice bad" role="note" aria-label="표시에서 뺀 자료">
          <b>표시에서 뺀 자료</b>
          <p>숫자가 맞지 않는 자료는 그리지 않았어요.</p>
          <IssueList groups={warns.excluded} />
        </div>
      )}
      {warns.caution.length > 0 && (
        <div className="notice" role="note" aria-label="주의할 점">
          <b>자료를 읽을 때 주의할 점</b>
          <IssueList groups={warns.caution} />
        </div>
      )}

      <GenRankRanking categoryKey={cat.key} name={cat.name} />

      <section className="panel" aria-labelledby="pres-h">
        <div className="panel-head">
          <h2 id="pres-h">출처 유형별 등장률</h2>
          <a className="more" href="#/method">
            등장률이란?
          </a>
        </div>
        <PresenceTable ais={ais} selected={type} onSelect={setType} />
      </section>

      <section className="panel" aria-labelledby="dots-h">
        <div className="panel-head">
          <h2 id="dots-h">
            <i className="swatch" style={{ background: SOURCE_TYPE_INFO[type].color }} aria-hidden="true" />
            {SOURCE_TYPE_INFO[type].label} 등장률: AI별 비교
          </h2>
          <label className="inline-select">
            <span>유형</span>
            <select value={type} onChange={(e) => setType(e.target.value as SourceType)}>
              {SOURCE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {SOURCE_TYPE_INFO[t].label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {comparable ? (
          <>
            <RateDots rows={dotRows} color={SOURCE_TYPE_INFO[type].color} caption={`${cat.name} 분야에서 ${SOURCE_TYPE_INFO[type].label} 출처의 AI별 등장률과 90% 범위`} />
            <p className="fine">점은 관측값, 선은 90% 범위예요. 범위가 겹치는 AI끼리는 차이가 있다고 말하지 않아요. AI 순서는 고정이며 순위가 아니에요.</p>
          </>
        ) : (
          <p className="notice">
            {okAis.length < 2 ? '보여 줄 수 있는 AI가 한 곳뿐이라 나란히 비교하지 않아요.' : 'AI마다 분석 기간이 달라 나란히 비교하지 않아요.'} 위 표와 아래 성분표를 AI별로 따로 읽어 주세요.
          </p>
        )}
      </section>

      <section aria-labelledby="labels-h">
        <h2 id="labels-h" className="sec-title">
          AI별 정보 영양 성분표
        </h2>
        <LabelDeck ais={ais} />
      </section>

      <section className="panel" aria-labelledby="comp-h">
        <h2 id="comp-h">구성비와 편식 지수</h2>
        {c.hasComposition ? (
          <>
            <p className="fine">구성비: 이 분야에서 관측된 전체 인용 중 각 유형이 차지한 비율(합 100%). 질문 단위 데이터가 있는 분야에만 제공해요.</p>
            <CompositionBars ais={ais} />
          </>
        ) : (
          <p className="fine">이 분야는 질문 단위 데이터가 없어 구성비와 편식 지수를 제공하지 않아요. 등장률만으로는 구성비를 계산할 수 없어요.</p>
        )}
      </section>

      <section className="panel" aria-labelledby="dom-h">
        <div className="panel-head">
          <h2 id="dom-h">많이 인용된 사이트</h2>
          <a className="btn small" href={`#/c/${encodeURIComponent(cat.key)}/sources`}>
            출처 탐험에서 모두 보기
          </a>
        </div>
        {topDomains.length ? (
          <ol className="dom-mini">
            {topDomains.map((d) => (
              <li key={d.domain}>
                <b>{d.domain}</b>
                <span>
                  {SOURCE_TYPE_INFO[d.type].label} · 답변 {d.answers}개 · AI {Object.values(d.byModel).filter((v) => v > 0).length}곳
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="fine">이 분야의 도메인 목록이 없어요.</p>
        )}
      </section>

      <Kids node={cat} categories={categories} />

      {share && (
        <Dialog label="공유 카드" onClose={closeShare}>
          <ShareCard checked={c} demo={provider.isDemo} />
          <div className="modal-actions">
            <button className="btn primary" onClick={save} disabled={saving === 'busy'} data-autofocus>
              {saving === 'busy' ? '만드는 중…' : 'PNG로 저장'}
            </button>
            <button className="btn" onClick={closeShare}>
              닫기
            </button>
            <span className="fine" role="status">
              {saving === 'done' ? '이미지를 저장했어요' : saving === 'fail' ? '이미지를 만들지 못했어요' : ''}
            </span>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function Crumbs({ node, categories }: { node: CategoryNode; categories: CategoryNode[] }) {
  const parents: CategoryNode[] = [];
  for (let p = categories.find((x) => x.key === node.parent); p; p = categories.find((x) => x.key === p!.parent)) parents.unshift(p);
  return (
    <nav className="crumbs" aria-label="분야 경로">
      <a href="#/explore">분야 탐색</a>
      {parents.map((p) => (
        <span key={p.key}>
          {' › '}
          <a href={`#/c/${encodeURIComponent(p.key)}`}>{p.name}</a>
        </span>
      ))}
    </nav>
  );
}

function Kids({ node, categories }: { node: CategoryNode; categories: CategoryNode[] }) {
  const kids = categories.filter((x) => x.parent === node.key);
  if (!kids.length) return null;
  return (
    <section aria-labelledby="kids-h">
      <h2 id="kids-h" className="sec-title">
        하위 분야
      </h2>
      <ul className="kids">
        {kids.map((k) => (
          <li key={k.key}>
            <a href={`#/c/${encodeURIComponent(k.key)}`}>
              <b>{k.name}</b>
              <LevelBadge level={categoryLevel(k.sample)} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function IssueList({ groups }: { groups: { kind: string; label: string; list: Issue[] }[] }) {
  return (
    <dl className="issue-list">
      {groups.map((g) => (
        <div key={g.kind}>
          <dt>{g.label}</dt>
          {g.list.map((i, n) => (
            <dd key={n}>{i.message}</dd>
          ))}
        </div>
      ))}
    </dl>
  );
}


/** 같은 분야의 GenRank.com 순위 페이지 (DEMO 분야는 실제 페이지가 없어 숨김) */
function GenRankLink({ categoryKey, name }: { categoryKey: string; name: string }) {
  const url = genrankCategoryUrl(categoryKey);
  if (!url) return null;
  return (
    <p className="genrank-link">
      <a href={url} target="_blank" rel="noopener">
        GenRank.com에서 '{name}' AI 추천 브랜드 순위 보기<span className="sr-only"> (새 창)</span>
      </a>
    </p>
  );
}

/** 순위 날짜 표기: 2026-12-20 → 2026년 12월 20일 주 */
const weekText = (w: string) => {
  const [y, m, d] = w.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일 주`;
};

function rankMove(r: { rank: number; prev: number | null }) {
  if (r.prev == null) return { mark: '새로', text: '지난주 순위 없음' };
  if (r.prev === r.rank) return { mark: '유지', text: `지난주와 같은 ${r.prev}위` };
  return r.prev > r.rank ? { mark: `▲${r.prev - r.rank}`, text: `지난주 ${r.prev}위에서 올라옴` } : { mark: `▼${r.rank - r.prev}`, text: `지난주 ${r.prev}위에서 내려옴` };
}

/**
 * GenRank.com이 발표한 이 분야의 AI 추천 브랜드 순위 상위 3개 (값을 바꾸지 않고 그대로 옮김).
 * 순위가 없거나 불러오지 못하면 GenRank.com 링크만 보여 준다.
 */
function GenRankRanking({ categoryKey, name }: { categoryKey: string; name: string }) {
  const [rk, setRk] = useState<Rankings | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    provider.loadRankings().then(
      (r) => alive && setRk(r),
      () => alive && setRk(null),
    );
    return () => {
      alive = false;
    };
  }, []);
  const url = genrankCategoryUrl(categoryKey);
  if (!url) return null;
  const entry = rk?.categories[categoryKey];
  if (!rk || !entry || !entry.top.length) return <GenRankLink categoryKey={categoryKey} name={name} />;
  return (
    <section className="panel brand-rank" aria-labelledby="rank-h">
      <div className="panel-head">
        <h2 id="rank-h">GenRank.com AI 추천 브랜드 순위</h2>
        <p className="fine">
          {weekText(rk.week)} · 상위 {entry.top.length}개 / 전체 {entry.total.toLocaleString('ko-KR')}개
        </p>
      </div>
      <ol className="brand-list">
        {entry.top.map((r) => {
          const mv = rankMove(r);
          return (
            <li key={r.rank}>
              <span className="brand-no" aria-hidden="true">
                {r.rank}
              </span>
              <span className="sr-only">{r.rank}위 </span>
              <b className="brand-name">{r.name}</b>
              <span className="brand-move" title={mv.text}>
                <span aria-hidden="true">{mv.mark}</span>
                <span className="sr-only">{mv.text}</span>
              </span>
            </li>
          );
        })}
      </ol>
      <p className="fine">
        이 분야 질문에 AI들이 추천한 브랜드를 GenRank.com이 집계한 순위예요. AI DIET는 순위를 바꾸지 않고 그대로 옮겼어요. 아래 출처 식단은 같은 분야 질문의 답변이 인용한
        출처예요. 브랜드마다 어떤 출처가 쓰였는지까지 나누지는 않았고, 순위는 브랜드의 품질 평가가 아니에요.
      </p>
      <p className="genrank-link">
        <a href={url} target="_blank" rel="noopener">
          GenRank.com에서 '{name}' 전체 순위 보기<span className="sr-only"> (새 창)</span>
        </a>
      </p>
    </section>
  );
}
