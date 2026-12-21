import { useEffect, useState } from 'react';
import { provider } from '../data/provider';
import type { AiProfiles } from '../data/model';

export type ProfilesState = { kind: 'loading' } | { kind: 'ok'; data: AiProfiles } | { kind: 'none' } | { kind: 'error' };

/** AI별 전체 출처 성향. DEMO에는 없다(none) */
export function useProfiles(): ProfilesState {
  const [st, setSt] = useState<ProfilesState>({ kind: 'loading' });
  useEffect(() => {
    let live = true;
    provider.loadProfiles().then(
      (d) => live && setSt(d ? { kind: 'ok', data: d } : { kind: 'none' }),
      () => live && setSt({ kind: 'error' }),
    );
    return () => {
      live = false;
    };
  }, []);
  return st;
}
