import { memo, useDeferredValue, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { provider } from '../data/provider';
import type { CategoryNode, DataMeta } from '../data/model';
import type { SampleLevel } from '../domain/stats';
import { LEVEL_INFO } from '../domain/labels';
import { buildCatalog, descendants, searchCatalog, type CatalogEntry } from '../domain/catalog';
import { LevelBadge } from '../components/Badges';
import { Empty } from '../components/States';

const LEVELS: SampleLevel[] = ['sufficient', 'limited', 'insufficient', 'none'];
/** 한 번에 그리는 카드 수. 분야가 수백 개여도 처음 화면은 가볍게, 나머지는 '더 보기'로 (가상 스크롤 대신: 찾기·화면 낭독기와 잘 맞는다) */
const PAGE = 48;
const GROUP_PAGE = 12;

const CategoryCard = memo(function CategoryCard({ e, path }: { e: CatalogEntry; path: string }) {
  const c = e.node;
  const m = c.metrics;
  return (
    <li className={`ccard lv-${e.level}`}>
      <a href={`#/c/${encodeURIComponent(c.key)}`}>
        <span className="ccard-path">{path}</span>
        <b className="ccard-name">{c.name}</b>
        <LevelBadge level={e.level} />
        <span className="ccard-sample">
          {c.sample
            ? `AI ${c.sample.models}곳 · 답변 ${c.sample.min === c.sample.max ? c.sample.min : `${c.sample.min}~${c.sample.max}`}개`
            : c.status === 'stale'
              ? `최근 관측 ${c.lastWeek} 주 (현재 AI 구성과 달라 표시 안 함)`
              : '이번 주 관측 데이터 없음'}
        </span>
        <span className="ccard-metrics" aria-label="볼 수 있는 지표">
          {m.presence && <span>등장률</span>}
          {m.composition && <span>구성비·편식 지수</span>}
          {m.domains && <span>출처 도메인</span>}
          {!m.presence && !m.composition && !m.domains && <span className="none">지표 없음</span>}
        </span>
      </a>
    </li>
  );
});

/** 카드 목록 안에서 위·아래 화살표로 다음 카드로 옮긴다 (Tab도 그대로 된다) */
function arrowNav(ev: KeyboardEvent<HTMLElement>) {
  if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
  const links = [...ev.currentTarget.querySelectorAll<HTMLAnchorElement>('.ccard a')];
  const i = links.indexOf(document.activeElement as HTMLAnchorElement);
  if (i < 0) return;
  ev.preventDefault();
  links[Math.max(0, Math.min(links.length - 1, i + (ev.key === 'ArrowDown' ? 1 : -1)))]?.focus();
}

function MidGroup({ mid, leaves, rootName }: { mid: CatalogEntry; leaves: CatalogEntry[]; rootName: string }) {
  const [shown, setShown] = useState(GROUP_PAGE);
  const rest = leaves.length - shown;
  return (
    <div className="mid-group">
      <h3>
        {mid.node.name} <small>{leaves.length + 1}개</small>
      </h3>
      <ul className="ccards" onKeyDown={arrowNav}>
        <CategoryCard e={mid} path={`${rootName} › 중분류 전체`} />
        {leaves.slice(0, shown).map((e) => (
          <CategoryCard key={e.node.key} e={e} path={e.pathText} />
        ))}
      </ul>
      {rest > 0 && (
        <button type="button" className="btn small ghost more-btn" onClick={() => setShown((s) => s + GROUP_PAGE * 4)}>
          {mid.node.name} {Math.min(rest, GROUP_PAGE * 4)}개 더 보기 <small>(남은 {rest}개)</small>
        </button>
      )}
    </div>
  );
}

export default function Explore({ categories, meta }: { categories: CategoryNode[]; meta: DataMeta | null }) {
  const cat = useMemo(() => buildCatalog(categories), [categories]);
  const [root, setRoot] = useState(cat.roots[0]?.node.key ?? '');
  const [q, setQ] = useState('');
  const [level, setLevel] = useState<SampleLevel | 'all'>('all');
  const [limit, setLimit] = useState(PAGE);
  const listRef = useRef<HTMLUListElement>(null);
  const dq = useDeferredValue(q);

  const searching = dq.trim().length > 0 || level !== 'all';
  const results = useMemo(() => (searching ? searchCatalog(cat, dq, level) : []), [cat, dq, level, searching]);
  const rootEntry = cat.byKey.get(root);
  const mids = useMemo(() => cat.children.get(root) ?? [], [cat, root]);

  const setQuery = (v: string) => {
    setQ(v);
    setLimit(PAGE);
  };
  const clear = () => {
    setQ('');
    setLevel('all');
    setLimit(PAGE);
  };
  const toFirstResult = (ev: KeyboardEvent<HTMLInputElement>) => {
    if (ev.key === 'ArrowDown') {
      const a = listRef.current?.querySelector<HTMLAnchorElement>('.ccard a');
      if (a) {
        ev.preventDefault();
        a.focus();
      }
    } else if (ev.key === 'Escape' && q) {
      ev.preventDefault();
      setQuery('');
    }
  };

  return (
    <div className="explore">
      <p className="kicker">DISCOVER · 분야 탐색</p>
      <h1>어느 분야의 AI 식단을 볼까요?</h1>
      <p className="lead">분야 이름으로 바로 찾거나, 대분류부터 차례로 둘러보세요. 표본이 부족한 분야는 숫자로 판단하지 않아요.</p>
      <p className="fine">
        {provider.isDemo ? `DEMO 분야 ${categories.length}개를 보여 주고 있어요. 실제 GenRank.com 분야 목록이 아니에요.` : meta?.counts
            ? `GenRank.com 분야 ${meta.counts.total}개 중 ${meta.period} 관측이 있는 분야 ${meta.counts.ok}개 (관측 없음 ${meta.counts.noObservation}개, 예전 AI 구성으로만 관측 ${meta.counts.stale}개)`
            : `분야 ${categories.length}개`}
      </p>

      <div className="filters">
        <div className="search">
          <label htmlFor="cat-q" className="field-label">
            분야 검색
          </label>
          <input
            id="cat-q"
            type="search"
            value={q}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={toFirstResult}
            placeholder="분야 이름으로 찾기 (예: 커피, ㅋㅍ)"
            autoComplete="off"
            aria-describedby="cat-q-hint"
          />
          <p id="cat-q-hint" className="hint">
            띄어쓰기·기호는 무시하고 부분만 맞아도 찾아요. 초성(ㅋㅍ)으로도 찾을 수 있어요. ↓ 키로 결과로 이동해요.
          </p>
        </div>
        <fieldset className="chips">
          <legend className="field-label">표본 수준</legend>
          <button type="button" className="chip" aria-pressed={level === 'all'} onClick={() => (setLevel('all'), setLimit(PAGE))}>
            전체 <small>{categories.length}</small>
          </button>
          {LEVELS.map((l) => (
            <button key={l} type="button" className="chip" aria-pressed={level === l} onClick={() => (setLevel(l), setLimit(PAGE))} title={LEVEL_INFO[l].desc}>
              <span aria-hidden="true">{LEVEL_INFO[l].mark}</span> {LEVEL_INFO[l].label} <small>{cat.levelCounts[l]}</small>
            </button>
          ))}
        </fieldset>
      </div>

      {searching ? (
        <section aria-labelledby="res-h">
          <div className="res-head">
            <h2 id="res-h" className="sec-title">
              검색 결과 {results.length}개
            </h2>
            <button type="button" className="btn small ghost" onClick={clear}>
              조건 지우기
            </button>
          </div>
          <p className="sr-only" role="status">
            검색 결과 {results.length}개
          </p>
          {results.length ? (
            <>
              <ul className="ccards" ref={listRef} onKeyDown={arrowNav}>
                {results.slice(0, limit).map((e) => (
                  <CategoryCard key={e.node.key} e={e} path={e.pathText || '대분류'} />
                ))}
              </ul>
              {results.length > limit && (
                <button type="button" className="btn ghost more-btn" onClick={() => setLimit((n) => n + PAGE)}>
                  결과 {Math.min(PAGE, results.length - limit)}개 더 보기 <small>({limit}/{results.length})</small>
                </button>
              )}
            </>
          ) : (
            <Empty title="조건에 맞는 분야가 없어요.">
              <p>검색어를 줄이거나, 띄어쓰기 없이 핵심 낱말만 넣거나, 표본 수준을 '전체'로 바꿔 보세요.</p>
            </Empty>
          )}
        </section>
      ) : (
        <div className="browse">
          <nav className="roots" aria-label="대분류">
            <ul>
              {cat.roots.map((r) => (
                <li key={r.node.key}>
                  <button type="button" aria-pressed={r.node.key === root} onClick={() => setRoot(r.node.key)}>
                    <b>{r.node.name}</b>
                    <small>
                      <span aria-hidden="true">{LEVEL_INFO[r.level].mark}</span> {LEVEL_INFO[r.level].label} · 하위 {descendants(cat, r.node.key).length}개
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <section className="browse-main" aria-labelledby="browse-h">
            <h2 id="browse-h" className="sec-title">
              {rootEntry?.node.name}
            </h2>
            {rootEntry && (
              <ul className="ccards" onKeyDown={arrowNav}>
                <CategoryCard e={rootEntry} path="대분류 전체" />
              </ul>
            )}
            {mids.map((m) => (
              <MidGroup key={m.node.key} mid={m} leaves={descendants(cat, m.node.key)} rootName={rootEntry?.node.name ?? ''} />
            ))}
            {!mids.length && <p className="fine">이 대분류에는 하위 분야가 없어요.</p>}
          </section>
        </div>
      )}
    </div>
  );
}
