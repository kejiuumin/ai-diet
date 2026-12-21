/// <reference types="node" />
// 문구 원칙: 출처 구성 ≠ 답의 품질, 지난 관측 ≠ 미래 보장.
// 화면 문구에 품질·정확성·보장 같은 말이 나오면 반드시 부정('아니에요', '않아요' 등)과 함께 쓰여야 한다.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const BANNED = /정확|품질|보장|신뢰할|객관|진실|우수|최고|더 좋은|올바른|믿을 수 있/;
const NEGATION = /아니|않|아님|아닙|없|별개|같지|재지|못|금지|말라|마세요/;
const WINDOW = 2;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}
/** 주석을 지운 줄 목록 (줄 번호 유지) */
function codeLines(src: string) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ''))
    .split('\n')
    .map((l) => l.replace(/^\s*\/\/.*$/, '').replace(/\s\/\/ .*$/, ''));
}

describe('문구 원칙', () => {
  it('품질·정확성·보장 표현은 부정문 안에서만 쓴다', () => {
    const bad: string[] = [];
    for (const f of files('src')) {
      const lines = codeLines(readFileSync(f, 'utf8'));
      lines.forEach((l, i) => {
        if (!BANNED.test(l)) return;
        const around = lines.slice(Math.max(0, i - WINDOW), i + WINDOW + 1).join(' ');
        if (!NEGATION.test(around)) bad.push(`${f}:${i + 1}: ${l.trim().slice(0, 80)}`);
      });
    }
    expect(bad).toEqual([]);
  });
});
