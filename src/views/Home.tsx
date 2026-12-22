import { useMemo } from 'react';
import { provider } from '../data/provider';
import type { CategoryNode, DataMeta } from '../data/model';
import { SOURCE_TYPE_INFO, SOURCE_TYPES } from '../domain/sourceTypes';
import { categoryLevel, type SampleLevel } from '../domain/stats';
import { LEVEL_INFO } from '../domain/labels';
import { readDiet } from '../domain/insights';
import { LevelBadge, DemoTag } from '../components/Badges';
import { readRecent, useDiet } from '../hooks/useDiet';
import { useProfiles } from '../hooks/useProfiles';
import { summarize } from '../domain/profile';
import { pct } from '../components/format';

const LEVELS: SampleLevel[] = ['sufficient', 'limited', 'insufficient', 'none'];

export default function Home({ categories, meta }: { categories: CategoryNode[] | null; meta: DataMeta | null }) {
  const featured = meta?.featured[0] ?? '';
  const diet = useDiet(featured);
  const profiles = useProfiles();
  const counts = useMemo(() => {
    const m = Object.fromEntries(LEVELS.map((l) => [l, 0])) as Record<SampleLevel, number>;
    for (const c of categories ?? []) m[categoryLevel(c.sample)]++;
    return m;
  }, [categories]);
  const recent = useMemo(() => {
    const byKey = new Map((categories ?? []).map((c) => [c.key, c]));
    const keys = readRecent().filter((k) => byKey.has(k));
    const list = (keys.length ? keys : (meta?.featured ?? [])).map((k) => byKey.get(k)).filter((c): c is CategoryNode => !!c);
    return { list, isRecent: keys.length > 0 };
  }, [categories, meta]);

  return (
    <div className="home">
      <section className="hero" aria-labelledby="hero-h">
        <div>
          <p className="kicker">AI 정보 편식 검사소</p>
          <h1 id="hero-h">
            당신의 AI는
            <br />
            무엇을 먹고 있을까?
          </h1>
          <p className="lead">
            받은 AI 답변을 붙여 넣으면 <b>어떤 종류의 출처로 만들어졌는지</b> 성분표로 보여 드려요. 그 AI가 평소 인용해 온 출처와 비교하고, <b>빠진 출처를 다시 요청하는 질문</b>까지 만들어요.
          </p>
          <p className="hero-cta">
            <a className="btn primary" href="#/check">
              답변 성분표 보기
            </a>
            <a className="btn" href="#/check?ex=1">
              예시 답변으로 바로 보기
            </a>
          </p>
          <p className="fine">붙여 넣은 글은 저장하거나 보내지 않아요.</p>
          <p className="fine">비교 기준은 GenRank.com이 매주 AI들에게 같은 질문을 던져 기록한 답변의 인용 출처예요. AI의 학습 데이터나 답의 정확성은 재지 않아요.</p>
        </div>
        <div className="mini-label" aria-hidden="true">
          <p className="ml-title">정보 영양 성분표</p>
          <p className="ml-sub">1회 제공량: AI 답변 1개</p>
          <ul>
            {SOURCE_TYPES.map((t) => (
              <li key={t}>
                <i style={{ background: SOURCE_TYPE_INFO[t].color }} />
                {SOURCE_TYPE_INFO[t].label}
                <span className="ml-dots" />
              </li>
            ))}
          </ul>
          <p className="ml-note">GenRank.com 공식 출처 분류 9가지</p>
        </div>
      </section>

      {profiles.kind === 'ok' && (
        <section className="habits" aria-labelledby="habits-h">
          <div className="ds-head">
            <h2 id="habits-h" className="sec-title">
              AI 6곳의 출처 식습관
            </h2>
            <a className="btn" href="#/ai">
              자세히 비교하기
            </a>
          </div>
          <ul className="habit-list">
            {profiles.data.profiles.map((p) => {
              const s = summarize(p);
              return (
                <li key={p.id}>
                  <b>{p.name}</b>
                  <span>
                    {s.main.length
                      ? `${s.main.map((x) => `${SOURCE_TYPE_INFO[x.type].label} ${pct(x.p)}`).join(', ')} 자주`
                      : `20% 넘는 유형 없음(기타 ${pct(s.other.p)}) · 많은 순 ${s.top.map((x) => `${SOURCE_TYPE_INFO[x.type].label} ${pct(x.p)}`).join(', ')}`}
                    {s.rare.length ? ` · ${s.rare.map((x) => SOURCE_TYPE_INFO[x.type].label).join(', ')} 거의 없음` : ''}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="fine">
            {meta?.period ?? ''} · 분야 {profiles.data.profiles[0]?.scope.categories}개의 답변 합산 · 등장률(그 유형을 1번 이상 인용한 답변의 비율). 측정 환경의 기록이며 품질 평가가 아니에요.
          </p>
        </section>
      )}

      <section className="entries" aria-label="AI DIET에서 할 수 있는 일">
        <article className="entry discover">
          <p className="entry-kicker">DISCOVER · 관측 보기</p>
          <h2>AI가 먹은 출처 살펴보기</h2>
          <p>같은 AI도 분야에 따라 인용하는 출처가 달라요. 분야를 골라 AI별 정보 식단을 비교하세요.</p>
          <ul className="entry-links">
            <li>
              <a href="#/explore">
                <b>분야 탐색</b>
                <span>분야를 찾고 데이터 확보 수준 보기</span>
              </a>
            </li>
            <li>
              <a href="#/sources">
                <b>출처 탐험</b>
                <span>AI들이 실제로 인용한 사이트 찾기</span>
              </a>
            </li>
            <li>
              <a href="#/method">
                <b>분석 방법</b>
                <span>등장률·표본·범위를 읽는 법</span>
              </a>
            </li>
          </ul>
        </article>
        <article className="entry use">
          <p className="entry-kicker">USE · 관측 쓰기</p>
          <h2>받은 AI 답변의 출처 성분표 보기</h2>
          <p>AI 답변을 링크까지 붙여 넣으면 인용된 사이트를 출처 종류별로 세어 주고, 그 AI의 평소 관측과 비교해요. 원하는 출처가 빠졌으면 다시 물어볼 질문도 만들어요.</p>
          <a className="btn primary" href="#/check">
            답변 성분표 보기
          </a>
          <hr className="entry-sep" />
          <h2>원하는 출처를 요청하는 질문 만들기</h2>
          <p>원하는 출처가 그 분야에서 얼마나 등장했는지에 따라 조건의 세기와 확인 방법이 달라지는 프롬프트를 만들어요.</p>
          <ol className="steps-mini">
            <li>분야와 목적 고르기</li>
            <li>원하는 출처 유형 고르기</li>
            <li>관측 근거 확인하고 프롬프트 복사</li>
          </ol>
          <a className="btn" href="#/recipe">
            정보 레시피 만들기
          </a>
        </article>
      </section>

      <section className="data-status" aria-labelledby="status-h">
        <div className="ds-head">
          <h2 id="status-h">데이터 현황</h2>
          {provider.isDemo && <DemoTag />}
        </div>
        <dl className="ds-grid">
          <div>
            <dt>기준 기간</dt>
            <dd>{meta?.period ?? '–'}</dd>
          </div>
          <div>
            <dt>데이터 출처</dt>
            <dd>{meta?.attribution ?? `GenRank.com${meta ? ` · ${meta.source}` : ''}`}</dd>
          </div>
          <div>
            <dt>분야</dt>
            <dd>
              {meta?.counts
                ? `GenRank 전체 ${meta.counts.total}개 중 기준 주 관측 ${meta.counts.ok}개 (관측 없음 ${meta.counts.noObservation} · 옛 관측만 ${meta.counts.stale})`
                : (
                  <>
                    {categories ? `${provider.isDemo ? 'DEMO 분야 ' : ''}${categories.length}개` : '–'}
                    {meta?.totalCategories ? ` / GenRank 전체 ${meta.totalCategories}개` : ''}
                  </>
                )}
            </dd>
          </div>
        </dl>
        <ul className="ds-levels" aria-label="표본 수준별 분야 수">
          {LEVELS.map((l) => (
            <li key={l}>
              <LevelBadge level={l} />
              <b>{counts[l]}</b>
              <small>{LEVEL_INFO[l].desc}</small>
            </li>
          ))}
        </ul>
        {provider.isDemo && <p className="fine">실제 서비스에서는 GenRank.com 분야 중 관측 데이터를 수집한 분야만 보여 줘요. 수집 전이라 전체 분야를 분석한 것처럼 표시하지 않아요.</p>}
      </section>

      <div className="home-cols">
        <section aria-labelledby="recent-h">
          <h2 id="recent-h" className="sec-title">
            {recent.isRecent ? '최근 본 분야' : '먼저 볼 만한 분야'}
          </h2>
          {recent.list.length ? (
            <ul className="mini-cards">
              {recent.list.map((c) => (
                <li key={c.key}>
                  <a href={`#/c/${encodeURIComponent(c.key)}`}>
                    <b>{c.name}</b>
                    <LevelBadge level={categoryLevel(c.sample)} />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="fine">분야 목록을 불러오는 중이거나 아직 분야가 없어요.</p>
          )}
        </section>
        <section aria-labelledby="obs-h" className="obs">
          <h2 id="obs-h" className="sec-title">
            관측 요약 {provider.isDemo && <DemoTag />}
          </h2>
          {diet.kind === 'ok' ? (
            <>
              <p className="obs-cat">
                <a href={`#/c/${encodeURIComponent(diet.result.diet.category.key)}`}>{diet.result.diet.category.name}</a> · {diet.result.diet.period}
              </p>
              <ul className="readings">
                {readDiet(diet.result)
                  .slice(0, 3)
                  .map((r, i) => (
                    <li key={i}>{r.text}</li>
                  ))}
              </ul>
            </>
          ) : diet.kind === 'loading' ? (
            <p className="fine" role="status">
              불러오는 중…
            </p>
          ) : (
            <p className="fine">보여 줄 관측 요약이 없어요.</p>
          )}
        </section>
      </div>
    </div>
  );
}
