// 화면에 그리기 전 자료 검사. 잘못된 숫자를 그리느니 그 사실을 알린다.
//
// 처리 원칙
// - 구조가 깨지면(분야·기간·AI 목록이 없음) 화면 전체를 멈춘다 (fatal).
// - AI 한 곳의 자료가 이상하면 그 AI만 뺀다 (error).
// - 도메인 한 건이 이상하면 그 도메인만 뺀다 (warn).
// - 자료끼리 맞지 않지만 값 자체는 쓸 수 있으면 표시는 하되 알린다 (warn).
//
// 규칙의 근거 (GenRank API 문서의 /categories/{key}/citations 정의)
// - asked: 물은 칸 수 / answers: 그중 AI 답변이 있었던 칸 / cited_answers: 그중 출처를 1개 이상 인용한 답변
//   → answers ≤ asked, cited_answers ≤ answers 는 정의상 성립해야 한다 (어기면 error).
// - types[].by_model[].responses: 그 유형을 인용한 '서로 다른 답변 수'
//   → 그 유형을 인용한 답변은 출처를 인용한 답변이므로 responses ≤ cited_answers (어기면 error).
// - domains[]는 유형별 집계를 접기 전의 도메인이고 상위 limit개만 온다.
//   → 도메인 수치와 유형 수치가 어긋나는 것은 정의로 추론한 관계일 뿐 문서가 직접 보장하지 않으며,
//     분류 보정(originalType)으로도 생길 수 있다. 그래서 제외하지 않고 경고만 한다.
// - week_start: 'YYYY-MM-DD', 일요일 (문서 표기). 형식이 다르면 경고한다.
import { SOURCE_TYPES, SOURCE_TYPE_INFO, type SourceType } from '../domain/sourceTypes';
import { RULES, composition, sampleLevel, type SampleLevel } from '../domain/stats';
import type { AiObservation, CategoryDiet, DomainObservation, IndexDisplay } from './model';

/** 문제의 종류: 화면에서 묶어 보여 주고, 테스트에서 구분한다 */
export type IssueKind = 'structure' | 'missing' | 'range' | 'relation' | 'duplicate' | 'period' | 'coverage' | 'domain';
export const ISSUE_KIND_LABEL: Record<IssueKind, string> = {
  structure: '자료 형식',
  missing: '빠진 값',
  range: '범위 오류',
  relation: '수치 관계',
  duplicate: '중복',
  period: '기간',
  coverage: 'AI 표본',
  domain: '도메인 목록',
};

export interface Issue {
  /** error: 그 자료를 표시에서 뺐다 / warn: 표시는 하되 주의가 필요하다 */
  level: 'error' | 'warn';
  kind: IssueKind;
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
  /** 화면용 기간 문구 */
  period: string;
  /** 기간 비교용 값: week_start가 있으면 그것, 없으면 기간 문구 */
  periodKey: string;
  level: SampleLevel;
}

export interface CheckedDiet {
  fatal: false;
  diet: CategoryDiet;
  ais: CheckedAi[];
  domains: DomainObservation[];
  /** 도메인 목록 자체를 받았는지 (없으면 '목록 밖' 같은 판단을 하지 않는다) */
  domainsAvailable: boolean;
  issues: Issue[];
  /** AI끼리 나란히 비교해도 되는지 (같은 기간, 쓸 수 있는 AI 2곳 이상) */
  comparable: boolean;
  /** 구성비를 가진 AI가 있는지 */
  hasComposition: boolean;
  /** 분야 기간의 비교용 값 */
  periodKey: string;
}

export interface FatalDiet {
  fatal: true;
  issues: Issue[];
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isCount = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0;
const isType = (x: unknown): x is SourceType => typeof x === 'string' && (SOURCE_TYPES as readonly string[]).includes(x);
const HOST = /^(?=.{1,253}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;
const L = (t: SourceType) => SOURCE_TYPE_INFO[t].label;

/** GenRank week_start 형식: 실제 있는 날짜이고 일요일 */
export function isWeekStart(x: unknown): boolean {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
  const d = new Date(`${x}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === x && d.getUTCDay() === 0;
}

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
  const add = (level: Issue['level'], kind: IssueKind, code: string, message: string, model?: string) => issues.push({ level, kind, code, message, ...(model ? { model } : {}) });
  const fatal = (message: string): FatalDiet => ({ fatal: true, issues: [...issues, { level: 'error', kind: 'structure', code: 'structure', message }] });

  // ---------- 구조 (없으면 화면을 그릴 수 없다) ----------
  if (!isObj(input)) return fatal('자료 형식이 올바르지 않습니다.');
  if (!isObj(input.category)) return fatal('분야 정보가 없습니다.');
  const missingCat = (['key', 'name'] as const).filter((f) => typeof (input.category as Record<string, unknown>)[f] !== 'string' || !(input.category as Record<string, unknown>)[f]);
  if (missingCat.length) return fatal(`분야 정보에 ${missingCat.join(', ')} 값이 없습니다.`);
  if (typeof input.period !== 'string' || !input.period) return fatal('분석 기간이 없습니다.');
  if (!Array.isArray(input.ais)) return fatal('AI별 자료 목록이 없습니다.');
  const diet = input as unknown as CategoryDiet;

  // ---------- 기간 형식 ----------
  let catKey = diet.period;
  if (diet.weekStart !== undefined) {
    if (isWeekStart(diet.weekStart)) catKey = diet.weekStart;
    else add('warn', 'period', 'week-format', `주 시작일(${String(diet.weekStart)})이 GenRank 형식(일요일, YYYY-MM-DD)이 아닙니다. 기간 문구로 비교합니다.`);
  }

  // ---------- AI별 ----------
  const seen = new Set<string>();
  const ais: CheckedAi[] = [];
  for (const raw of input.ais as unknown[]) {
    if (!isObj(raw) || !isObj(raw.model) || typeof raw.model.id !== 'string' || !raw.model.id || typeof raw.model.name !== 'string') {
      add('error', 'missing', 'ai-shape', 'AI 이름이나 id가 없는 자료 1건을 뺐습니다.');
      continue;
    }
    const obs = raw as unknown as AiObservation;
    const id = obs.model.id;
    const name = obs.model.name || id;
    if (seen.has(id)) {
      add('error', 'duplicate', 'duplicate-ai', `${name}: 같은 AI 자료가 두 번 들어와 뒤의 것을 뺐습니다.`, id);
      continue;
    }
    seen.add(id);

    let period = typeof obs.period === 'string' && obs.period ? obs.period : diet.period;
    let periodKey = typeof obs.period === 'string' && obs.period ? obs.period : catKey;
    if (obs.weekStart !== undefined) {
      if (isWeekStart(obs.weekStart)) {
        periodKey = obs.weekStart;
        if (!(typeof obs.period === 'string' && obs.period)) period = `${obs.weekStart} 주`;
      } else add('warn', 'period', 'week-format', `${name}: 주 시작일(${String(obs.weekStart)}) 형식이 올바르지 않습니다.`, id);
    }
    const emptyPresence = Object.fromEntries(SOURCE_TYPES.map((t) => [t, null])) as Record<SourceType, number | null>;
    const bad = (kind: IssueKind, code: string, message: string): CheckedAi => {
      add('error', kind, code, `${name}: ${message} 이 AI는 표시하지 않습니다.`, id);
      return { obs, status: 'invalid', presence: emptyPresence, shares: null, index: null, period, periodKey, level: 'none' };
    };

    const { answers, citedAnswers } = obs;
    const asked = obs.asked ?? null;
    const missing = (['answers', 'citedAnswers'] as const).filter((f) => obs[f] === undefined || obs[f] === null);
    if (missing.length) {
      ais.push(bad('missing', 'sample-missing', `${missing.map((f) => (f === 'answers' ? '답변 수' : '인용한 답변 수')).join('와 ')}가 없습니다.`));
      continue;
    }
    if (!isCount(answers) || !isCount(citedAnswers) || (asked !== null && !isCount(asked))) {
      ais.push(bad('range', 'sample-range', '표본 수가 0 이상의 정수가 아닙니다(음수·소수·문자).'));
      continue;
    }
    if (citedAnswers > answers) {
      ais.push(bad('relation', 'cited-gt-answers', `인용한 답변(${citedAnswers})이 전체 답변(${answers})보다 많습니다.`));
      continue;
    }
    if (asked !== null && answers > asked) {
      ais.push(bad('relation', 'answers-gt-asked', `답변(${answers})이 물은 질문 칸(${asked})보다 많습니다.`));
      continue;
    }
    if (answers === 0) {
      ais.push({ obs, status: 'no-answers', presence: emptyPresence, shares: null, index: null, period, periodKey, level: 'none' });
      continue;
    }
    if (!isObj(obs.presence)) {
      ais.push(bad('missing', 'presence-missing', '유형별 등장 자료가 없습니다.'));
      continue;
    }
    const presence = { ...emptyPresence };
    const missingTypes: SourceType[] = [];
    const badRange: SourceType[] = [];
    const overCited: SourceType[] = [];
    for (const t of SOURCE_TYPES) {
      const v = (obs.presence as Record<string, unknown>)[t];
      if (v === undefined || v === null) missingTypes.push(t);
      else if (!isCount(v)) badRange.push(t);
      else if (v > citedAnswers) overCited.push(t);
      else presence[t] = v;
    }
    if (badRange.length) {
      ais.push(bad('range', 'presence-range', `${badRange.map(L).join(', ')} 등장 수가 0 이상의 정수가 아닙니다.`));
      continue;
    }
    if (overCited.length) {
      ais.push(bad('relation', 'presence-gt-cited', `${overCited.map(L).join(', ')} 등장 답변이 출처를 인용한 답변(${citedAnswers})보다 많습니다.`));
      continue;
    }
    if (missingTypes.length)
      add('warn', 'missing', 'missing-type', `${name}: ${missingTypes.map(L).join(', ')} 자료가 빠져 있어 0이 아니라 '자료 없음'으로 표시합니다.`, id);

    // 구성비 (있을 때만)
    let shares: Record<SourceType, number> | null = null;
    let index: IndexDisplay | null = null;
    if (obs.citations) {
      const cits = obs.citations as Record<string, unknown>;
      if (SOURCE_TYPES.every((t) => isCount(cits[t]))) {
        shares = composition(obs.citations);
        if (shares && obs.index) index = checkIndex(obs.index);
      } else add('warn', 'range', 'citations-invalid', `${name}: 유형별 인용 수가 올바르지 않아 구성비를 표시하지 않습니다.`, id);
    }
    ais.push({ obs, status: 'ok', presence, shares, index, period, periodKey, level: sampleLevel(answers) });
  }

  const usable = ais.filter((a) => a.status === 'ok');
  if (!usable.length) return { fatal: true, issues: [...issues, { level: 'error', kind: 'coverage', code: 'no-usable', message: '보여 줄 수 있는 AI 자료가 없습니다.' }] };

  // ---------- AI 표본 범위 ----------
  for (const a of ais.filter((x) => x.status === 'no-answers')) add('warn', 'coverage', 'no-answers', `${a.obs.model.name}: 이 분야에서 답한 기록이 없습니다.`, a.obs.model.id);
  if (Array.isArray(diet.panel)) {
    const panelIds = new Set(diet.panel.filter((m) => isObj(m) && typeof m.id === 'string').map((m) => m.id));
    const absent = diet.panel.filter((m) => !seen.has(m.id)).map((m) => m.name || m.id);
    if (absent.length) add('warn', 'coverage', 'ai-missing', `이 주에 측정한 AI 중 ${absent.join(', ')}의 자료가 없습니다.`);
    const extra = [...seen].filter((x) => !panelIds.has(x));
    if (extra.length) add('warn', 'coverage', 'ai-unknown', `측정 AI 목록에 없는 자료가 있습니다(${extra.join(', ')}).`);
  }

  const periods = new Set(usable.map((a) => a.periodKey));
  if (periods.size > 1) add('warn', 'period', 'period', `AI마다 분석 기간이 다릅니다(${[...new Set(usable.map((a) => a.period))].join(', ')}). 나란히 비교하지 않습니다.`);

  const counts = usable.map((a) => a.obs.answers);
  const [min, max] = [Math.min(...counts), Math.max(...counts)];
  if (usable.length > 1 && min < max * RULES.sampleGapRatio) {
    const small = usable.filter((a) => a.obs.answers < max * RULES.sampleGapRatio).map((a) => a.obs.model.name);
    add('warn', 'coverage', 'sample-gap', `AI별 답변 수 차이가 큽니다(${min}~${max}개). ${small.join(', ')}의 숫자는 더 크게 흔들릴 수 있습니다.`);
  }

  // ---------- 도메인 ----------
  const domains: DomainObservation[] = [];
  const domainsAvailable = Array.isArray(input.domains);
  if (domainsAvailable) {
    const byId = new Map(usable.map((a) => [a.obs.model.id, a]));
    const tally = { invalid: 0, duplicate: 0, unknownModel: new Set<string>(), sum: 0, overAnswers: 0, overPresence: 0 };
    const seenDomain = new Set<string>();
    for (const d of input.domains as unknown[]) {
      if (!(isObj(d) && typeof d.domain === 'string' && HOST.test(d.domain) && isType(d.type) && (d.originalType === undefined || isType(d.originalType)) && isCount(d.answers) && isObj(d.byModel) && Object.values(d.byModel).every(isCount))) {
        tally.invalid++;
        continue;
      }
      const host = d.domain.toLowerCase();
      if (seenDomain.has(host)) {
        tally.duplicate++;
        continue;
      }
      seenDomain.add(host);
      const dom = d as unknown as DomainObservation;
      const vals = Object.entries(dom.byModel);
      // 서로 다른 답변 수는 AI별 수의 합보다 클 수 없고, 가장 큰 AI의 수보다 작을 수 없다
      const sum = vals.reduce((s, [, v]) => s + v, 0);
      const top = vals.reduce((m, [, v]) => Math.max(m, v), 0);
      if (dom.answers > sum || dom.answers < top) tally.sum++;
      const apiType = dom.originalType ?? dom.type;
      for (const [m, v] of vals) {
        const a = byId.get(m);
        if (!a) {
          if (!seen.has(m)) tally.unknownModel.add(m);
          continue;
        }
        if (v > a.obs.answers) tally.overAnswers++;
        const p = a.presence[apiType];
        if (p !== null && v > p) tally.overPresence++;
      }
      domains.push(dom);
    }
    if (tally.invalid) add('warn', 'domain', 'domain-invalid', `형식이 맞지 않는 도메인 ${tally.invalid}건을 목록에서 뺐습니다(주소·유형·수치).`);
    if (tally.duplicate) add('warn', 'duplicate', 'domain-duplicate', `같은 도메인이 겹쳐 들어온 ${tally.duplicate}건을 뺐습니다.`);
    if (tally.unknownModel.size) add('warn', 'domain', 'domain-model-unknown', `도메인 자료에 AI 목록에 없는 AI(${[...tally.unknownModel].join(', ')})가 있어 그 수치는 무시합니다.`);
    if (tally.sum) add('warn', 'relation', 'domain-sum', `도메인 ${tally.sum}건은 전체 인용 답변 수가 AI별 수와 맞지 않습니다. 표시는 하지만 수치를 확인해야 합니다.`);
    if (tally.overAnswers) add('warn', 'relation', 'domain-gt-answers', `도메인 수치 ${tally.overAnswers}건이 그 AI의 답변 수보다 많습니다.`);
    if (tally.overPresence) add('warn', 'relation', 'domain-gt-presence', `도메인 수치 ${tally.overPresence}건이 같은 유형의 등장 답변 수보다 많습니다. 유형 등장률과 도메인 목록이 서로 맞지 않습니다.`);
    domains.sort((a, b) => b.answers - a.answers || a.domain.localeCompare(b.domain));
  } else add('warn', 'domain', 'domains-missing', '이 분야의 도메인 목록이 없습니다.');

  return {
    fatal: false,
    diet,
    ais,
    domains,
    domainsAvailable,
    issues,
    comparable: periods.size === 1 && usable.length >= 2,
    hasComposition: usable.some((a) => a.shares !== null),
    periodKey: catKey,
  };
}

/** 화면용: 문제를 표시에서 뺀 것(error)과 주의할 것(warn)으로 나누고, 종류별로 묶는다 */
export function groupIssues(issues: Issue[]) {
  const pick = (level: Issue['level']) => {
    const m = new Map<IssueKind, Issue[]>();
    for (const i of issues.filter((x) => x.level === level)) m.set(i.kind, [...(m.get(i.kind) ?? []), i]);
    return [...m.entries()].map(([kind, list]) => ({ kind, label: ISSUE_KIND_LABEL[kind], list }));
  };
  return { excluded: pick('error'), caution: pick('warn') };
}
