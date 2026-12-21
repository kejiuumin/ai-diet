// 해시 주소: #/경로/조각?이름=값  (GitHub Pages에서 서버 설정 없이 동작)
export interface Route {
  parts: string[];
  params: URLSearchParams;
}

export function parseRoute(hash = location.hash): Route {
  const raw = hash.replace(/^#\/?/, '');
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
