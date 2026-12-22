// USE · 답변 성분표: AI 답변을 붙여 넣으면 인용된 사이트를 출처 유형별로 세어 보여 주고,
// 같은 AI의 평소 관측과 나란히 둔 뒤, 원하는 출처를 다시 요청하는 질문을 만든다.
// 붙여 넣은 글은 저장하지도, 주소에 넣지도, 어디로 보내지도 않는다.
import { useEffect, useMemo, useState } from 'react';
import { provider } from '../data/provider';
import type { CategoryNode } from '../data/model';
import { SOURCE_TYPE_INFO, type SourceType } from '../domain/sourceTypes';
import { SELECTABLE_TYPES } from '../domain/recipe';
import { baselineFor, checkAnswer, compareNote, followUpPrompt, indexDomains, NOTE_RULES, type DomainIndex, type Via } from '../domain/answerCheck';
import { CategoryPicker } from '../components/CategoryPicker';
import { CopyButton } from '../components/CopyButton';
import { DemoTag } from '../components/Badges';
import { pct } from '../components/format';
import { useDiet } from '../hooks/useDiet';
import { useProfiles } from '../hooks/useProfiles';
import { href } from '../route';

const ROWS: SourceType[] = [...SELECTABLE_TYPES, 'other'];
const VIA_TEXT: Record<Via, string> = { genrank: 'GenRank.com 분류', rule: '주소 규칙(정부 주소)', none: 'GenRank 목록에 없음' };

/** 예시: 실제 AI 답변이 아니라 화면을 보여 주려고 만든 글 */
const EXAMPLE = `처음 사는 사람에게는 캡슐 커피 머신이 관리가 쉬워요.

1. 가격대: 10만 원 안팎 입문형이 많아요. (https://www.coupang.com/np/search?q=캡슐커피머신)
2. 실사용 후기: 물통 크기와 소음을 많이 비교해요. (https://m.blog.naver.com/example/123, https://blog.naver.com/example/456)
3. 세척 방법은 영상으로 보면 쉬워요. (https://www.youtube.com/watch?v=example)
4. 사용자 커뮤니티에서는 캡슐 호환 여부를 자주 물어요. (https://www.clien.net/service/board/example)
5. 개인 블로그 정리: https://coffee-note.tistory.com/1`;

export default function Check({ categories, example = false }: { categories: CategoryNode[]; example?: boolean }) {
  const [text, setText] = useState(example ? EXAMPLE : '');
  const [aiId, setAiId] = useState('');
  const [key, setKey] = useState('');
  const [want, setWant] = useState<SourceType[]>([]);
  const [index, setIndex] = useState<DomainIndex | null | 'error'>(null);
  const profiles = useProfiles();
  const dietSt = useDiet(key);
  const node = categories.find((c) => c.key === key) ?? null;

  useEffect(() => {
    let alive = true;
    provider.loadDomainTypes().then(
      (d) => alive && setIndex(d ? indexDomains(d) : 'error'),
      () => alive && setIndex('error'),
    );
    return () => {
      alive = false;
    };
  }, []);

  const diet = dietSt.kind === 'ok' ? dietSt.result.diet : null;
  const models = useMemo(() => {
    if (profiles.kind === 'ok') return profiles.data.profiles.map((p) => ({ id: p.id, name: p.name }));
    return diet ? diet.ais.map((a) => a.model) : [];
  }, [profiles, diet]);
  const aiName = models.find((m) => m.id === aiId)?.name ?? '';

  const check = useMemo(() => (index && index !== 'error' && text.trim() ? checkAnswer(text, index) : null), [index, text]);
  const baseline = useMemo(() => {
    if (!aiId) return null;
    const obs = diet?.ais.find((a) => a.model.id === aiId) ?? null;
    const prof = profiles.kind === 'ok' ? (profiles.data.profiles.find((p) => p.id === aiId) ?? null) : null;
    return baselineFor(aiId, node?.name ?? null, obs, prof);
  }, [aiId, diet, profiles, node]);

  const prompt = check ? followUpPrompt(want, check) : '';
  const toggle = (t: SourceType) => setWant((w) => (w.includes(t) ? w.filter((x) => x !== t) : w.length >= 3 ? w : [...w, t]));
  const recipeHref = href('recipe', { t: want.join(','), ai: aiId, c: key });
  const missingUsual = check && baseline ? SELECTABLE_TYPES.filter((t) => compareNote(check.byType[t] > 0, baseline.p[t]) === 'usual-missing') : [];

  return (
    <div className="recipe check">
      <p className="kicker use">USE · 답변 성분표</p>
      <h1>AI 답변의 출처 성분표 보기</h1>
      <p className="lead">
        ChatGPT·Gemini·Claude 같은 AI의 답변을 링크까지 통째로 붙여 넣으면, 인용된 사이트를 <b>출처 종류별로</b> 세어 성분표로 보여 드려요. 원하는 출처가 빠졌으면 다시
        물어볼 질문도 만들어 드려요.
      </p>

      <div className="recipe-grid">
        <form className="recipe-form" onSubmit={(e) => e.preventDefault()} aria-label="검사할 답변">
          <fieldset className="step">
            <legend>
              <span className="step-no">1</span> AI 답변 붙여 넣기
            </legend>
            <div className="field">
              <label className="field-label" htmlFor="ck-text">
                AI 답변 (링크·출처 목록까지) <small>(저장하거나 보내지 않아요)</small>
              </label>
              <textarea id="ck-text" rows={9} value={text} onChange={(e) => setText(e.target.value)} placeholder="AI 답변을 여기에 붙여 넣으세요. 답변 아래 '출처' 링크까지 함께 복사하면 더 정확해요." />
            </div>
            <p className="step-note">
              <button type="button" className="btn small ghost" onClick={() => setText(EXAMPLE)}>
                예시 답변 넣기
              </button>{' '}
              {text && (
                <button type="button" className="btn small ghost" onClick={() => setText('')}>
                  지우기
                </button>
              )}
            </p>
          </fieldset>

          <fieldset className="step">
            <legend>
              <span className="step-no">2</span> 평소와 비교하기 <small>선택</small>
            </legend>
            <div className="field">
              <label className="field-label" htmlFor="ck-ai">
                답변한 AI
              </label>
              <select id="ck-ai" value={aiId} onChange={(e) => setAiId(e.target.value)} disabled={!models.length}>
                <option value="">고르지 않음</option>
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <p className="step-note">GenRank.com이 측정한 모델·환경이에요. 여러분이 쓰는 앱·모델·설정과 다를 수 있어요.{!models.length && ' 분야를 고르면 AI 목록이 나와요.'}</p>
            </div>
            <CategoryPicker categories={categories} value={key} onChange={setKey} label="질문 분야" />
          </fieldset>
        </form>

        <section className="recipe-result" aria-label="성분표 결과">
          <h2>
            <span className="step-no">3</span> 출처 성분표 {provider.isDemo && <DemoTag />}
          </h2>
          {index === 'error' ? (
            <p className="notice">사이트 분류표를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.</p>
          ) : !index ? (
            <p className="step-note">분류표를 불러오는 중…</p>
          ) : !check ? (
            <p className="step-note">왼쪽에 AI 답변을 붙여 넣으면 여기에 성분표가 나와요.</p>
          ) : (
            <>
              {check.sites.length ? (
                <p className="summary-line" role="status">
                  사이트 <b>{check.sites.length}곳</b>(링크 {check.links}개) · 종류를 아는 곳 {check.sites.length - check.unknown}곳 · GenRank 목록에 없음 {check.unknown}곳
                </p>
              ) : (
                <p className="notice" role="status">
                  답변에서 링크나 사이트 주소를 찾지 못했어요. AI 화면의 '출처' 목록까지 함께 복사했는지 확인하거나, 아래 질문으로 출처를 먼저 요청해 보세요.
                </p>
              )}

              {check.sites.length > 0 && (
                <div className="table-scroll">
                  <table className="ptable ck-table">
                    <caption className="sr-only">출처 유형별로 이 답변에 나온 사이트 수{baseline ? `와 ${aiName}의 평소 등장률` : ''}</caption>
                    <thead>
                      <tr>
                        <th scope="col">출처 유형</th>
                        <th scope="col">
                          이 답변<small>나온 사이트</small>
                        </th>
                        {baseline && (
                          <th scope="col">
                            평소 {aiName}
                            <small>
                              {baseline.level === 'category' ? `${baseline.name} 분야` : 'AI 전체 성향'} 답변 중 등장 · GenRank 측정 환경
                            </small>
                          </th>
                        )}
                        {baseline && <th scope="col">짚어 볼 점</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {ROWS.map((t) => {
                        const n = check.byType[t];
                        const note = baseline && t !== 'other' ? compareNote(n > 0, baseline.p[t]) : null;
                        return (
                          <tr key={t} className={n ? 'has' : 'zero'}>
                            <th scope="row">
                              <span className="ck-type">
                                <i className="swatch" style={{ background: SOURCE_TYPE_INFO[t].color }} aria-hidden="true" />
                                {SOURCE_TYPE_INFO[t].label}
                              </span>
                            </th>
                            <td>
                              <b>{n ? `있음 (${n}곳)` : '없음'}</b>
                            </td>
                            {baseline && <td>{pct(baseline.p[t])}</td>}
                            {baseline && <td>{note === 'usual-missing' ? '평소엔 자주 있던 유형인데 이 답변엔 없어요' : note === 'rare-present' ? '평소엔 드물던 유형이에요' : ''}</td>}
                          </tr>
                        );
                      })}
                      <tr className={check.unknown ? 'has' : 'zero'}>
                        <th scope="row">
                          <span className="ck-type">
                            <i className="swatch unknown" aria-hidden="true" />
                            목록에 없음
                          </span>
                        </th>
                        <td>
                          <b>{check.unknown ? `있음 (${check.unknown}곳)` : '없음'}</b>
                        </td>
                        {baseline && <td>–</td>}
                        {baseline && <td />}
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
              {baseline && (
                <p className="fine">
                  '평소'는 GenRank.com {baseline.level === 'category' ? `${baseline.name} 분야` : `분야 합산(AI 전체 성향)`}에서 {aiName} 답변 {baseline.answers.toLocaleString('ko-KR')}개 중 그 유형이
                  나온 비율이에요(출처: GenRank.com · AI DIET 가공).{baseline.level === 'global' && key ? ' 고른 분야는 이 AI의 답변이 30개 미만이라 전체 성향을 썼어요.' : ''} 답변 한 개는 평소와
                  다를 수 있어서, {Math.round(NOTE_RULES.usual * 100)}% 이상이던 유형이 없거나 {Math.round(NOTE_RULES.rare * 100)}% 미만이던 유형이 있을 때만 짚어 드려요.
                </p>
              )}

              {check.sites.length > 0 && (
                <details className="why" open={check.sites.length <= 8}>
                  <summary>찾은 사이트 {check.sites.length}곳</summary>
                  <ul className="ck-sites">
                    {check.sites.map((s) => (
                      <li key={s.host}>
                        <b>{s.host}</b>
                        {s.count > 1 && <small> ×{s.count}</small>} — {s.type ? SOURCE_TYPE_INFO[s.type].label : '모름'}{' '}
                        <small>
                          ({VIA_TEXT[s.via]}
                          {s.matched && s.matched !== s.host ? `: ${s.matched}` : ''})
                        </small>
                      </li>
                    ))}
                  </ul>
                </details>
              )}

              <h3 className="res-h3">다시 물어보기</h3>
              {check.sites.length > 0 && (
                <>
                  <p className="step-note">더 보고 싶은 출처를 고르면(최대 3개) 그 출처를 확인해 달라는 질문을 만들어요.</p>
                  {missingUsual.length > 0 && (
                    <p className="step-note">
                      <button type="button" className="btn small ghost" onClick={() => setWant(missingUsual.slice(0, 3))}>
                        평소엔 있었는데 빠진 유형 넣기: {missingUsual.map((t) => SOURCE_TYPE_INFO[t].label).join(', ')}
                      </button>
                    </p>
                  )}
                  <div className="options cols-2" role="group" aria-label="더 보고 싶은 출처">
                    {SELECTABLE_TYPES.map((t) => {
                      const on = want.includes(t);
                      return (
                        <label key={t} className={`opt ${on ? 'on' : ''}`}>
                          <input type="checkbox" checked={on} disabled={!on && want.length >= 3} onChange={() => toggle(t)} />
                          <span>
                            <b>
                              <i className="swatch" style={{ background: SOURCE_TYPE_INFO[t].color }} aria-hidden="true" />
                              {SOURCE_TYPE_INFO[t].label}
                            </b>
                            <small>{check.byType[t] ? ` 이 답변에 ${check.byType[t]}곳` : ' 이 답변에 없음'}</small>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </>
              )}
              <div className="prompt-box">
                <pre tabIndex={0} aria-label="다시 물어볼 질문">
                  {prompt}
                </pre>
                <div className="prompt-actions">
                  <CopyButton text={prompt} label="질문 복사" primary />
                  <a className="btn ghost" href={recipeHref}>
                    정보 레시피로 더 자세히
                  </a>
                </div>
              </div>
              <p className="step-note">같은 대화창에 이어서 붙여 넣으세요. 그래야 AI가 '방금 답변'을 알아요.</p>
            </>
          )}
          <p className="disclaimer">
            붙여 넣은 글은 이 브라우저 안에서만 다루고, 저장하거나 어디로 보내지 않아요. 사이트의 종류는 GenRank.com이 정한 9분류를 따르고, 목록에 없는 사이트는 짐작하지 않아요(정부
            주소 .go.kr만 '공공'으로 표시). 출처의 종류를 보여 줄 뿐, 답이 맞는지나 출처의 품질은 판단하지 않아요.
          </p>
        </section>
      </div>
    </div>
  );
}
