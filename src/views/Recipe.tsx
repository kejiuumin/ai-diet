import { useEffect, useState } from 'react';
import { provider } from '../data/provider';
import type { CategoryNode } from '../data/model';
import { SOURCE_TYPE_INFO, type SourceType } from '../domain/sourceTypes';
import { PURPOSES, PURPOSE_INFO, TIER_INFO, type Purpose } from '../domain/labels';
import { categoryLevel } from '../domain/stats';
import { buildRecipe, previewTiers, BASIS_LABEL, EXPLAIN_LEVELS, EXTRAS, MAX_TYPES, SELECTABLE_TYPES, type Basis, type Extra, type ExplainLevel, type RecipeInput } from '../domain/recipe';
import { CategoryPicker } from '../components/CategoryPicker';
import { RateDots } from '../components/RateDots';
import { CopyButton } from '../components/CopyButton';
import { LevelBadge, TierBadge, DemoTag } from '../components/Badges';
import { Loading } from '../components/States';
import { pct, rangeText } from '../components/format';
import { useDiet } from '../hooks/useDiet';
import { href, replaceParams } from '../route';

const BASIS_ORDER: Basis[] = ['data', 'user', 'purpose', 'safety'];
const BASIS_DESC: Record<Basis, string> = {
  data: '이 분야의 GenRank.com 관측으로 정해진 조건',
  user: '직접 고른 조건 (관측으로 검증하지 않음)',
  purpose: '고른 정보 목적에 따라 들어간 조건',
  safety: '모든 레시피에 들어가는 기본 안전 조건',
};
const isPurpose = (x: string | null): x is Purpose => !!x && (PURPOSES as string[]).includes(x);

export default function Recipe({ categories, params }: { categories: CategoryNode[]; params: URLSearchParams }) {
  const [key, setKey] = useState(params.get('c') ?? '');
  const node = categories.find((c) => c.key === key);
  const [purposeSel, setPurpose] = useState<Purpose | null>(isPurpose(params.get('p')) ? (params.get('p') as Purpose) : null);
  const [types, setTypes] = useState<SourceType[]>(
    (params.get('t') ?? '')
      .split(',')
      .filter((t): t is SourceType => (SELECTABLE_TYPES as string[]).includes(t))
      .slice(0, MAX_TYPES),
  );
  const [level, setLevel] = useState<ExplainLevel>((EXPLAIN_LEVELS.find((l) => l.id === params.get('l'))?.id ?? 'general') as ExplainLevel);
  const [extras, setExtras] = useState<Extra[]>((params.get('x') ?? '').split(',').filter((x): x is Extra => EXTRAS.some((e) => e.id === x)));
  const [target, setTarget] = useState(params.get('a') ?? 'all');
  const [useDomains, setUseDomains] = useState(params.get('d') === '1');
  // 질문 내용은 개인적인 글일 수 있어 주소에 넣지 않는다
  const [question, setQuestion] = useState('');

  const st = useDiet(key);
  const checked = st.kind === 'ok' ? st.result : null;
  const purpose: Purpose = purposeSel ?? node?.purpose ?? 'buy';
  const models = checked ? checked.ais.filter((a) => a.status === 'ok').map((a) => a.obs.model) : [];
  const targetOk = target === 'all' || models.some((m) => m.id === target);
  const input: RecipeInput = { purpose, types, level, extras, target: targetOk ? target : 'all', question, useDomains };
  const recipe = buildRecipe(input, checked, { demo: provider.isDemo, categoryName: node?.name ?? '이' });
  const preview = previewTiers(checked, input.target);

  const urlState = { c: key, p: purposeSel ?? '', t: types.join(','), l: level === 'general' ? '' : level, x: extras.join(','), a: input.target === 'all' ? '' : input.target, d: useDomains ? '1' : '' };
  // 선택이 바뀔 때마다 주소를 갱신한다 (새로고침·공유해도 같은 조건)
  const urlKey = JSON.stringify(urlState);
  useEffect(() => replaceParams('recipe', JSON.parse(urlKey)), [urlKey]);
  const shareUrl = `${location.origin}${location.pathname}${href('recipe', urlState)}`;

  const toggleType = (t: SourceType) => setTypes((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : cur.length >= MAX_TYPES ? cur : [...cur, t]));
  const toggleExtra = (x: Extra) => setExtras((cur) => (cur.includes(x) ? cur.filter((y) => y !== x) : [...cur, x]));

  const dataNote =
    st.kind === 'none'
      ? '이 분야는 관측 데이터가 없어요.'
      : st.kind === 'fatal'
        ? '이 분야의 자료에 오류가 있어 관측 데이터를 쓰지 않았어요.'
        : st.kind === 'error'
          ? '관측 데이터를 불러오지 못해 선택한 조건만으로 만들었어요.'
          : null;

  return (
    <div className="recipe">
      <p className="kicker use">USE · 나만의 정보 레시피</p>
      <h1>원하는 출처를 요청하는 질문 만들기</h1>
      <p className="lead">
        고른 출처 유형이 이 분야 답변에 <b>얼마나 등장했는지</b>에 따라 조건의 세기, 경고, 확인 방법이 달라져요. 만든 프롬프트는 ChatGPT, Gemini, Claude 같은 서비스에 붙여 넣어 쓰세요.
      </p>

      <div className="recipe-grid">
        <form className="recipe-form" onSubmit={(e) => e.preventDefault()} aria-label="레시피 조건">
          <fieldset className="step">
            <legend>
              <span className="step-no">1</span> 분야
            </legend>
            <CategoryPicker categories={categories} value={key} onChange={(k) => (setKey(k), setTarget('all'))} />
            {node && (
              <p className="step-note">
                <LevelBadge level={categoryLevel(node.sample)} title /> {node.sample ? `AI별 답변 ${node.sample.min}~${node.sample.max}개` : '관측 데이터 없음'}
              </p>
            )}
          </fieldset>

          <fieldset className="step">
            <legend>
              <span className="step-no">2</span> 정보 목적
            </legend>
            <div className="options cols-2">
              {PURPOSES.map((p) => (
                <label key={p} className="opt">
                  <input type="radio" name="purpose" checked={purpose === p} onChange={() => setPurpose(p)} />
                  <span>
                    <b>{PURPOSE_INFO[p].label}</b>
                    <small>{PURPOSE_INFO[p].desc}</small>
                  </span>
                </label>
              ))}
            </div>
            {!purposeSel && node?.purpose && <p className="step-note">분야에 맞춰 자동으로 골랐어요.</p>}
          </fieldset>

          <fieldset className="step">
            <legend>
              <span className="step-no">3</span> 원하는 출처 유형 <small>최대 {MAX_TYPES}개</small>
            </legend>
            <div className="options cols-2">
              {SELECTABLE_TYPES.map((t) => {
                const pv = preview[t];
                const on = types.includes(t);
                return (
                  <label key={t} className={`opt type-opt ${on ? 'on' : ''}`}>
                    <input type="checkbox" checked={on} disabled={!on && types.length >= MAX_TYPES} onChange={() => toggleType(t)} />
                    <span>
                      <b>
                        <i className="swatch" style={{ background: SOURCE_TYPE_INFO[t].color }} aria-hidden="true" />
                        {SOURCE_TYPE_INFO[t].label}
                      </b>
                      <small>
                        {checked ? (
                          <>
                            이 분야 관측: <span aria-hidden="true">{TIER_INFO[pv.tier].mark}</span> {TIER_INFO[pv.tier].label}
                            {pv.rate && pv.tier !== 'insufficient' ? ` (${pct(pv.rate.p)})` : ''}
                          </>
                        ) : (
                          '관측 데이터 없음'
                        )}
                      </small>
                    </span>
                  </label>
                );
              })}
            </div>
            <p className="step-note">'기타'는 성격이 정해지지 않은 묶음이라 고를 수 없어요.</p>
          </fieldset>

          <fieldset className="step">
            <legend>
              <span className="step-no">4</span> 설명 수준
            </legend>
            <div className="options cols-2">
              {EXPLAIN_LEVELS.map((l) => (
                <label key={l.id} className="opt">
                  <input type="radio" name="level" checked={level === l.id} onChange={() => setLevel(l.id)} />
                  <span>
                    <b>{l.label}</b>
                  </span>
                </label>
              ))}
            </div>
            <p className="step-note">답변 스타일 설정이에요. 관측 데이터로 검증한 AI 능력이 아니에요.</p>
          </fieldset>

          <fieldset className="step">
            <legend>
              <span className="step-no">5</span> 추가 조건
            </legend>
            <div className="options">
              {EXTRAS.filter((x) => x.observable).map((x) => (
                <label key={x.id} className="opt">
                  <input type="checkbox" checked={extras.includes(x.id)} onChange={() => toggleExtra(x.id)} />
                  <span>
                    <b>{x.label}</b>
                  </span>
                </label>
              ))}
            </div>
            <p className="group-label">
              관측할 수 없는 출처 조건 <span className="tag-nodata">관측 데이터 없음</span>
            </p>
            <div className="options">
              {EXTRAS.filter((x) => !x.observable).map((x) => (
                <label key={x.id} className="opt">
                  <input type="checkbox" checked={extras.includes(x.id)} onChange={() => toggleExtra(x.id)} />
                  <span>
                    <b>{x.label}</b>
                    <small>GenRank 9분류로 구분할 수 없어 근거 없이 조건으로만 넣어요</small>
                  </span>
                </label>
              ))}
            </div>
            <div className="field">
              <label className="field-label" htmlFor="rc-target">
                근거로 볼 AI
              </label>
              <select id="rc-target" value={input.target} onChange={(e) => setTarget(e.target.value)} disabled={!models.length}>
                <option value="all">AI 전체 합산</option>
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <small className="hint">붙여 넣을 서비스와 같은 계열을 고르면 그 AI의 관측만 근거로 써요. GenRank가 측정한 모델과 앱 버전이 다를 수 있어요.</small>
            </div>
            <label className="opt">
              <input type="checkbox" checked={useDomains} onChange={(e) => setUseDomains(e.target.checked)} />
              <span>
                <b>관측된 사이트를 프롬프트에 예시로 넣기</b>
                <small>{provider.isDemo ? 'DEMO 도메인은 실제 사이트가 아니라 넣지 않아요' : '이 분야에서 실제로 관측된 도메인만 넣어요'}</small>
              </span>
            </label>
            <div className="field">
              <label className="field-label" htmlFor="rc-q">
                궁금한 내용 <small>(선택, 주소에 저장하지 않아요)</small>
              </label>
              <textarea id="rc-q" rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={checked?.diet.sampleQuestions[0] ?? '예: 처음 사는 사람에게 맞는 제품을 추천해 줘'} />
              {checked?.diet.sampleQuestions.length ? (
                <button type="button" className="btn small ghost" onClick={() => setQuestion(checked.diet.sampleQuestions[0])}>
                  이 분야의 실제 질문 예시 넣기
                </button>
              ) : null}
            </div>
          </fieldset>
        </form>

        <section className="recipe-result" aria-labelledby="res-h">
          <h2 id="res-h">
            <span className="step-no">6</span> 레시피 결과 {provider.isDemo && <DemoTag />}
          </h2>
          {!key ? (
            <div className="res-empty">
              <p>
                <b>분야를 고르면</b> 그 분야의 관측 근거와 프롬프트가 여기에 나와요.
              </p>
            </div>
          ) : st.kind === 'loading' ? (
            <Loading what="관측 근거를" />
          ) : (
            <>
              <ul className="summary-chips" aria-label="선택한 조건">
                <li>
                  <small>분야</small> {node?.name ?? key}
                </li>
                <li>
                  <small>목적</small> {PURPOSE_INFO[purpose].label}
                </li>
                <li>
                  <small>출처</small> {types.length ? types.map((t) => SOURCE_TYPE_INFO[t].label).join(', ') : '고르지 않음'}
                </li>
                <li>
                  <small>설명</small> {EXPLAIN_LEVELS.find((l) => l.id === level)!.label}
                </li>
                <li>
                  <small>근거</small> {recipe.scopeLabel}
                </li>
              </ul>
              {checked && <p className="fine">관측 기간 {checked.diet.period} · 데이터 출처 GenRank.com</p>}
              {dataNote && <p className="notice">{dataNote} 아래 프롬프트는 선택한 조건만으로 만들었어요.</p>}

              <h3 className="res-h3">관측 근거</h3>
              {!types.length ? (
                <p className="fine">원하는 출처 유형을 1개 이상 고르면 이 분야에서 얼마나 등장했는지 보여 드려요.</p>
              ) : (
                <div className="evidence">
                  {recipe.evidence.map((e) => (
                    <article key={e.type} className={`ev tier-${e.tier}`} aria-label={`${SOURCE_TYPE_INFO[e.type].label} 관측 근거`}>
                      <header>
                        <h4>
                          <i className="swatch" style={{ background: SOURCE_TYPE_INFO[e.type].color }} aria-hidden="true" />
                          {SOURCE_TYPE_INFO[e.type].label}
                        </h4>
                        <TierBadge tier={e.tier} />
                      </header>
                      {e.rate ? (
                        <p className="ev-stat">
                          {recipe.scopeLabel} 중 <b>{pct(e.rate.p)}</b>에 등장{' '}
                          <small>
                            (90% 범위 {rangeText(e.rate)}, 답변 {e.rate.n}개{e.rate.nEff < e.rate.n ? ` · 같은 질문의 여러 AI 답변이라 유효 표본 ${e.rate.nEff}개로 계산` : ''})
                          </small>
                        </p>
                      ) : (
                        <p className="ev-stat">{checked ? '이 유형의 자료가 빠져 있어요. 0건이 아니라 알 수 없는 상태예요.' : '관측 데이터가 없어요.'}</p>
                      )}
                      {e.perAi.length > 0 && <RateDots rows={e.perAi} color={SOURCE_TYPE_INFO[e.type].color} caption={`${SOURCE_TYPE_INFO[e.type].label} 출처의 AI별 등장률`} />}
                      <div className="ev-domains">
                        <p className="group-label">확인할 수 있는 사이트 (이 분야 관측)</p>
                        {e.domains.length ? (
                          <ul>
                            {e.domains.slice(0, 5).map((d) => (
                              <li key={d.domain}>
                                {provider.isDemo ? (
                                  <span>{d.domain}</span>
                                ) : (
                                  <a href={`https://${d.domain}`} target="_blank" rel="noopener noreferrer">
                                    {d.domain}
                                    <span className="sr-only"> (새 창)</span>
                                  </a>
                                )}
                                <small>
                                  답변 {d.answers}개 · AI {Object.values(d.byModel).filter((v) => v > 0).length}곳
                                </small>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="fine">{e.outsideList ? '등장은 했지만 도메인 목록 밖이라 사이트를 알 수 없어요.' : '관측된 사이트가 없어요.'}</p>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}

              {recipe.warnings.length > 0 && (
                <>
                  <h3 className="res-h3">데이터 기반 경고</h3>
                  <ul className="warnings">
                    {recipe.warnings.map((w, i) => (
                      <li key={i} className={`w-${w.kind}`}>
                        <span aria-hidden="true">⚠</span> {w.text}
                      </li>
                    ))}
                  </ul>
                </>
              )}

              <h3 className="res-h3">생성된 프롬프트</h3>
              <div className="prompt-box">
                <pre tabIndex={0} aria-label="생성된 프롬프트">
                  {recipe.prompt}
                </pre>
                <div className="prompt-actions">
                  <CopyButton text={recipe.prompt} label="프롬프트 복사" primary />
                  <CopyButton text={shareUrl} label="이 레시피 링크 복사" />
                </div>
              </div>
              <details className="why">
                <summary>조건마다 왜 들어갔나요? ({recipe.conditions.filter((c) => c.basis === 'data').length}개는 관측 데이터 반영)</summary>
                {BASIS_ORDER.map((b) => {
                  const list = recipe.conditions.filter((c) => c.basis === b);
                  if (!list.length) return null;
                  return (
                    <section key={b} className="why-group" aria-label={BASIS_LABEL[b]}>
                      <p className="why-head">
                        <span className={`basis-tag b-${b}`}>{BASIS_LABEL[b]}</span> <small>{BASIS_DESC[b]}</small>
                      </p>
                      <ul>
                        {list.map((c) => (
                          <li key={c.id}>
                            <b>{c.text}</b>
                            <small>{c.reason}</small>
                            <small className="why-src">근거: {c.source}</small>
                          </li>
                        ))}
                      </ul>
                    </section>
                  );
                })}
              </details>
              <p className="disclaimer">
                이 레시피는 지난 관측 기록을 바탕으로 질문을 다듬을 뿐이에요. 이 프롬프트가 AI의 출처 선택이나 답의 정확성을 바꾸는지는 아직 검증하지 않았어요. 출처는 직접 열어 확인해 주세요.
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
