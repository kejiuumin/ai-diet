// 상태·등급의 화면 문구. 색만으로 구분하지 않도록 기호와 글자를 함께 쓴다.
import type { SampleLevel, Tier } from './stats';

export const LEVEL_INFO: Record<SampleLevel, { label: string; mark: string; desc: string }> = {
  sufficient: { label: '충분한 표본', mark: '●', desc: '모든 AI가 답변 80개 이상' },
  limited: { label: '제한적 분석', mark: '◐', desc: '답변 30개 이상인 AI가 있음. 구간을 함께 봐야 해요' },
  insufficient: { label: '표본 부족', mark: '○', desc: '모든 AI가 답변 30개 미만. 숫자로 판단하지 않아요' },
  none: { label: '데이터 없음', mark: '–', desc: '아직 관측 데이터가 없어요' },
};

export const TIER_INFO: Record<Tier, { label: string; mark: string }> = {
  high: { label: '자주 등장', mark: '▲' },
  moderate: { label: '중간 정도 등장', mark: '◇' },
  uncertain: { label: '판단 보류', mark: '◆' },
  low: { label: '드물게 등장', mark: '▽' },
  'near-zero': { label: '거의 없음', mark: '✕' },
  insufficient: { label: '표본 부족', mark: '○' },
  none: { label: '데이터 없음', mark: '–' },
};

export type Purpose = 'buy' | 'place' | 'content' | 'service';
export const PURPOSES: Purpose[] = ['buy', 'place', 'content', 'service'];
export const PURPOSE_INFO: Record<Purpose, { label: string; desc: string }> = {
  buy: { label: '구매', desc: '제품을 고르고 비교하기' },
  place: { label: '장소 탐색', desc: '가 볼 곳 찾기' },
  content: { label: '콘텐츠 탐색', desc: '볼 것·읽을 것 찾기' },
  service: { label: '서비스 탐색', desc: '앱·요금제·서비스 고르기' },
};

/** GenRank 분야 key 앞부분으로 목적을 짐작한다 (products- 구매, places- 장소, content- 콘텐츠, services- 서비스) */
export function purposeFromKey(key: string): Purpose | null {
  const k = key.replace(/^demo-/, '');
  if (k.startsWith('products') || k.startsWith('food')) return 'buy';
  if (k.startsWith('places')) return 'place';
  if (k.startsWith('content')) return 'content';
  if (k.startsWith('services')) return 'service';
  return null;
}
