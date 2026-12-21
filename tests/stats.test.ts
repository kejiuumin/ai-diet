import { describe, expect, it } from 'vitest';
import { categoryLevel, composition, dietIndex, overlaps, rate, sampleLevel, tierOf } from '../src/domain/stats';
import { SOURCE_TYPES } from '../src/domain/sourceTypes';

describe('등장률과 90% 구간', () => {
  it('Wilson 구간은 관측값을 감싸고 0~1 안에 있다', () => {
    const r = rate(66, 75)!;
    expect(r.p).toBeCloseTo(0.88, 2);
    expect(r.low).toBeLessThan(r.p);
    expect(r.high).toBeGreaterThan(r.p);
    expect(Math.round(r.low * 1000)).toBe(805); // 0.805 (손계산 값과 일치)
  });
  it('0건이면 하한 0, 상한은 표본이 커질수록 줄어든다', () => {
    expect(rate(0, 30)!.low).toBe(0);
    expect(rate(0, 30)!.high).toBeCloseTo(0.083, 2);
    expect(rate(0, 80)!.high).toBeCloseTo(0.033, 2);
  });
  it('잘못된 입력은 null', () => {
    expect(rate(1, 0)).toBeNull();
    expect(rate(5, 3)).toBeNull();
    expect(rate(-1, 3)).toBeNull();
  });
});

describe('표본 수준과 등급', () => {
  it('30/80 기준', () => {
    expect([0, 29, 30, 79, 80].map(sampleLevel)).toEqual(['none', 'insufficient', 'limited', 'limited', 'sufficient']);
  });
  it('구간이 한 등급에 다 들어갈 때만 판정한다', () => {
    expect(tierOf(rate(66, 75))).toBe('high');
    expect(tierOf(rate(0, 75))).toBe('near-zero');
    expect(tierOf(rate(5, 75))).toBe('low');
    expect(tierOf(rate(16, 75))).toBe('uncertain'); // 21% [15~30]: 걸침
    expect(tierOf(rate(4, 8))).toBe('insufficient');
    expect(tierOf(null)).toBe('none');
  });
  it('0건이라도 표본이 30개 언저리면 거의 없음이라고 하지 않는다', () => {
    expect(tierOf(rate(0, 30))).toBe('low');
  });
  it('구간 겹침', () => {
    expect(overlaps(rate(75, 75)!, rate(0, 75)!)).toBe(false);
    expect(overlaps(rate(40, 75)!, rate(45, 75)!)).toBe(true);
  });
  it('분야 표본 수준', () => {
    expect(categoryLevel(null)).toBe('none');
    expect(categoryLevel({ min: 90, max: 120, models: 6 })).toBe('sufficient');
    expect(categoryLevel({ min: 10, max: 40, models: 6 })).toBe('limited');
    expect(categoryLevel({ min: 5, max: 20, models: 6 })).toBe('insufficient');
  });
});

describe('구성비와 편식 지수', () => {
  it('구성비는 합 1, 인용이 없으면 null', () => {
    const s = composition({ portal: 3, directory: 1 })!;
    expect(s.portal).toBe(0.75);
    expect(SOURCE_TYPES.reduce((a, t) => a + s[t], 0)).toBeCloseTo(1);
    expect(composition({})).toBeNull();
  });
  it('편식 지수: 한 유형만이면 100, 고르게 나누면 0', () => {
    expect(dietIndex(composition({ portal: 5 })!)).toBe(100);
    expect(dietIndex(Object.fromEntries(SOURCE_TYPES.map((t) => [t, 1 / 9])) as never)).toBe(0);
  });
});
