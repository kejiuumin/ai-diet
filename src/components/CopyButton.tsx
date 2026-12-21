import { useState } from 'react';
import { copyText } from './clipboard';

export function CopyButton({ text, label, primary }: { text: string; label: string; primary?: boolean }) {
  const [st, setSt] = useState<'idle' | 'done' | 'fail'>('idle');
  return (
    <span className="copy">
      <button
        className={`btn ${primary ? 'primary' : ''}`}
        onClick={async () => {
          setSt((await copyText(text)) ? 'done' : 'fail');
          setTimeout(() => setSt('idle'), 2500);
        }}
      >
        {label}
      </button>
      <span className="copy-msg" role="status">
        {st === 'done' ? '복사했어요' : st === 'fail' ? '복사하지 못했어요. 글자를 직접 선택해 주세요' : ''}
      </span>
    </span>
  );
}
