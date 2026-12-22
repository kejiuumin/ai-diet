// 답변 성분표: 사용자가 붙여 넣은 AI 답변에서 링크를 뽑아, 사이트마다 GenRank.com 출처 유형을 붙이고,
// 같은 AI의 평소 관측(그 분야 또는 AI 전체 성향)과 나란히 보여 준다.
// 원칙: 답의 정확성·품질은 판단하지 않는다. 모르는 사이트는 '목록에 없음'으로 두고 짐작하지 않는다
// (정부 주소 .go.kr처럼 규칙이 분명한 경우만 '주소 규칙'으로 따로 표시).
// 붙여 넣은 글은 이 브라우저 안에서만 다룬다 (저장·전송 없음).
import type { AiObservation, AiProfile } from '../data/model';
import { SOURCE_TYPES, SOURCE_TYPE_INFO, type SourceType } from './sourceTypes';
import { RULES } from './stats';

export interface DomainTypes {
  source: string;
  weekStart: string;
  count: number;
  types: Partial<Record<SourceType, string[]>>;
}

export type DomainIndex = Map<string, SourceType>;
export const indexDomains = (d: DomainTypes): DomainIndex => {
  const m: DomainIndex = new Map();
  for (const t of SOURCE_TYPES) for (const host of d.types[t] ?? []) m.set(host, t);
  return m;
};

/** 파일 확장자처럼 보이는 끝자리: 'image.png', 'Node.js' 같은 낱말을 사이트로 잘못 뽑지 않게 */
const NOT_TLD = new Set(
  'png jpg jpeg gif webp svg bmp ico pdf html htm php asp aspx jsp js mjs ts tsx jsx css scss json xml yml yaml md txt csv tsv doc docx xls xlsx ppt pptx hwp hwpx zip rar gz tar mp3 mp4 mov avi wav py java rb go rs cpp exe dmg apk ipa sh bat log ini cfg'.split(' '),
);

const URL_RE = /https?:\/\/[^\s<>"'`()[\]{}|\\^]+/gi;
// 주소 없이 쓴 사이트 이름(blog.naver.com/...)도 잡는다. 이메일(@ 뒤)은 뺀다.
const BARE_RE = /(?<![@\w.-])((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24})(?![\w-])/gi;

export function normalizeHost(h: string): string | null {
  let host = h.toLowerCase().replace(/\.+$/, '');
  if (!/^[a-z0-9.-]+$/.test(host) || !host.includes('.')) return null;
  host = host.replace(/^www\d*\./, '');
  const tld = host.slice(host.lastIndexOf('.') + 1);
  if (!/^[a-z]{2,24}$/.test(tld)) return null;
  return host;
}

/** 글 속 사이트 목록과 나온 횟수 (처음 나온 순서) */
export function extractHosts(text: string): { host: string; count: number }[] {
  const seen = new Map<string, number>();
  const add = (h: string | null) => h && seen.set(h, (seen.get(h) ?? 0) + 1);
  const rest = text.replace(URL_RE, (u) => {
    try {
      add(normalizeHost(new URL(u.replace(/[.,;:!?]+$/, '')).hostname));
    } catch {
      /* 주소 모양이 깨진 것은 건너뜀 */
    }
    return ' ';
  });
  for (const m of rest.matchAll(BARE_RE)) {
    const h = m[1];
    const tld = h.slice(h.lastIndexOf('.') + 1).toLowerCase();
    // 주소 없이 쓴 이름은 확장자처럼 보이거나 숫자만 있는 것을 뺀다
    if (NOT_TLD.has(tld) || /^\d+(\.\d+)+$/.test(h)) continue;
    add(normalizeHost(h));
  }
  return [...seen].map(([host, count]) => ({ host, count }));
}

export type Via = 'genrank' | 'rule' | 'none';
export interface FoundSite {
  host: string;
  count: number;
  /** 표에서 찾은 이름 (m.blog.naver.com → blog.naver.com처럼 줄여서 찾았으면 그 이름) */
  matched: string | null;
  type: SourceType | null;
  via: Via;
}

const PUBLIC_RULE = /(^|\.)(go\.kr|gov\.kr|mil\.kr|gov)$/;

export function classifyHost(host: string, index: DomainIndex): Omit<FoundSite, 'count'> {
  const labels = host.split('.');
  for (let i = 0; i <= labels.length - 2; i++) {
    const h = labels.slice(i).join('.');
    const t = index.get(h);
    if (t) return { host, matched: h, type: t, via: 'genrank' };
  }
  if (PUBLIC_RULE.test(host)) return { host, matched: null, type: 'public', via: 'rule' };
  return { host, matched: null, type: null, via: 'none' };
}

export interface AnswerCheck {
  sites: FoundSite[];
  /** 유형별 사이트 수 */
  byType: Record<SourceType, number>;
  unknown: number;
  links: number;
}

export function checkAnswer(text: string, index: DomainIndex): AnswerCheck {
  // m.blog.naver.com과 blog.naver.com처럼 표에서 같은 사이트로 찾은 주소는 한 곳으로 센다
  const merged = new Map<string, FoundSite>();
  for (const { host, count } of extractHosts(text)) {
    const c = classifyHost(host, index);
    const k = c.matched ?? host;
    const prev = merged.get(k);
    if (prev) prev.count += count;
    else merged.set(k, { ...c, host: k, count });
  }
  const sites = [...merged.values()];
  const byType = Object.fromEntries(SOURCE_TYPES.map((t) => [t, 0])) as Record<SourceType, number>;
  for (const s of sites) if (s.type) byType[s.type]++;
  return { sites, byType, unknown: sites.filter((s) => !s.type).length, links: sites.reduce((a, s) => a + s.count, 0) };
}

// ---------- 평소 관측과 나란히 ----------

export type BaselineLevel = 'category' | 'global';
export interface Baseline {
  level: BaselineLevel;
  /** 근거 이름: 분야 이름 또는 'AI 전체 성향' */
  name: string;
  answers: number;
  p: Record<SourceType, number>;
}

/** 그 분야에서 이 AI 답변이 기준(30개) 이상이면 분야 값, 아니면 AI 전체 성향 */
export function baselineFor(aiId: string, categoryName: string | null, obs: AiObservation | null, profile: AiProfile | null): Baseline | null {
  if (obs && obs.model.id === aiId && obs.answers >= RULES.sample.limited) {
    return { level: 'category', name: categoryName ?? '이 분야', answers: obs.answers, p: Object.fromEntries(SOURCE_TYPES.map((t) => [t, obs.presence[t] / obs.answers])) as Record<SourceType, number> };
  }
  if (profile && profile.id === aiId) {
    return { level: 'global', name: 'AI 전체 성향', answers: profile.answers, p: Object.fromEntries(SOURCE_TYPES.map((t) => [t, profile.types[t].p])) as Record<SourceType, number> };
  }
  return null;
}

export const NOTE_RULES = { usual: 0.3, rare: 0.05 } as const;
export type CompareNote = 'usual-missing' | 'rare-present' | null;

/** 한 답변과 평소 비율을 나란히 둘 때 짚어 줄 점. 한 답변은 표본이 1개라 '다르다'고 단정하지 않는다 */
export function compareNote(present: boolean, p: number): CompareNote {
  if (!present && p >= NOTE_RULES.usual) return 'usual-missing';
  if (present && p < NOTE_RULES.rare) return 'rare-present';
  return null;
}

// ---------- 다시 물어보기 ----------

export function followUpPrompt(want: SourceType[], check: AnswerCheck): string {
  const lines: string[] = [];
  if (!check.sites.length) {
    lines.push('방금 답변의 근거가 된 출처를 알려 주세요.');
    lines.push('1. 주장마다 어느 출처에서 왔는지 원문 링크(URL)와 함께 표시해 주세요.');
    lines.push('2. 출처 없이 쓴 내용은 "출처 없음"이라고 따로 표시해 주세요.');
    lines.push('3. 실제로 확인할 수 있는 출처만 쓰고, 존재하지 않는 링크를 만들지 마세요.');
    return lines.join('\n');
  }
  const names = want.map((t) => SOURCE_TYPE_INFO[t].label);
  const missing = want.filter((t) => !check.byType[t]);
  const had = want.filter((t) => check.byType[t]);
  if (!want.length) {
    lines.push('방금 답변의 근거를 점검하고 싶어요. 같은 질문에 다시 답해 주세요.');
  } else if (missing.length === want.length) {
    lines.push(`방금 답변에는 ${names.join('·')} 출처가 없었어요. 같은 질문에 다시 답해 주세요.`);
  } else {
    lines.push(`방금 답변에서 ${missing.length ? `${missing.map((t) => SOURCE_TYPE_INFO[t].label).join('·')} 출처는 없었고, ` : ''}${had.map((t) => SOURCE_TYPE_INFO[t].label).join('·')} 출처는 더 보고 싶어요. 같은 질문에 다시 답해 주세요.`);
  }
  let n = 1;
  if (want.length) {
    lines.push(`${n++}. ${names.join('·')} 출처가 실제로 있는지 먼저 확인하고, 있으면 그 출처를 근거로 원문 링크(URL)와 함께 써 주세요.`);
    lines.push(`${n++}. 찾지 못했으면 지어내지 말고 "${names.join('·')} 출처를 찾지 못함"이라고 적어 주세요.`);
  }
  lines.push(`${n++}. 주장마다 어느 출처에서 왔는지 표시해 주세요.`);
  if (!want.length) lines.push(`${n++}. 실제로 확인할 수 있는 출처만 쓰고, 출처 없이 쓴 내용은 "출처 없음"이라고 표시해 주세요.`);
  lines.push(`${n++}. 광고·협찬 콘텐츠는 일반 정보와 구분해 주세요.`);
  return lines.join('\n');
}
