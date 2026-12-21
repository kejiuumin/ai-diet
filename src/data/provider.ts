// 화면이 쓰는 데이터 공급자 하나를 고른다.
// API 검증 뒤 실제 수집 파일을 읽는 StaticProvider가 생기면 여기만 바꾼다.
import { demoProvider } from './demo';
import type { DataProvider } from './model';

export const provider: DataProvider = demoProvider;
