// GenRank.com 공식 출처 유형 9가지.
// 값(key)은 API 문서의 enum 그대로다: portal | social | community | directory | shopping | media | reference | public | other
// 한국어 표기(label)는 GenRank.com 공식 한국어 명칭을 확인하기 전까지 쓰는 임시 표기다. 이 파일에서만 바꾼다.

export const SOURCE_TYPES = ['portal', 'social', 'community', 'directory', 'shopping', 'media', 'reference', 'public', 'other'] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const LABEL_IS_PROVISIONAL = true;

export const SOURCE_TYPE_INFO: Record<SourceType, { label: string; hint: string; color: string }> = {
  portal: { label: '포털·블로그', hint: 'API 값 portal', color: '#257de0' },
  social: { label: 'SNS·영상', hint: 'API 값 social', color: '#f47230' },
  community: { label: '커뮤니티', hint: 'API 값 community', color: '#00b894' },
  directory: { label: '지도·목록', hint: 'API 값 directory', color: '#f2a600' },
  shopping: { label: '쇼핑', hint: 'API 값 shopping', color: '#ee7fac' },
  media: { label: '언론', hint: 'API 값 media', color: '#008a17' },
  reference: { label: '백과·참고', hint: 'API 값 reference', color: '#6a4ce2' },
  public: { label: '공공', hint: 'API 값 public', color: '#ec4647' },
  other: { label: '기타', hint: 'API 값 other', color: '#9a9a9a' },
};
