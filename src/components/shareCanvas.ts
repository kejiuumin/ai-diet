// 공유 카드를 PNG로 그린다 (1080×1350, 4:5). 화면의 ShareCard와 같은 구성이다.
import type { CheckedDiet } from '../data/validate';
import { SOURCE_TYPE_INFO } from '../domain/sourceTypes';
import { fitLines, sampleRange } from './cardText';
import { pct } from './format';
import { shareSummary } from './shareSummary';

const W = 1080;
const H = 1350;
const FONT = '"Pretendard Variable", Pretendard, system-ui, sans-serif';
const INK = '#191919';
const INK2 = '#555049';

export async function drawShareCard(c: CheckedDiet, demo: boolean): Promise<HTMLCanvasElement> {
  await Promise.all([document.fonts.load(`900 64px ${FONT}`), document.fonts.load(`600 30px ${FONT}`)]).catch(() => undefined);
  const { rows, otherHeavy } = shareSummary(c);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  const font = (w: number, s: number) => (g.font = `${w} ${s}px ${FONT}`);
  const fit = (s: string, w: number) => fitLines(s, w, 1, (x) => g.measureText(x).width)[0];
  const P = 64;

  g.fillStyle = '#f6f3ec';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = INK;
  g.lineWidth = 6;
  g.strokeRect(3, 3, W - 6, H - 6);

  font(900, 34);
  g.fillStyle = INK;
  g.fillText('AI DIET', P, P + 34);
  font(500, 26);
  g.fillStyle = INK2;
  g.textAlign = 'right';
  g.fillText(c.diet.period, W - P, P + 32);
  g.textAlign = 'left';
  g.fillStyle = INK;
  g.fillRect(P, P + 56, W - 2 * P, 4);

  font(800, 28);
  g.fillStyle = '#1f6f4a';
  g.fillText('분야별 AI 정보 식단 · 자주 등장한 출처', P, P + 116);
  font(900, 60);
  g.fillStyle = INK;
  const title = fitLines(c.diet.category.name, W - 2 * P, 2, (s) => g.measureText(s).width);
  title.forEach((l, i) => g.fillText(l, P, P + 190 + i * 72));
  let y = P + 190 + (title.length - 1) * 72 + 30;
  g.fillRect(P, y, W - 2 * P, 16);
  y += 70;

  const rowH = Math.min(112, (H - y - 330) / Math.max(1, rows.length));
  const labelW = 270;
  for (const r of rows) {
    font(800, 32);
    g.fillStyle = INK;
    g.fillText(fit(r.name + (r.weak ? '*' : ''), labelW - 16), P, y);
    let x = P + labelW;
    font(600, 27);
    if (!r.top.length) {
      g.fillStyle = INK2;
      g.fillText('인용 없음', x, y);
    }
    for (const t of r.top) {
      const text = `${SOURCE_TYPE_INFO[t.type].label} ${pct(t.rate.p)}`;
      const w = g.measureText(text).width;
      if (x + w + 30 > W - P) break;
      g.fillStyle = SOURCE_TYPE_INFO[t.type].color;
      g.fillRect(x, y - 20, 16, 16);
      g.fillStyle = INK;
      g.fillText(text, x + 24, y);
      x += w + 56;
    }
    g.fillStyle = '#e3ded3';
    g.fillRect(P, y + rowH / 2 - 6, W - 2 * P, 2);
    y += rowH;
  }

  y = H - 300;
  font(500, 24);
  g.fillStyle = INK2;
  g.fillText(fit(`숫자: 답변 중 그 유형 출처가 1번 이상 나온 비율(등장률)${rows.some((r) => r.weak) ? ' · * 표본 부족' : ''}`, W - 2 * P), P, y);
  if (otherHeavy.length) {
    g.fillStyle = '#5c4300';
    g.fillText(fit(`⚠ ${otherHeavy.join(', ')}: 답변 절반 이상에 '기타' 출처`, W - 2 * P), P, y + 40);
  }

  font(900, 36);
  g.fillStyle = INK;
  g.fillText('당신의 AI는 무엇을 먹고 있을까?', P, H - 130);
  g.fillRect(P, H - 106, W - 2 * P, 4);
  font(500, 22);
  g.fillStyle = INK2;
  g.fillText(`출처: GenRank.com 데이터 기반 분석 · ${sampleRange(rows.map((r) => r.answers))}`, P, H - 66);
  if (demo) {
    font(900, 24);
    const t = 'DEMO 데이터';
    const w = g.measureText(t).width + 24;
    g.fillStyle = '#ffd43b';
    g.fillRect(W - P - w, H - 92, w, 38);
    g.fillStyle = INK;
    g.fillText(t, W - P - w + 12, H - 64);
  }
  return cv;
}

export async function savePng(cv: HTMLCanvasElement, name: string) {
  const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, 'image/png'));
  if (!blob) throw new Error('이미지를 만들지 못했습니다');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name.replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 60)}.png`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
