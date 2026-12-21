// 해시 주소: #/경로/조각?이름=값  (GitHub Pages에서 서버 설정 없이 동작)
// 검색엔진용 정적 페이지(예: /ai-diet/c/products-food-coffee/)로 들어오면 해시가 없으므로, 사이트 뿌리(<base>)에서의 경로를 주소로 쓴다.
export interface Route {
  parts: string[];
  params: URLSearchParams;
}

/** 사이트 뿌리 기준 경로 ('c/products-food-coffee/'). 뿌리 밖이거나 같으면 '' */
export function pathFromBase(pathname = location.pathname, base = document.baseURI): string {
  const root = new URL(base).pathname.replace(/[^/]*$/, '');
  return pathname.startsWith(root) ? pathname.slice(root.length).replace(/index\.html$/, '') : '';
}

export function parseRoute(hash = location.hash): Route {
  const raw = hash && hash !== '#' ? hash.replace(/^#\/?/, '') : pathFromBase();
  const [path, query = ''] = raw.split('?');
  return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), params: new URLSearchParams(query) };
}

export const href = (path: string, params?: Record<string, string>) => {
  const q = params ? new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString() : '';
  return `#/${path}${q ? `?${q}` : ''}`;
};

/** 주소만 바꾸고 화면 기록은 쌓지 않는다 (레시피 선택 상태 저장용) */
export function replaceParams(path: string, params: Record<string, string>) {
  history.replaceState(null, '', href(path, params));
}
