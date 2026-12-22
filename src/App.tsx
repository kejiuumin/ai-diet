import { SECTION_META, setCanonical, setPageMeta } from './pageMeta';
import { GENRANK_API_DOC, GENRANK_HOME, GENRANK_SOURCES, SITE_URL } from './genrank';
import { lazy, Suspense, useEffect, useState } from 'react';
import { provider } from './data/provider';
import type { CategoryNode, DataMeta } from './data/model';
import { DemoBanner } from './components/DemoBanner';
import { ErrorState, Loading, Empty } from './components/States';
import { parseRoute, type Route } from './route';
import Home from './views/Home';

const Explore = lazy(() => import('./views/Explore'));
const CategoryView = lazy(() => import('./views/CategoryView'));
const Sources = lazy(() => import('./views/Sources'));
const Recipe = lazy(() => import('./views/Recipe'));
const Check = lazy(() => import('./views/Check'));
const Method = lazy(() => import('./views/Method'));
const Ais = lazy(() => import('./views/Ais'));

type Section = 'home' | 'ai' | 'explore' | 'sources' | 'method' | 'recipe' | 'check';
function sectionOf(r: Route): Section {
  const [a, , c] = r.parts;
  if (a === 'ai') return 'ai';
  if (a === 'explore') return 'explore';
  if (a === 'c') return c === 'sources' ? 'sources' : 'explore';
  if (a === 'sources') return 'sources';
  if (a === 'method' || a === 'about') return 'method';
  if (a === 'recipe') return 'recipe';
  if (a === 'check') return 'check';
  return 'home';
}

const TITLES = Object.fromEntries(Object.entries(SECTION_META).map(([k, v]) => [k, v.title])) as Record<Section, string>;
const DESCS = Object.fromEntries(Object.entries(SECTION_META).map(([k, v]) => [k, v.desc])) as Record<Section, string>;

/** 화면의 검색엔진용 기준 주소: 빌드 때 만든 정적 페이지 주소 */
function canonicalOf(r: Route, s: Section): string {
  const [a, key, sub] = r.parts;
  if (a === 'c' && key && !sub) return `${SITE_URL}c/${encodeURIComponent(key)}/`;
  return `${SITE_URL}${SECTION_META[s].path}`;
}

export default function App() {
  const [route, setRoute] = useState(parseRoute);
  const [cats, setCats] = useState<CategoryNode[] | null | 'error'>(null);
  const [meta, setMeta] = useState<DataMeta | null>(null);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    const on = () => {
      const r = parseRoute();
      setRoute(r);
      setMenu(false);
      // 같은 화면 안에서 조건만 바뀐 경우(레시피)는 위로 올리지 않는다
      window.scrollTo(0, 0);
    };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    provider.loadCategories().then(setCats, () => setCats('error'));
    provider.loadMeta().then(setMeta, () => setMeta(null));
  }, []);
  const section = sectionOf(route);
  // 분야 식단 화면(#/c/key)은 분야 이름을 아는 CategoryView가 직접 맞춘다 (자식 효과가 먼저 돌아 덮어쓰지 않게 여기서는 건너뛴다)
  const isCategoryPage = route.parts[0] === 'c' && !!route.parts[1] && !route.parts[2];
  useEffect(() => {
    if (!isCategoryPage) setPageMeta(TITLES[section], DESCS[section]);
  }, [section, isCategoryPage]);
  const canonical = canonicalOf(route, section);
  useEffect(() => setCanonical(provider.isDemo ? null : canonical), [canonical]);

  const needCats = section !== 'home' && section !== 'method' && section !== 'ai';
  let view;
  if (needCats && cats === 'error') view = <ErrorState title="분야 목록을 불러오지 못했습니다" />;
  else if (needCats && !cats) view = <Loading what="분야 목록을" />;
  else if (needCats && Array.isArray(cats) && !cats.length) view = <Empty title="아직 공개할 분야가 없습니다." />;
  else {
    const list = Array.isArray(cats) ? cats : [];
    const [a, key, sub] = route.parts;
    if (a === 'c' && key && sub === 'sources') view = <Sources key={`s-${key}`} categories={list} initialKey={key} />;
    else if (a === 'c' && key) view = <CategoryView key={key} categoryKey={key} categories={list} />;
    else if (section === 'explore') view = <Explore categories={list} meta={meta} />;
    // 주소가 바깥에서 바뀌면(링크·뒤로 가기) 화면을 새로 만든다. 화면 안에서 고친 주소(replaceState)는 경로 상태를 바꾸지 않는다
    else if (section === 'sources') view = <Sources key={`s-${route.params.get('c') ?? ''}`} categories={list} initialKey={route.params.get('c') ?? ''} />;
    else if (section === 'recipe') view = <Recipe key={`r-${route.params.toString()}`} categories={list} params={route.params} />;
    else if (section === 'check') view = <Check key={`k-${route.params.get('ex') ?? ''}`} categories={list} example={route.params.get('ex') === '1'} />;
    else if (section === 'method') view = <Method meta={meta} />;
    else if (section === 'ai') view = <Ais meta={meta} />;
    else view = <Home categories={Array.isArray(cats) ? cats : null} meta={meta} />;
  }

  const link = (s: Section, to: string, label: string) => (
    <a href={to} aria-current={section === s ? 'page' : undefined}>
      {label}
    </a>
  );

  return (
    <>
      {provider.isDemo && <DemoBanner />}
      <a className="skip" href="#main" onClick={(e) => (e.preventDefault(), document.getElementById('main')?.focus())}>
        본문으로 건너뛰기
      </a>
      <div className="shell">
        <header className="top">
          <a href="#/" className="logo" aria-label="AI DIET 처음으로">
            <span className="logo-mark" aria-hidden="true" />
            AI DIET
          </a>
          <button className="menu-btn" aria-expanded={menu} aria-controls="site-nav" onClick={() => setMenu((m) => !m)}>
            <span aria-hidden="true">{menu ? '✕' : '☰'}</span> 메뉴
          </button>
          <nav id="site-nav" className={`nav ${menu ? 'open' : ''}`} aria-label="주 메뉴">
            <div className="nav-group" role="group" aria-labelledby="nav-discover">
              <span className="nav-label" id="nav-discover">
                DISCOVER <small>관측 보기</small>
              </span>
              {link('home', '#/', '홈')}
              {link('ai', '#/ai', 'AI 식습관')}
              {link('explore', '#/explore', '분야 탐색')}
              {link('sources', '#/sources', '출처 탐험')}
              {link('method', '#/method', '분석 방법')}
            </div>
            <div className="nav-group use" role="group" aria-labelledby="nav-use">
              <span className="nav-label" id="nav-use">
                USE <small>관측 쓰기</small>
              </span>
              <a href="#/check" className="nav-cta" aria-current={section === 'check' ? 'page' : undefined}>
                답변 성분표
              </a>
              {link('recipe', '#/recipe', '정보 레시피')}
            </div>
          </nav>
        </header>
        <main id="main" tabIndex={-1}>
          <Suspense fallback={<Loading what="화면을" />}>{view}</Suspense>
        </main>
        <footer className="foot">
          <p>
            <b>
              데이터 출처:{' '}
              <a href={GENRANK_HOME} target="_blank" rel="noopener">
                GenRank.com
              </a>
            </b>{' '}
            · 비율과 등급은 AI DIET가 GenRank.com 관측 기록으로 계산한 값입니다.
          </p>
          <p className="foot-links">
            <a href={GENRANK_HOME} target="_blank" rel="noopener">
              GenRank.com에서 AI 추천 순위 보기
            </a>
            <a href={GENRANK_SOURCES} target="_blank" rel="noopener">
              GenRank.com 'AI가 인용한 출처' 주간 순위
            </a>
            <a href={GENRANK_API_DOC} target="_blank" rel="noopener">
              GenRank.com 공개 API 문서
            </a>
          </p>
          <p>AI 답변에 인용된 출처를 보여 줄 뿐, AI의 정확성·객관성이나 출처의 품질을 평가하지 않습니다. AI의 학습 데이터 전체를 분석하지 않습니다.</p>
        </footer>
      </div>
    </>
  );
}
