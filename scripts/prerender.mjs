// 검색엔진용 정적 페이지 만들기 (빌드 뒤에 실행).
// 앱은 해시 주소(#/c/키)로 움직이지만 검색 로봇은 해시 뒤를 페이지로 보지 않는다. 그래서 화면마다
// 실제 경로(c/키/, ai/, method/ …)에 index.html을 하나씩 만들고, 그 안에 제목·설명·기준 주소와
// 자바스크립트 없이도 읽히는 요약을 넣는다. 앱 스크립트는 그대로 실려 화면을 띄운 뒤 이 요약을 바꿔 그린다.
//
// 사용법: node scripts/prerender.mjs [dist 폴더]   (SITE_URL 환경 변수로 배포 주소를 바꿀 수 있다)
// 값은 public/data(가공한 값)만 쓴다. 원문 URL·제목은 넣지 않는다.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { SOURCE_TYPE_INFO, SOURCE_TYPES } from '../src/domain/sourceTypes.ts';
import { SECTION_META, SITE } from '../src/pageMeta.ts';

const DIST = process.argv[2] ?? 'dist';
const SITE_URL = process.env.SITE_URL ?? 'https://kejiuumin.github.io/ai-diet/';
const GENRANK = 'https://www.genrank.com/ko-kr';
const MIN_N = 30;

const read = (p) => JSON.parse(readFileSync(join(DIST, p), 'utf8'));
if (!existsSync(join(DIST, 'data/manifest.json'))) {
  console.log('prerender: 실데이터가 없는 빌드라 건너뜀');
  process.exit(0);
}
const template = readFileSync(join(DIST, 'index.html'), 'utf8');
const manifest = read('data/manifest.json');
const categories = read('data/categories.json');
const profiles = read('data/ai-profiles.json');
const rankings = existsSync(join(DIST, 'data/rankings.json')) ? read('data/rankings.json') : null;
const byKey = new Map(categories.map((c) => [c.key, c]));
const children = new Map();
for (const c of categories) if (c.parent) children.set(c.parent, [...(children.get(c.parent) ?? []), c]);

const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const label = (t) => SOURCE_TYPE_INFO[t].label;
const pct = (k, n) => (n ? `${Math.round((k / n) * 100)}%` : '–');
/** 답변이 적으면 비율 대신 개수 (화면과 같은 규칙) */
const share = (k, n) => (n < MIN_N ? `${n}개 중 ${k}개` : pct(k, n));
const catUrl = (key) => `c/${encodeURIComponent(key)}/`;

/** 템플릿에 제목·설명·기준 주소·본문을 넣는다. depth: 사이트 뿌리에서 몇 단계 아래인지 (<base>로 자원 경로를 맞춘다) */
function page({ path, title, desc, body, noindex = false }) {
  const depth = path.split('/').filter(Boolean).length;
  const url = SITE_URL + path;
  const fullTitle = title ? `${title} · ${SITE}` : SITE;
  let html = template
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(fullTitle)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*"/, `$1${esc(desc)}"`)
    .replace(/(<meta property="og:description" content=")[^"]*"/, `$1${esc(desc)}"`)
    .replace(/(<meta property="og:title" content=")[^"]*"/, `$1${esc(title ? `${title} · AI DIET` : 'AI DIET · 당신의 AI는 무엇을 먹고 있을까?')}"`)
    .replace('</head>', `    <link rel="canonical" href="${esc(url)}" />\n    <meta property="og:url" content="${esc(url)}" />\n${noindex ? '    <meta name="robots" content="noindex, follow" />\n' : ''}  </head>`)
    .replace(/<main class="shell prerender">[\s\S]*?<\/main>/, `<main class="shell prerender">\n${body}\n      </main>`);
  if (depth) html = html.replace('<head>', `<head>\n    <base href="${'../'.repeat(depth)}" />`);
  const dir = join(DIST, path);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), html);
  return { url, noindex };
}

const footer = `        <p>${esc(manifest.attribution)} · 기준: ${esc(manifest.period)}</p>
        <p>AI 답변에 인용된 출처의 종류를 보여 줄 뿐, AI의 정확성이나 출처의 품질을 평가하지 않아요. 지난 관측이며 앞으로의 답을 보장하지 않아요.</p>
        <nav aria-label="사이트"><a href="./">홈</a> · <a href="ai/">AI 식습관</a> · <a href="explore/">분야 탐색</a> · <a href="method/">분석 방법</a> · <a href="check/">답변 성분표</a> · <a href="recipe/">정보 레시피</a></nav>`;

// ---------- 분야 페이지 ----------
const pages = [];
for (const c of categories) {
  const crumbs = [];
  for (let p = c.parent && byKey.get(c.parent); p; p = p.parent && byKey.get(p.parent)) crumbs.unshift(p);
  const crumbHtml = crumbs.map((p) => `<a href="${catUrl(p.key)}">${esc(p.name)}</a>`).join(' › ');
  const kids = (children.get(c.key) ?? []).filter((k) => k.status === 'ok');
  const kidsHtml = kids.length ? `<h2>하위 분야</h2>\n        <ul>${kids.map((k) => `<li><a href="${catUrl(k.key)}">${esc(k.name)}</a></li>`).join('')}</ul>` : '';
  const rk = c.status === 'ok' ? rankings?.categories[c.key] : null;
  const rankHtml = rk?.top.length
    ? `<h2>GenRank.com AI 추천 브랜드 순위 (${esc(rankings.week)} 주, 상위 ${rk.top.length}개)</h2>
        <ol>${rk.top.map((r) => `<li>${esc(r.name)}</li>`).join('')}</ol>
        <p>GenRank.com이 발표한 순위를 그대로 옮겼어요. 브랜드의 품질 평가가 아니에요.</p>
        `
    : '';
  const genrank = `${rankHtml}<p><a href="${GENRANK}/c/${encodeURIComponent(c.key)}">GenRank.com에서 '${esc(c.name)}' AI 추천 브랜드 순위 보기</a></p>`;
  const recipe = `<p><a href="#/recipe?c=${encodeURIComponent(c.key)}">이 분야로 정보 레시피 만들기</a></p>`;
  let summary;
  let desc;
  if (c.status === 'ok') {
    const diet = read(`data/diets/${c.key}.json`);
    const rows = diet.ais
      .filter((a) => a.status !== 'missing' && a.answers > 0)
      .map((a) => {
        const top = SOURCE_TYPES.filter((t) => t !== 'other' && (a.presence[t] ?? 0) > 0)
          .sort((x, y) => a.presence[y] - a.presence[x])
          .slice(0, 2);
        const topText = top.length ? top.map((t) => `${label(t)} ${share(a.presence[t], a.answers)}`).join(', ') : '9개 유형 중 기타 외에는 관측 없음';
        return `<li><b>${esc(a.model.name)}</b>: ${esc(topText)} (답변 ${a.answers}개)</li>`;
      });
    const small = c.sample && c.sample.min < MIN_N;
    const domains = (diet.domains ?? []).slice(0, 5).map((d) => esc(d.domain));
    summary = `<p>${esc(diet.period)}, GenRank.com이 ${esc(c.name)} 분야 질문 ${c.questions}개를 AI ${diet.ais.length}곳에 물었을 때 답변에 인용된 출처 유형이에요. AI마다 가장 많이 등장한 유형:</p>
        <ul>${rows.join('')}</ul>
        ${small ? `<p>AI 한 곳당 답변이 ${c.sample.min}개뿐이라 비율·등급 대신 개수만 보여 줘요.</p>` : ''}
        ${domains.length ? `<p>많이 인용된 사이트: ${domains.join(', ')}</p>` : ''}
        ${small ? '' : `<p>'기타'로 분류된 출처가 등장한 답변: 약 ${Math.round((c.otherShare ?? 0) * 100)}%</p>`}`;
    desc = `${c.name} 분야에서 GPT, 네이버 AI 브리핑, Claude, Gemini, 구글 AI 개요, 네이버 AI 탭의 답변이 어떤 종류의 출처(포털·블로그, 커뮤니티, 언론, 공공 등)를 인용했는지 AI별로 비교해 보세요. ${diet.period} 기준, 데이터 출처: GenRank.com`;
  } else {
    summary =
      c.status === 'stale'
        ? `<p>마지막 관측은 ${esc(c.lastWeek ?? '')} 주예요. 그 뒤 GenRank.com의 측정 AI 구성이 바뀌어(2026-12-06) 지금 AI들과 섞어 비교하지 않아요.</p>`
        : `<p>기준 주(${esc(manifest.period)})에는 이 분야의 AI 답변 인용이 관측되지 않았어요.</p>`;
    desc = `${c.name} 분야의 AI 답변 출처 관측 상태와 GenRank.com 순위 링크. 데이터 출처: GenRank.com`;
  }
  const body = `        ${crumbHtml ? `<p>${crumbHtml}</p>` : ''}
        <h1>${esc(c.name)}의 AI 정보 식단</h1>
        ${summary}
        ${genrank}
        ${recipe}
        ${kidsHtml}
${footer}`;
  pages.push(page({ path: catUrl(c.key), title: `${c.name}의 AI 정보 식단`, desc, body, noindex: c.status !== 'ok' }));
}

// ---------- 화면 페이지 ----------
const aiList = profiles.profiles
  .map((p) => {
    const top = SOURCE_TYPES.filter((t) => t !== 'other')
      .sort((x, y) => p.types[y].p - p.types[x].p)
      .slice(0, 2)
      .map((t) => `${label(t)} ${pct(p.types[t].k, p.types[t].n)}`)
      .join(', ');
    return `<li><b>${esc(p.name)}</b> (${p.collection === 'serp' ? '검색 결과 화면의 AI 요약' : '대화형, 웹 검색 사용'}): ${esc(top)}</li>`;
  })
  .join('');
const topCats = categories.filter((c) => c.status === 'ok' && c.level === 1);
const bodies = {
  ai: `<h1>AI 6곳의 출처 식습관</h1>
        <p>${esc(manifest.period)}, 분야 ${profiles.profiles[0].scope.categories}개의 답변을 합쳐 AI마다 많이 인용한 출처 유형이에요.</p>
        <ul>${aiList}</ul>`,
  explore: `<h1>분야 탐색</h1>
        <p>GenRank.com 분야 ${manifest.counts.total}개 중 ${esc(manifest.period)}에 관측된 ${manifest.counts.ok}개 분야의 AI 정보 식단을 볼 수 있어요.</p>
        <ul>${topCats.map((c) => `<li><a href="${catUrl(c.key)}">${esc(c.name)}</a></li>`).join('')}</ul>`,
  sources: `<h1>AI들이 실제로 인용한 사이트</h1>
        <p>분야를 고르면 그 분야 답변에서 관측된 도메인을 출처 유형·AI별로 보여 줘요.</p>
        <p><a href="${GENRANK}/sources">GenRank.com 'AI가 인용한 출처' 주간 순위</a></p>`,
  method: `<h1>AI DIET는 무엇을, 어떻게 재나요?</h1>
        <p>등장률(그 유형을 1번 이상 인용한 답변의 비율), 90% 범위, 표본 수준, 레시피 판정 기준과 알려진 한계를 설명해요. 답의 정확성이나 출처의 품질은 재지 않아요.</p>`,
  check: `<h1>AI 답변의 출처 성분표 보기</h1>
        <p>ChatGPT·Gemini·Claude 같은 AI의 답변을 링크까지 붙여 넣으면, 인용된 사이트를 GenRank.com 출처 9분류(포털·블로그, SNS·영상, 커뮤니티, 지도·목록, 쇼핑, 언론, 백과·참고, 공공, 기타)로 세어 보여 줘요.</p>
        <p>답변한 AI와 분야를 고르면 그 AI의 평소 관측(GenRank.com ${esc(manifest.period)})과 나란히 보여 주고, 원하는 출처를 다시 요청하는 질문을 만들어 드려요. 붙여 넣은 글은 브라우저 밖으로 보내지 않아요.</p>`,
  recipe: `<h1>원하는 정보를 얻기 위한 질문 설계하기</h1>
        <p>알고 싶은 것·목적·원하는 출처를 고르면, AI들이 실제로 인용해 온 출처에 맞춰 조건이 달라지는 프롬프트를 만들어 드려요.</p>`,
};
for (const [s, m] of Object.entries(SECTION_META)) {
  if (s === 'home') continue;
  pages.push(page({ path: m.path, title: m.title, desc: m.desc, body: `        ${bodies[s]}\n${footer}` }));
}
// 홈: 기준 주소만 더한다 (본문 요약은 index.html 그대로)
writeFileSync(
  join(DIST, 'index.html'),
  template.replace('</head>', `    <link rel="canonical" href="${SITE_URL}" />\n    <meta property="og:url" content="${SITE_URL}" />\n  </head>`),
);
pages.unshift({ url: SITE_URL, noindex: false });

// ---------- 사이트맵·robots ----------
const lastmod = manifest.weekStart;
const urls = pages.filter((p) => !p.noindex).map((p) => `  <url><loc>${esc(p.url)}</loc><lastmod>${lastmod}</lastmod></url>`);
writeFileSync(join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
writeFileSync(join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`);
console.log(`prerender: 페이지 ${pages.length}개 (사이트맵 ${urls.length}개, noindex ${pages.length - urls.length}개) → ${DIST}`);
