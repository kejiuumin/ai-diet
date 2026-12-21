import { describe, expect, it } from 'vitest';
import { summarize, collectionText, PROFILE_RULES } from '../src/domain/profile';
import { SOURCE_TYPES, type SourceType } from '../src/domain/sourceTypes';
import type { AiProfile } from '../src/data/model';

const prof = (ps: Partial<Record<SourceType, [number, number, number, number]>>): AiProfile => ({
  id: 'x', name: 'X', apiName: 'X', provider: 'P', collection: 'api', webSearch: true, effectiveFrom: '',
  scope: { categories: 100, note: '' }, asked: 1000, answers: 1000, citedAnswers: 900,
  noCite: { k: 100, n: 1000, p: 0.1, lo: 0.09, hi: 0.11 },
  types: Object.fromEntries(SOURCE_TYPES.map((t) => {
    const [p, hi, higher, lower] = ps[t] ?? [0.1, 0.12, 40, 40];
    return [t, { k: p * 1000, n: 1000, p, lo: p - 0.01, hi, vsOthers: { higher, lower, equal: 100 - higher - lower, of: 100 } }];
  })) as AiProfile['types'],
});

describe('AI 성향 요약', () => {
  it('20% 이상만 자주 인용, 기타는 빼고, 높은 순 최대 3개', () => {
    const s = summarize(prof({ portal: [0.8, 0.82, 90, 5], social: [0.3, 0.32, 50, 30], other: [0.9, 0.92, 50, 50], media: [0.25, 0.27, 40, 40], shopping: [0.21, 0.23, 40, 40] }));
    expect(s.main.map((x) => x.type)).toEqual(['portal', 'social', 'media']);
    expect(s.other.p).toBe(0.9);
  });
  it('20%를 넘는 유형이 없으면 main은 비고, top으로 많은 순 2개를 준다 ("고르게"라고 말하지 않는다)', () => {
    const s = summarize(prof({ public: [0.18, 0.2, 60, 10], shopping: [0.14, 0.16, 40, 40] }));
    expect(s.main).toEqual([]);
    expect(s.top.map((x) => x.type)).toEqual(['public', 'shopping']);
  });
  it(`분야 ${PROFILE_RULES.consistent * 100}% 이상에서 같은 방향일 때만 '꾸준히 많이/적게'`, () => {
    const s = summarize(prof({ portal: [0.8, 0.82, 80, 10], social: [0.01, 0.02, 2, 79] }));
    expect(s.more.map((x) => x.type)).toEqual(['portal']);
    expect(s.less).toEqual([]);
  });
  it('거의 없음은 90% 범위 상한이 5% 미만일 때만', () => {
    const s = summarize(prof({ community: [0.003, 0.006, 1, 90], reference: [0.04, 0.051, 10, 60] }));
    expect(s.rare.map((x) => x.type)).toEqual(['community']);
  });
  it('수집 방식을 사람이 읽는 말로', () => {
    expect(collectionText('serp')).toContain('검색 결과');
    expect(collectionText('api')).toContain('웹 검색');
  });
});

import { affinity } from '../src/domain/profile';
import { profiles as mkProfiles } from './fixtures';
describe('출처 성향이 가까운 AI', () => {
  const ps = mkProfiles([
    { id: 'a', p: { public: 500, social: 100 } },
    { id: 'b', p: { public: 100, social: 600 } },
  ]).profiles;
  it('원하는 유형은 더하고 줄일 유형은 빼서 순서를 정한다', () => {
    expect(affinity(ps, ['public'], ['social']).map((x) => x.id)).toEqual(['a', 'b']);
    expect(affinity(ps, ['social'], []).map((x) => x.id)).toEqual(['b', 'a']);
    expect(affinity(ps, ['public'], ['social'])[0].score).toBeCloseTo(0.4);
  });
  it('아무 유형도 고르지 않으면 순서를 매기지 않는다', () => {
    expect(affinity(ps, [], [])).toEqual([]);
  });
});
