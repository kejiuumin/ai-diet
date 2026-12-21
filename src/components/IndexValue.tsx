import type { IndexDisplay } from '../data/model';

/** 편식 지수 표시. 상태(표시·참고용·미표시)는 데이터 계층이 정한다 */
export function IndexValue({ index, size = 'md' }: { index: IndexDisplay; size?: 'md' | 'lg' }) {
  if (index.state === 'hidden')
    return (
      <span className={`idx idx-${size} hidden`}>
        <b>–</b>
        <small>{index.reason}</small>
      </span>
    );
  return (
    <span className={`idx idx-${size} ${index.state}`}>
      <b>{index.value}</b>
      {index.state === 'reference' && (
        <small>
          90% 범위 {index.low}~{index.high} · 참고용
        </small>
      )}
    </span>
  );
}
