import { useId, useMemo, useState } from 'react';
import type { CategoryNode } from '../data/model';
import { LEVEL_INFO } from '../domain/labels';
import { categoryLevel } from '../domain/stats';

/** 분야 고르기: 검색어로 좁히고 기본 선택 상자로 고른다 (키보드·화면 낭독기·모바일에서 모두 익숙한 방식) */
export function CategoryPicker({ categories, value, onChange, label = '분야' }: { categories: CategoryNode[]; value: string; onChange: (key: string) => void; label?: string }) {
  const [q, setQ] = useState('');
  const id = useId();
  const byKey = useMemo(() => new Map(categories.map((c) => [c.key, c])), [categories]);
  const path = (c: CategoryNode) => {
    const names = [c.name];
    for (let p = c.parent ? byKey.get(c.parent) : undefined; p; p = p.parent ? byKey.get(p.parent) : undefined) names.unshift(p.name);
    return names.join(' › ');
  };
  const roots = categories.filter((c) => c.level === 1);
  const matches = (c: CategoryNode) => !q.trim() || path(c).toLowerCase().includes(q.trim().toLowerCase());
  const under = (root: CategoryNode) => categories.filter((c) => (c.key === root.key || path(c).startsWith(path(root) + ' ›')) && matches(c));
  const count = categories.filter(matches).length;
  return (
    <div className="picker">
      <label htmlFor={`${id}-q`} className="field-label">
        {label} 검색
      </label>
      <input id={`${id}-q`} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="예: 커피, 카페" autoComplete="off" />
      <label htmlFor={`${id}-s`} className="field-label">
        {label} 선택 <small>({count}개)</small>
      </label>
      <select id={`${id}-s`} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">분야를 골라 주세요</option>
        {roots.map((r) => {
          const items = under(r);
          if (!items.length) return null;
          return (
            <optgroup key={r.key} label={r.name}>
              {items.map((c) => (
                <option key={c.key} value={c.key}>
                  {'  '.repeat(c.level - 1)}
                  {c.name} · {LEVEL_INFO[categoryLevel(c.sample)].label}
                </option>
              ))}
            </optgroup>
          );
        })}
      </select>
    </div>
  );
}
