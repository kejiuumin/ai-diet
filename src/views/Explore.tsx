import { useMemo, useState } from 'react';
import { provider } from '../data/provider';
import type { CategoryNode, DataMeta } from '../data/model';
import { categoryLevel, type SampleLevel } from '../domain/stats';
import { LEVEL_INFO } from '../domain/labels';
import { LevelBadge } from '../components/Badges';
import { Empty } from '../components/States';

const LEVELS: SampleLevel[] = ['sufficient', 'limited', 'insufficient', 'none'];

function CategoryCard({ c, path }: { c: CategoryNode; path: string }) {
  const level = categoryLevel(c.sample);
  const m = c.metrics;
  return (
    <li className={`ccard lv-${level}`}>
      <a href={`#/c/${encodeURIComponent(c.key)}`}>
        <span className="ccard-path">{path}</span>
        <b className="ccard-name">{c.name}</b>
        <LevelBadge level={level} />
        <span className="ccard-sample">{c.sample ? `AI ${c.sample.models}곳 · 답변 ${c.sample.min === c.sample.max ? c.sample.min : `${c.sample.min}~${c.sample.max}`}개` : '관측 데이터 없음'}</span>
        <span className="ccard-metrics" aria-label="볼 수 있는 지표">
          {m.presence && <span>등장률</span>}
          {m.composition && <span>구성비·편식 지수</span>}
          {m.domains && <span>출처 도메인</span>}
          {!m.presence && !m.composition && !m.domains && <span className="none">지표 없음</span>}
        </span>
      </a>
    </li>
  );
}

export default function Explore({ categories, meta }: { categories: CategoryNode[]; meta: DataMeta | null }) {
  const roots = categories.filter((c) => c.level === 1);
  const [root, setRoot] = useState(roots[0]?.key ?? '');
  const [q, setQ] = useState('');
  const [level, setLevel] = useState<SampleLevel | 'all'>('all');
  const byKey = useMemo(() => new Map(categories.map((c) => [c.key, c])), [categories]);
  const pathOf = (c: CategoryNode) => {
    const names: string[] = [];
    for (let p = c.parent ? byKey.get(c.parent) : undefined; p; p = p.parent ? byKey.get(p.parent) : undefined) names.unshift(p.name);
    return names.join(' › ') || '대분류';
  };
  const rootOf = (c: CategoryNode): string => {
    let cur = c;
    while (cur.parent && byKey.get(cur.parent)) cur = byKey.get(cur.parent)!;
    return cur.key;
  };
  const counts = useMemo(() => {
    const m = Object.fromEntries(LEVELS.map((l) => [l, 0])) as Record<SampleLevel, number>;
    for (const c of categories) m[categoryLevel(c.sample)]++;
    return m;
  }, [categories]);

  const query = q.trim().toLowerCase();
  const searching = query.length > 0 || level !== 'all';
  const filtered = categories.filter((c) => (level === 'all' || categoryLevel(c.sample) === level) && (!query || `${pathOf(c)} ${c.name}`.toLowerCase().includes(query)));
  const inRoot = categories.filter((c) => rootOf(c) === root);
  const mids = inRoot.filter((c) => c.level === 2);
  const rootNode = byKey.get(root);

  return (
    <div className="explore">
      <p className="kicker">DISCOVER · 분야 탐색</p>
      <h1>어느 분야의 AI 식단을 볼까요?</h1>
      <p className="lead">분야마다 관측 데이터가 얼마나 있는지, 어떤 지표를 볼 수 있는지 먼저 확인하세요. 표본이 부족한 분야는 숫자로 판단하지 않아요.</p>
      <p className="fine">
        {provider.isDemo ? `DEMO 분야 ${categories.length}개를 보여 주고 있어요. 실제 GenRank.com 분야 목록이 아니에요.` : `관측 데이터를 수집한 분야 ${categories.length}개${meta?.totalCategories ? ` (GenRank.com 전체 ${meta.totalCategories}개 중)` : ''}`}
      </p>

      <div className="filters">
        <div className="search">
          <label htmlFor="cat-q" className="field-label">
            분야 검색
          </label>
          <input id="cat-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="분야 이름으로 찾기 (예: 커피)" autoComplete="off" />
        </div>
        <fieldset className="chips">
          <legend className="field-label">표본 수준</legend>
          <button className="chip" aria-pressed={level === 'all'} onClick={() => setLevel('all')}>
            전체 <small>{categories.length}</small>
          </button>
          {LEVELS.map((l) => (
            <button key={l} className="chip" aria-pressed={level === l} onClick={() => setLevel(l)} title={LEVEL_INFO[l].desc}>
              <span aria-hidden="true">{LEVEL_INFO[l].mark}</span> {LEVEL_INFO[l].label} <small>{counts[l]}</small>
            </button>
          ))}
        </fieldset>
      </div>

      {searching ? (
        <section aria-live="polite">
          <h2 className="sec-title">
            검색 결과 {filtered.length}개
            <button className="btn small ghost" onClick={() => (setQ(''), setLevel('all'))}>
              조건 지우기
            </button>
          </h2>
          {filtered.length ? (
            <ul className="ccards">
              {filtered.map((c) => (
                <CategoryCard key={c.key} c={c} path={pathOf(c)} />
              ))}
            </ul>
          ) : (
            <Empty title="조건에 맞는 분야가 없어요.">
              <p>검색어를 줄이거나 표본 수준을 '전체'로 바꿔 보세요.</p>
            </Empty>
          )}
        </section>
      ) : (
        <div className="browse">
          <nav className="roots" aria-label="대분류">
            <ul>
              {roots.map((r) => (
                <li key={r.key}>
                  <button aria-pressed={r.key === root} onClick={() => setRoot(r.key)}>
                    <b>{r.name}</b>
                    <small>
                      <span aria-hidden="true">{LEVEL_INFO[categoryLevel(r.sample)].mark}</span> {LEVEL_INFO[categoryLevel(r.sample)].label}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <section className="browse-main" aria-labelledby="browse-h">
            <h2 id="browse-h" className="sec-title">
              {rootNode?.name}
            </h2>
            {rootNode && (
              <ul className="ccards">
                <CategoryCard c={rootNode} path="대분류 전체" />
              </ul>
            )}
            {mids.map((m) => {
              const leaves = inRoot.filter((c) => c.parent === m.key);
              return (
                <div key={m.key} className="mid-group">
                  <h3>{m.name}</h3>
                  <ul className="ccards">
                    <CategoryCard c={m} path={`${rootNode?.name ?? ''} › 중분류`} />
                    {leaves.map((c) => (
                      <CategoryCard key={c.key} c={c} path={`${m.name} › 소분류`} />
                    ))}
                  </ul>
                </div>
              );
            })}
            {!mids.length && <p className="fine">이 대분류에는 하위 분야가 없어요.</p>}
          </section>
        </div>
      )}
    </div>
  );
}
