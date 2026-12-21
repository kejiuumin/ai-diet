import { useSyncExternalStore } from 'react';

/** CSS 미디어 쿼리와 같은 조건을 React에서 읽는다 (창 크기가 바뀌면 다시 그린다) */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (on) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', on);
      return () => m.removeEventListener('change', on);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
