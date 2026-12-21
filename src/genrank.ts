// GenRank.com 연결 주소. 분야 페이지는 https://www.genrank.com/ko-kr/c/{분야 키} (2026-12-22 확인)
import { provider } from './data/provider';

export const GENRANK_HOME = 'https://www.genrank.com/ko-kr';
export const GENRANK_SOURCES = 'https://www.genrank.com/ko-kr/sources';
export const GENRANK_API_DOC = 'https://www.genrank.com/data/api';

/** 분야의 GenRank.com 순위 페이지. DEMO 분야는 실제로 없는 키라 null */
export const genrankCategoryUrl = (key: string) => (provider.isDemo ? null : `${GENRANK_HOME}/c/${encodeURIComponent(key)}`);

/** 이 사이트의 배포 주소 (끝에 /) */
export const SITE_URL = import.meta.env.VITE_SITE_URL as string;
