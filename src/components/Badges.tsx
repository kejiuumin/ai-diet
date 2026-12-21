import { LEVEL_INFO, TIER_INFO } from '../domain/labels';
import type { SampleLevel, Tier } from '../domain/stats';

/** 표본 수준 배지: 기호 + 글자 (색만으로 구분하지 않는다) */
export function LevelBadge({ level, title }: { level: SampleLevel; title?: boolean }) {
  const i = LEVEL_INFO[level];
  return (
    <span className={`badge-lv lv-${level}`} title={title ? i.desc : undefined}>
      <span aria-hidden="true">{i.mark}</span> {i.label}
    </span>
  );
}

export function TierBadge({ tier }: { tier: Tier }) {
  const i = TIER_INFO[tier];
  return (
    <span className={`badge-tier tier-${tier}`}>
      <span aria-hidden="true">{i.mark}</span> {i.label}
    </span>
  );
}

export function DemoTag() {
  return <b className="demo-tag">DEMO</b>;
}
