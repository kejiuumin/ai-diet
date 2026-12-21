import { DEFAULT_DESC, setPageMeta } from './pageMeta';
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
const Method = lazy(() => import('./views/Method'));

type Section = 'home' | 'explore' | 'sources' | 'method' | 'recipe';
function sectionOf(r: Route): Section {
  const [a, , c] = r.parts;
  if (a === 'explore') return 'explore';
  if (a === 'c') return c === 'sources' ? 'sources' : 'explore';
  if (a === 'sources') return 'sources';
  if (a === 'method' || a === 'about') return 'method';
  if (a === 'recipe') return 'recipe';
  return 'home';
}

const TITLES: Record<Section, string> = { home: '', explore: '분야 탐색', sources: '출처 탐험', method: '분석 방법', recipe: '정보 레시피' };
const DESCS: Record<Section, string> = {
  home: DEFAULT_DESC,
  explore: '분야별로 AI 답변에 인용된 출처 유형 데이터가 얼마나 있는지 확인하고, 분야별 AI 정보 식단을 찾아보세요. 데이터 출처: GenRank.com',
  sources: 'AI 답변이 실제로 인용한 사이트를 분야·출처 유형·AI별로 찾아보세요. 데이터 출처: GenRank.com',
  method: 'AI DIET가 등장률·90% 범위·표본 수준을 계산하는 방법과, 재지 않는 것(정확성·품질 평가 아님)을 설명합니다.',
  recipe: '분야·목적·원하는 출처 유형·설명 수준을 고르면, 그 분야의 관측에 맞춰 조건이 달라지는 프롬프트를 만들어 드려요.',
};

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

  const needCats = section !== 'home' && section !== 'method';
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
    else if (section === 'method') view = <Method />;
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
              {link('explore', '#/explore', '분야 탐색')}
              {link('sources', '#/sources', '출처 탐험')}
              {link('method', '#/method', '분석 방법')}
            </div>
            <div className="nav-group use" role="group" aria-labelledby="nav-use">
              <span className="nav-label" id="nav-use">
                USE <small>관측 쓰기</small>
              </span>
              <a href="#/recipe" className="nav-cta" aria-current={section === 'recipe' ? 'page' : undefined}>
                정보 레시피 만들기
              </a>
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
              <a href="https://www.genrank.com" target="_blank" rel="noopener">
                GenRank.com
              </a>
            </b>{' '}
            · 비율과 등급은 AI DIET가 GenRank.com 관측 기록으로 계산한 값입니다.
          </p>
          <p className="foot-links">
            <a href="https://www.genrank.com" target="_blank" rel="noopener">
              GenRank.com에서 AI 추천 순위 보기
            </a>
            <a href="https://www.genrank.com/data/api" target="_blank" rel="noopener">
              GenRank.com 공개 API 문서
            </a>
          </p>
          <p>AI 답변에 인용된 출처를 보여 줄 뿐, AI의 정확성·객관성이나 출처의 품질을 평가하지 않습니다. AI의 학습 데이터 전체를 분석하지 않습니다.</p>
        </footer>
      </div>
    </>
  );
}
