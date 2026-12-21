import { describe, expect, it } from 'vitest';
import { fitLines, sampleRange } from '../src/components/cardText';

const m = (s: string) => [...s].length * 10; // 글자 하나 = 10px

describe('카드 글자 맞추기', () => {
  it('폭에 맞춰 줄을 나눈다', () => expect(fitLines('가나다라마바', 30, 3, m)).toEqual(['가나다', '라마바']));
  it('줄 수를 넘으면 마지막 줄을 …로 줄인다', () => {
    const out = fitLines('아주아주아주아주긴분야이름입니다', 40, 2, m);
    expect(out).toHaveLength(2);
    expect(out[1].endsWith('…')).toBe(true);
    expect(m(out[1])).toBeLessThanOrEqual(40);
  });
  it('표본 범위 문구', () => {
    expect(sampleRange([12, 118, 40])).toBe('AI별 답변 12~118개');
    expect(sampleRange([5, 5])).toBe('AI별 답변 5개');
    expect(sampleRange([])).toBe('표본 없음');
  });
});
