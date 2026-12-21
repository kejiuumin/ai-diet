import { useDeferredValue, useId, useMemo, useState } from 'react';
import type { CategoryNode } from '../data/model';
import { LEVEL_INFO } from '../domain/labels';
import { buildCatalog, searchCatalog, type CatalogEntry } from '../domain/catalog';

/**
 * 분야 고르기: 검색어로 좁히고 기본 선택 상자로 고른다.
 * 기본 선택 상자는 키보드·화면 낭독기·휴대폰에서 모두 익숙하고, 항목이 수백 개여도 브라우저가 가볍게 다룬다.
 * 색인은 한 번만 만들고, 대분류별 묶음(optgroup)을 유지한다.
 */
export function CategoryPicker({ categories, value, onChange, label = '분야' }: { categories: CategoryNode[]; value: string; onChange: (key: string) => void; label?: string }) {
  const [q, setQ] = useState('');
  const dq = useDeferredValue(q);
  const id = useId();
  const cat = useMemo(() => buildCatalog(categories), [categories]);
  const groups = useMemo(() => {
    const hits = searchCatalog(cat, dq);
    // 고른 분야는 검색에서 빠져도 선택 상자에 남겨 둔다 (빈칸으로 보이지 않게)
    const sel = cat.byKey.get(value);
    const keep = sel && !hits.includes(sel) ? [sel, ...hits] : hits;
    const order = new Map(cat.entries.map((e, i) => [e, i]));
    const byRoot = new Map<string, CatalogEntry[]>();
    for (const e of keep) byRoot.set(e.rootKey, [...(byRoot.get(e.rootKey) ?? []), e]);
    return {
      count: hits.length,
      list: cat.roots.filter((r) => byRoot.has(r.node.key)).map((r) => ({ root: r, items: byRoot.get(r.node.key)!.sort((a, b) => order.get(a)! - order.get(b)!) })),
    };
  }, [cat, dq, value]);
  const empty = dq.trim() && groups.count === 0;
  return (
    <div className="picker">
      <label htmlFor={`${id}-q`} className="field-label">
        {label} 검색
      </label>
      <input id={`${id}-q`} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="예: 커피, 카페" autoComplete="off" aria-describedby={`${id}-n`} />
      <label htmlFor={`${id}-s`} className="field-label">
        {label} 선택{' '}
        <small id={`${id}-n`} role="status">
          ({dq.trim() ? `검색 결과 ${groups.count}개` : `${categories.length}개`})
        </small>
      </label>
      {empty && <p className="hint picker-empty">'{dq.trim()}'에 맞는 분야가 없어요. 검색어를 줄여 보세요.</p>}
      <select id={`${id}-s`} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{empty ? '맞는 분야가 없어요' : '분야를 골라 주세요'}</option>
        {groups.list.map(({ root, items }) => (
          <optgroup key={root.node.key} label={root.node.name}>
            {items.map((e) => (
              <option key={e.node.key} value={e.node.key}>
                {'  '.repeat(Math.max(0, e.ancestors.length))}
                {e.node.name} · {LEVEL_INFO[e.level].label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}
