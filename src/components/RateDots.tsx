import type { Rate, Tier } from '../domain/stats';
import { TierBadge } from './Badges';
import { pct, rangeText, share } from './format';

export interface DotRow {
  id: string;
  name: string;
  rate: Rate | null;
  tier: Tier;
}

/**
 * 한 유형의 AI별 등장률: 점(관측값)과 선(90% 범위).
 * 등장률은 합이 100%가 아니므로 누적 막대 대신 AI마다 독립된 0~100% 축을 쓴다.
 * 모든 숫자는 글자로도 적혀 있어 그림이 보이지 않아도 읽을 수 있다.
 */
export function RateDots({ rows, color, caption }: { rows: DotRow[]; color: string; caption: string }) {
  return (
    <figure className="dots">
      <figcaption className="sr-only">{caption}</figcaption>
      <div className="dots-scale" aria-hidden="true">
        <span>0%</span>
        <span>50%</span>
        <span>100%</span>
      </div>
      <ul>
        {rows.map((r) => (
          <li key={r.id} className={r.tier === 'insufficient' ? 'weak' : ''}>
            <span className="dots-name">{r.name}</span>
            <span className="dots-track" aria-hidden="true">
              <i className="dots-mid" />
              {r.rate && r.tier !== 'insufficient' && (
                <>
                  <i className="dots-ci" style={{ left: `${r.rate.low * 100}%`, width: `${Math.max(0.6, (r.rate.high - r.rate.low) * 100)}%`, background: color }} />
                  <i className="dots-pt" style={{ left: `${r.rate.p * 100}%`, borderColor: color }} />
                </>
              )}
            </span>
            <span className="dots-val">
              {r.rate && r.tier === 'insufficient' ? (
                <>
                  <b>{share(r.rate.k, r.rate.n)}</b>
                  <small>답변이 적어 범위를 그리지 않아요</small>
                </>
              ) : r.rate ? (
                <>
                  <b>{pct(r.rate.p)}</b>
                  <small>
                    {rangeText(r.rate)} · 답변 {r.rate.n}개
                  </small>
                </>
              ) : (
                <b>–</b>
              )}
              <TierBadge tier={r.tier} />
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
