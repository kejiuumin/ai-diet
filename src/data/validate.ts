// 화면에 그리기 전 자료 검사. 잘못된 숫자를 그리느니 그 사실을 알린다.
// 규칙: 구조가 깨지면 화면 전체를 멈추고(fatal), AI 한 곳의 자료가 이상하면 그 AI만 뺀다.
import { SOURCE_TYPES, type SourceType } from '../domain/sourceTypes';
import { RULES, composition, sampleLevel, type SampleLevel } from '../domain/stats';
import type { AiObservation, CategoryDiet, DomainObservation, IndexDisplay } from './model';

export interface Issue {
  level: 'error' | 'warn';
  code: string;
  message: string;
  model?: string;
}

export type AiStatus = 'ok' | 'no-answers' | 'invalid';

export interface CheckedAi {
  obs: AiObservation;
  status: AiStatus;
  /** 유형별 등장 답변 수. 자료가 빠진 유형은 null (0과 다르다) */
  presence: Record<SourceType, number | null>;
  /** 구성비 (질문 단위 자료가 있고 검사를 통과했을 때만) */
  shares: Record<SourceType, number> | null;
  index: IndexDisplay | null;
  period: string;
  level: SampleLevel;
}

export interface CheckedDiet {
  fatal: false;
  diet: CategoryDiet;
  ais: CheckedAi[];
  domains: DomainObservation[];
  issues: Issue[];
  /** AI끼리 나란히 비교해도 되는지 (같은 기간, 쓸 수 있는 AI 2곳 이상) */
  comparable: boolean;
  /** 구성비를 가진 AI가 있는지 */
  hasComposition: boolean;
}

export interface FatalDiet {
  fatal: true;
  issues: Issue[];
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isCount = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0;
const isType = (x: unknown): x is SourceType => typeof x === 'string' && (SOURCE_TYPES as readonly string[]).includes(x);
const HOST = /^(?=.{1,253}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;

function checkIndex(x: unknown): IndexDisplay | null {
  if (!isObj(x)) return null;
  const inRange = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100;
  if (x.state === 'hidden' && typeof x.reason === 'string') return { state: 'hidden', reason: x.reason };
  if (x.state === 'shown' && inRange(x.value)) return { state: 'shown', value: x.value as number };
  if (x.state === 'reference' && inRange(x.value) && inRange(x.low) && inRange(x.high) && (x.low as number) <= (x.value as number) && (x.value as number) <= (x.high as number))
    return { state: 'reference', value: x.value as number, low: x.low as number, high: x.high as number };
  return { state: 'hidden', reason: '지수 자료 오류' };
}

export function checkDiet(input: unknown): CheckedDiet | FatalDiet {
  const issues: Issue[] = [];
  const fatal = (message: string): FatalDiet => ({ fatal: true, issues: [...issues, { level: 'error', code: 'structure', message }] });
  if (!isObj(input)) return fatal('자료 형식이 올바르지 않습니다.');
  if (!isObj(input.category) || typeof input.category.name !== 'string') return fatal('분야 정보가 없습니다.');
  if (typeof input.period !== 'string' || !input.period) return fatal('분석 기간이 없습니다.');
  if (!Array.isArray(input.ais)) return fatal('AI별 자료 목록이 없습니다.');
  const diet = input as unknown as CategoryDiet;

  const seen = new Set<string>();
  const ais: CheckedAi[] = [];
  for (const raw of input.ais as unknown[]) {
    if (!isObj(raw) || !isObj(raw.model) || typeof raw.model.id !== 'string' || typeof raw.model.name !== 'string') {
      issues.push({ level: 'error', code: 'ai-shape', message: '형식이 맞지 않는 AI 자료 1건을 뺐습니다.' });
      continue;
    }
    const obs = raw as unknown as AiObservation;
    const name = obs.model.name;
    if (seen.has(obs.model.id)) {
      issues.push({ level: 'error', code: 'duplicate', model: obs.model.id, message: `${name}: 같은 AI 자료가 두 번 들어와 뒤의 것을 뺐습니다.` });
      continue;
    }
    seen.add(obs.model.id);
    const period = typeof obs.period === 'string' && obs.period ? obs.period : diet.period;
    const emptyPresence = Object.fromEntries(SOURCE_TYPES.map((t) => [t, null])) as Record<SourceType, number | null>;
    const bad = (message: string): CheckedAi => {
      issues.push({ level: 'error', code: 'ai-invalid', model: obs.model.id, message: `${name}: ${message} 이 AI는 표시하지 않습니다.` });
      return { obs, status: 'invalid', presence: emptyPresence, shares: null, index: null, period, level: 'none' };
    };

    const { answers, citedAnswers } = obs;
    const asked = obs.asked ?? null;
    if (!isCount(answers) || !isCount(citedAnswers) || citedAnswers > answers || (asked !== null && (!isCount(asked) || answers > asked))) {
      ais.push(bad('표본 수가 맞지 않습니다(음수·소수이거나 인용한 답변이 전체 답변보다 많음).'));
      continue;
    }
    if (answers === 0) {
      ais.push({ obs, status: 'no-answers', presence: emptyPresence, shares: null, index: null, period, level: 'none' });
      continue;
    }
    if (!isObj(obs.presence)) {
      ais.push(bad('유형별 등장 자료가 없습니다.'));
      continue;
    }
    const presence = { ...emptyPresence };
    let broken = false;
    const missing: SourceType[] = [];
    for (const t of SOURCE_TYPES) {
      const v = (obs.presence as Record<string, unknown>)[t];
      if (v === undefined || v === null) missing.push(t);
      else if (!isCount(v) || v > citedAnswers) broken = true;
      else presence[t] = v;
    }
    if (broken) {
      ais.push(bad('유형별 등장 답변 수가 인용한 답변 수보다 많거나 올바른 수가 아닙니다.'));
      continue;
    }
    if (missing.length)
      issues.push({ level: 'warn', code: 'missing-type', model: obs.model.id, message: `${name}: 유형 ${missing.length}개의 자료가 빠져 있어 '자료 없음'으로 표시합니다.` });

    // 구성비 (있을 때만)
    let shares: Record<SourceType, number> | null = null;
    let index: IndexDisplay | null = null;
    if (obs.citations) {
      const cits = obs.citations as Record<string, unknown>;
      if (SOURCE_TYPES.every((t) => isCount(cits[t]))) {
        shares = composition(obs.citations);
        if (shares && obs.index) index = checkIndex(obs.index);
      } else issues.push({ level: 'warn', code: 'citations-invalid', model: obs.model.id, message: `${name}: 유형별 인용 수가 올바르지 않아 구성비를 표시하지 않습니다.` });
    }
    ais.push({ obs, status: 'ok', presence, shares, index, period, level: sampleLevel(answers) });
  }

  const usable = ais.filter((a) => a.status === 'ok');
  if (!usable.length) return { fatal: true, issues: [...issues, { level: 'error', code: 'no-usable', message: '보여 줄 수 있는 AI 자료가 없습니다.' }] };

  for (const a of ais.filter((x) => x.status === 'no-answers'))
    issues.push({ level: 'warn', code: 'no-answers', model: a.obs.model.id, message: `${a.obs.model.name}: 이 분야에서 답한 기록이 없습니다.` });

  const periods = new Set(usable.map((a) => a.period));
  if (periods.size > 1) issues.push({ level: 'warn', code: 'period', message: `AI마다 분석 기간이 다릅니다(${[...periods].join(', ')}). 나란히 비교하지 않습니다.` });

  const counts = usable.map((a) => a.obs.answers);
  const [min, max] = [Math.min(...counts), Math.max(...counts)];
  if (usable.length > 1 && min < max * RULES.sampleGapRatio) {
    const small = usable.filter((a) => a.obs.answers < max * RULES.sampleGapRatio).map((a) => a.obs.model.name);
    issues.push({ level: 'warn', code: 'sample-gap', message: `AI별 답변 수 차이가 큽니다(${min}~${max}개). ${small.join(', ')}의 숫자는 더 크게 흔들릴 수 있습니다.` });
  }

  // 도메인: 형식이 맞는 것만. 없으면 빈 목록
  let domains: DomainObservation[] = [];
  if (Array.isArray(input.domains)) {
    let dropped = 0;
    for (const d of input.domains as unknown[]) {
      if (isObj(d) && typeof d.domain === 'string' && HOST.test(d.domain) && isType(d.type) && isCount(d.answers) && isObj(d.byModel) && Object.values(d.byModel).every(isCount))
        domains.push(d as unknown as DomainObservation);
      else dropped++;
    }
    if (dropped) issues.push({ level: 'warn', code: 'domain-invalid', message: `형식이 맞지 않는 도메인 ${dropped}건을 목록에서 뺐습니다.` });
    domains = domains.sort((a, b) => b.answers - a.answers);
  } else issues.push({ level: 'warn', code: 'domains-missing', message: '이 분야의 도메인 목록이 없습니다.' });

  return {
    fatal: false,
    diet,
    ais,
    domains,
    issues,
    comparable: periods.size === 1 && usable.length >= 2,
    hasComposition: usable.some((a) => a.shares !== null),
  };
}
