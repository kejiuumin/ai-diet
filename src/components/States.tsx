import type { ReactNode } from 'react';

export function Loading({ what }: { what: string }) {
  return (
    <div className="state" role="status">
      <span className="spinner" aria-hidden="true" />
      <p>{what} 불러오는 중…</p>
    </div>
  );
}

export function ErrorState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="state bad" role="alert">
      <h1>{title}</h1>
      {children}
      <div className="state-actions">
        <button className="btn" onClick={() => location.reload()}>
          다시 불러오기
        </button>
        <a className="btn ghost" href="#/explore">
          분야 탐색으로
        </a>
      </div>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="state empty">
      <p className="state-title">{title}</p>
      {children}
    </div>
  );
}
