import { describe, expect, it } from 'vitest';
import { checkDiet, type CheckedDiet } from '../src/data/validate';
import { readDiet } from '../src/domain/insights';
import { demoProvider } from '../src/data/demo';
import { ai, diet, dom } from './fixtures';

const checked = (d: ReturnType<typeof diet>) => checkDiet(d) as CheckedDiet;

describe('읽는 법 문장', () => {
  it('구간이 겹치지 않을 때만 AI 간 차이를 말한다', () => {
    const far = readDiet(checked(diet([ai('a', 80, { portal: 78 }), ai('b', 80, { portal: 2 })])));
    expect(far.find((x) => x.kind === 'diff')!.text).toContain('뚜렷한 차이');
    const near = readDiet(checked(diet([ai('a', 80, { portal: 40 }), ai('b', 80, { portal: 44 })])));
    expect(near.find((x) => x.kind === 'diff')!.text).toContain('말하지 않아요');
  });
  it('모든 AI가 표본 부족이면 판단하지 않는다고 먼저 말한다', () => {
    const r = readDiet(checked(diet([ai('a', 10, { portal: 9 }), ai('b', 10)])));
    expect(r[0].kind).toBe('limit');
    expect(r.some((x) => x.kind === 'top' || x.kind === 'diff')).toBe(false);
  });
  it('공통·고유 도메인 수를 센다', () => {
    const r = readDiet(checked(diet([ai('a'), ai('b')], [dom('x.example', 'portal', { a: 2, b: 1 }), dom('y.example', 'media', { a: 1 })])));
    expect(r.find((x) => x.kind === 'domains')!.text).toContain('1개는 AI 2곳 이상');
  });
});

describe('DEMO 데이터 정직성', () => {
  it('모든 DEMO 분야는 "(예시)"가 붙고, 식단은 검사를 통과하며, 도메인은 .example뿐이다', async () => {
    expect(demoProvider.isDemo).toBe(true);
    const cats = await demoProvider.loadCategories();
    for (const c of cats) {
      expect(c.name).toContain('(예시)');
      const d = await demoProvider.loadDiet(c.key);
      if (!d) {
        expect(c.sample).toBeNull();
        continue;
      }
      const r = checkDiet(d);
      expect(r.fatal).toBe(false);
      if (r.fatal) continue;
      expect(d.period).toContain('DEMO');
      expect(r.domains.every((x) => x.domain.endsWith('.example'))).toBe(true);
      expect(r.issues.filter((i) => i.level === 'error')).toEqual([]);
      // 정상 DEMO 분야에서는 수치 관계 경고도 없어야 한다 (경고는 시험 사례에서만)
      expect(r.issues.filter((i) => i.kind === 'relation' || i.kind === 'duplicate')).toEqual([]);
      // 목록의 표본 요약은 식단과 같은 계산에서 나온다
      const counts = r.ais.filter((a) => a.status === 'ok').map((a) => a.obs.answers);
      expect(c.sample).toEqual({ min: Math.min(...counts), max: Math.max(...counts), models: counts.length });
    }
  });
  it('검증 시험 사례는 의도한 상태를 만든다', async () => {
    const edge = checkDiet(await demoProvider.loadDiet('demo-case-edge'));
    expect(edge.fatal).toBe(false);
    if (!edge.fatal) expect(edge.ais.map((a) => a.status)).toEqual(['ok', 'no-answers', 'invalid', 'ok', 'ok', 'ok']);
    expect(checkDiet(await demoProvider.loadDiet('demo-case-broken')).fatal).toBe(true);
    await expect(demoProvider.loadDiet('demo-case-error')).rejects.toThrow();
  });
});
