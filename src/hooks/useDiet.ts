import { useEffect, useState } from 'react';
import { provider } from '../data/provider';
import { checkDiet, type CheckedDiet, type FatalDiet } from '../data/validate';

export type DietState = { kind: 'idle' } | { kind: 'loading' } | { kind: 'error' } | { kind: 'none' } | { kind: 'fatal'; result: FatalDiet } | { kind: 'ok'; result: CheckedDiet };

/** 분야 식단을 불러와 검사까지 한다. key가 비면 idle */
export function useDiet(key: string): DietState {
  const [st, setSt] = useState<{ key: string; state: DietState }>({ key: '', state: { kind: 'idle' } });
  useEffect(() => {
    if (!key) return;
    let alive = true;
    provider
      .loadDiet(key)
      .then(
        (d) => {
          if (!d) return { kind: 'none' } as DietState;
          const r = checkDiet(d);
          return (r.fatal ? { kind: 'fatal', result: r } : { kind: 'ok', result: r }) as DietState;
        },
        () => ({ kind: 'error' }) as DietState,
      )
      .then((state) => alive && setSt({ key, state }));
    return () => {
      alive = false;
    };
  }, [key]);
  if (!key) return { kind: 'idle' };
  return st.key === key ? st.state : { kind: 'loading' };
}

const RECENT = 'aidiet:recent';
export function rememberCategory(key: string) {
  try {
    const list = [key, ...readRecent().filter((k) => k !== key)].slice(0, 4);
    localStorage.setItem(RECENT, JSON.stringify(list));
  } catch {
    /* 저장할 수 없는 환경이면 무시 */
  }
}
export function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
