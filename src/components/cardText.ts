/** 주어진 폭에 맞춰 줄을 나눈다. maxLines를 넘으면 마지막 줄 끝을 '…'로 줄인다 (긴 분야명·AI 이름 대비) */
export function fitLines(text: string, maxWidth: number, maxLines: number, measure: (s: string) => number): string[] {
  const chars = [...text];
  const lines: string[] = [];
  let cur = '';
  for (const ch of chars) {
    if (measure(cur + ch) > maxWidth && cur) {
      lines.push(cur);
      cur = ch.trimStart();
    } else cur += ch;
  }
  if (cur) lines.push(cur);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last && measure(last + '…') > maxWidth) last = [...last].slice(0, -1).join('');
  kept[maxLines - 1] = last.trimEnd() + '…';
  return kept;
}

/** 표본 범위 문구: 'AI별 답변 12~118개' */
export function sampleRange(counts: number[]): string {
  if (!counts.length) return '표본 없음';
  const [min, max] = [Math.min(...counts), Math.max(...counts)];
  return `AI별 답변 ${min === max ? min : `${min}~${max}`}개`;
}
