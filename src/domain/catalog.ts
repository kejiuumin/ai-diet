// 분야 목록 색인: 분야가 수백 개(GenRank 622개)여도 검색·탐색이 빠르도록 한 번만 계산해 둔다.
// - 경로(대분류 › 중분류 › 분야), 최상위 분야, 자식 목록, 표본 수준, 정규화한 검색 문자열
// - 검색: 정규화(NFKC·소문자·공백과 기호 제거) + 부분 일치 + 낱말 여러 개는 모두 포함 + 초성 검색(ㅋㅍ → 커피)
import type { CategoryNode } from '../data/model';
import { categoryLevel, type SampleLevel } from './stats';

export interface CatalogEntry {
  node: CategoryNode;
  /** 조상 이름 (대분류부터) */
  ancestors: string[];
  /** 화면용 경로: '대분류 › 중분류' (자기 자신 제외). 대분류면 '' */
  pathText: string;
  rootKey: string;
  level: SampleLevel;
  /** 검색용 */
  nName: string;
  nAll: string;
  initials: string;
}

export interface Catalog {
  entries: CatalogEntry[];
  byKey: Map<string, CatalogEntry>;
  roots: CatalogEntry[];
  children: Map<string, CatalogEntry[]>;
  levelCounts: Record<SampleLevel, number>;
}

const strip = (s: string) => s.toLowerCase().replace(/[\s·•›>/\\|()[\]{}'"`~!@#$%^&*_+=:;,.?-]+/g, '');
/** 검색 정규화: 전각·반각 통일, 소문자, 공백과 구분 기호 제거 */
export function normalize(s: string): string {
  return strip(s.normalize('NFKC'));
}

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
/** 한글 음절의 초성만 뽑는다 (한글이 아닌 글자는 그대로) */
export function initialsOf(s: string): string {
  let out = '';
  for (const ch of s) {
    const c = ch.charCodeAt(0) - 0xac00;
    out += c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : ch;
  }
  return out;
}
const isChoseongOnly = (s: string) => s.length > 0 && [...s].every((ch) => CHO.includes(ch));

export function buildCatalog(categories: CategoryNode[]): Catalog {
  const nodeByKey = new Map(categories.map((c) => [c.key, c]));
  const entries: CatalogEntry[] = [];
  const byKey = new Map<string, CatalogEntry>();
  const levelCounts = { sufficient: 0, limited: 0, insufficient: 0, none: 0 } as Record<SampleLevel, number>;
  for (const node of categories) {
    const ancestors: string[] = [];
    let rootKey = node.key;
    const guard = new Set([node.key]);
    for (let p = node.parent ? nodeByKey.get(node.parent) : undefined; p && !guard.has(p.key); p = p.parent ? nodeByKey.get(p.parent) : undefined) {
      guard.add(p.key);
      ancestors.unshift(p.name);
      rootKey = p.key;
    }
    const level = categoryLevel(node.sample);
    levelCounts[level]++;
    const nName = normalize(node.name);
    const e: CatalogEntry = {
      node,
      ancestors,
      pathText: ancestors.join(' › '),
      rootKey,
      level,
      nName,
      nAll: normalize([...ancestors, node.name, node.key].join(' ')),
      // 초성은 NFKC를 거치지 않는다 (NFKC는 호환 자모 ㅋ을 다른 문자로 바꾼다)
      initials: strip(initialsOf([...ancestors, node.name].join(''))),
    };
    entries.push(e);
    byKey.set(node.key, e);
  }
  const children = new Map<string, CatalogEntry[]>();
  for (const e of entries)
    if (e.node.parent && byKey.has(e.node.parent)) children.set(e.node.parent, [...(children.get(e.node.parent) ?? []), e]);
  const roots = entries.filter((e) => !e.node.parent || !byKey.has(e.node.parent));
  return { entries, byKey, roots, children, levelCounts };
}

/**
 * 검색. 낱말을 공백으로 나눠 모두 들어 있는 분야만 고른다.
 * 순서: 이름이 같음 → 이름이 검색어로 시작 → 이름에 포함 → 경로·key에 포함 → 초성 일치, 같으면 상위 분야 먼저, 이름 순.
 */
export function searchCatalog(cat: Catalog, query: string, level: SampleLevel | 'all' = 'all'): CatalogEntry[] {
  const raw = query.split(/\s+/).filter(Boolean);
  const words = raw.map(normalize).filter(Boolean);
  const cho = raw.map(strip);
  const pool = level === 'all' ? cat.entries : cat.entries.filter((e) => e.level === level);
  if (!words.length) return pool;
  const whole = words.join('');
  const scored: { e: CatalogEntry; s: number }[] = [];
  for (const e of pool) {
    const textHit = words.every((w) => e.nAll.includes(w));
    const choHit = cho.every((w) => isChoseongOnly(w) && e.initials.includes(w));
    if (!textHit && !choHit) continue;
    const s = e.nName === whole ? 0 : e.nName.startsWith(whole) ? 1 : e.nName.includes(whole) ? 2 : textHit ? 3 : 4;
    scored.push({ e, s });
  }
  return scored.sort((a, b) => a.s - b.s || a.e.node.level - b.e.node.level || a.e.node.name.localeCompare(b.e.node.name, 'ko')).map((x) => x.e);
}

/** 분야와 그 아래 모든 분야 (최상위 분야 묶음용) */
export function descendants(cat: Catalog, key: string): CatalogEntry[] {
  const out: CatalogEntry[] = [];
  const stack = [...(cat.children.get(key) ?? [])].reverse();
  while (stack.length) {
    const e = stack.pop()!;
    out.push(e);
    stack.push(...[...(cat.children.get(e.node.key) ?? [])].reverse());
  }
  return out;
}
