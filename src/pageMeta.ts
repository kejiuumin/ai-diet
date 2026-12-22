// 화면마다 문서 제목과 설명(meta description)을 맞춘다. 검색엔진에는 빌드 때 만든 정적 페이지(c/키/ 등)가 같은 내용을 주고,
// 여기서는 탭 제목·북마크·공유 미리보기와 화면 낭독기의 페이지 안내가 화면 내용과 맞게 한다.
export const SITE = 'AI DIET · AI 정보 편식 검사소';
export const DEFAULT_DESC =
  'AI가 답할 때 인용한 출처의 종류(포털·블로그, SNS·영상, 커뮤니티, 지도·목록, 쇼핑, 언론, 백과·참고, 공공)를 분야별로 살펴보고, 원하는 출처를 요청하는 질문(정보 레시피)을 만들어 보세요. 데이터 출처: GenRank.com';

/** 검색엔진용 기준 주소. 정적 페이지가 있는 화면만 경로 주소를, 나머지(레시피 조건 등)는 그 화면의 정적 주소를 쓴다 */
export function setCanonical(url: string | null) {
  let el = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!url) return el?.remove();
  if (!el) {
    el = document.createElement('link');
    el.rel = 'canonical';
    document.head.append(el);
  }
  el.href = url;
  document.querySelector('meta[property="og:url"]')?.setAttribute('content', url);
}

export function setPageMeta(title: string, desc: string = DEFAULT_DESC) {
  document.title = title ? `${title} · ${SITE}` : SITE;
  for (const sel of ['meta[name="description"]', 'meta[property="og:description"]']) document.querySelector(sel)?.setAttribute('content', desc);
  document.querySelector('meta[property="og:title"]')?.setAttribute('content', title ? `${title} · AI DIET` : 'AI DIET · 당신의 AI는 무엇을 먹고 있을까?');
}

/** 화면별 제목·설명·정적 페이지 경로 (앱과 빌드 때 정적 페이지 만들기가 함께 쓴다) */
export const SECTION_META = {
  home: { path: '', title: '', desc: DEFAULT_DESC },
  ai: { path: 'ai/', title: 'AI 식습관', desc: 'GPT, 네이버 AI 브리핑, Claude, Gemini, 구글 AI 개요, 네이버 AI 탭이 답할 때 어떤 종류의 출처를 인용하는지 비교해 보세요. 데이터 출처: GenRank.com' },
  explore: { path: 'explore/', title: '분야 탐색', desc: '분야별로 AI 답변에 인용된 출처 유형 데이터가 얼마나 있는지 확인하고, 분야별 AI 정보 식단을 찾아보세요. 데이터 출처: GenRank.com' },
  sources: { path: 'sources/', title: '출처 탐험', desc: 'AI 답변이 실제로 인용한 사이트를 분야·출처 유형·AI별로 찾아보세요. 데이터 출처: GenRank.com' },
  method: { path: 'method/', title: '분석 방법', desc: 'AI DIET가 등장률·90% 범위·표본 수준을 계산하는 방법과, 재지 않는 것(정확성·품질 평가 아님)을 설명합니다.' },
  check: { path: 'check/', title: '답변 성분표', desc: 'ChatGPT·Gemini·Claude 같은 AI 답변을 붙여 넣으면 인용된 사이트를 출처 종류(포털·블로그, 언론, 공공 등)별로 세어 보여 주고, 같은 AI의 평소 관측과 비교해 드려요. 데이터 출처: GenRank.com' },
  recipe: { path: 'recipe/', title: '정보 레시피', desc: '알고 싶은 것·목적·원하는 출처를 고르면, AI들이 실제로 인용해 온 출처에 맞춰 조건이 달라지는 프롬프트를 만들어 드려요.' },
} as const;
