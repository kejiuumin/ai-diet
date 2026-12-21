// 화면마다 문서 제목과 설명(meta description)을 맞춘다. 주소가 #/ 방식이라 검색 노출 효과는 제한적이지만,
// 탭 제목·북마크·공유 미리보기와 화면 낭독기의 페이지 안내가 화면 내용과 맞게 된다.
export const SITE = 'AI DIET · AI 정보 편식 검사소';
export const DEFAULT_DESC =
  'AI가 답할 때 인용한 출처의 종류(포털·블로그, SNS·영상, 커뮤니티, 지도·목록, 쇼핑, 언론, 백과·참고, 공공)를 분야별로 살펴보고, 원하는 출처를 요청하는 질문(정보 레시피)을 만들어 보세요. 데이터 출처: GenRank.com';

export function setPageMeta(title: string, desc: string = DEFAULT_DESC) {
  document.title = title ? `${title} · ${SITE}` : SITE;
  for (const sel of ['meta[name="description"]', 'meta[property="og:description"]']) document.querySelector(sel)?.setAttribute('content', desc);
  document.querySelector('meta[property="og:title"]')?.setAttribute('content', title ? `${title} · AI DIET` : 'AI DIET · 당신의 AI는 무엇을 먹고 있을까?');
}
