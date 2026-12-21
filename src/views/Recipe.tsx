// USE · 나만의 정보 레시피: 알고 싶은 것 → (분야) → 목적 → 원하는 정보 특성 → 쓸 AI → 질문 레시피.
// 관측은 분야 → 상위 분야 → AI 전체 성향 순으로, 판단할 수 있는 가장 가까운 단계에서 가져온다.
import { useEffect, useMemo, useState } from 'react';
import { provider } from '../data/provider';
import type { CategoryNode } from '../data/model';
import { SOURCE_TYPE_INFO, type SourceType } from '../domain/sourceTypes';
import { TIER_INFO } from '../domain/labels';
import { RULES, categoryLevel } from '../domain/stats';
import {
  buildRecipe,
  previewTiers,
  BASIS_LABEL,
  EXPLAIN_LEVELS,
  EXTRAS,
  GOALS,
  GOAL_INFO,
  LEVEL_LABEL,
  levelText,
  MAX_AVOID,
  MAX_TYPES,
  SELECTABLE_TYPES,
  type Basis,
  type Extra,
  type ExplainLevel,
  type Goal,
  type RecipeInput,
  type RecipeSources,
} from '../domain/recipe';
import { affinity, summarize } from '../domain/profile';
import { buildCatalog, nearestGraded, suggestCategories } from '../domain/catalog';
import { CategoryPicker } from '../components/CategoryPicker';
import { RateDots } from '../components/RateDots';
import { CopyButton } from '../components/CopyButton';
import { LevelBadge, TierBadge, DemoTag } from '../components/Badges';
import { Loading } from '../components/States';
import { pct, rangeText, share } from '../components/format';
import { useDiet } from '../hooks/useDiet';
import { useProfiles } from '../hooks/useProfiles';
import { href, replaceParams } from '../route';

const BASIS_ORDER: Basis[] = ['data', 'user', 'goal', 'category', 'safety'];
const BASIS_DESC: Record<Basis, string> = {
  data: 'GenRank.com 관측으로 정해진 조건',
  user: '직접 고른 조건 (관측으로 검증하지 않음)',
  goal: '고른 정보 목적에 따라 들어간 조건',
  category: '고른 분야의 성격에 따라 들어간 조건',
  safety: '모든 레시피에 들어가는 기본 안전 조건',
};
const isGoal = (x: string | null): x is Goal => !!x && (GOALS as string[]).includes(x);
const typeList = (s: string | null, max: number) =>
  (s ?? '')
    .split(',')
    .filter((t): t is SourceType => (SELECTABLE_TYPES as string[]).includes(t))
    .slice(0, max);

export default function Recipe({ categories, params }: { categories: CategoryNode[]; params: URLSearchParams }) {
  const [key, setKey] = useState(params.get('c') ?? '');
  const node = categories.find((c) => c.key === key);
  const [goal, setGoal] = useState<Goal>(isGoal(params.get('g')) ? (params.get('g') as Goal) : 'explore');
  const [types, setTypes] = useState<SourceType[]>(typeList(params.get('t'), MAX_TYPES));
  const [avoid, setAvoid] = useState<SourceType[]>(typeList(params.get('v'), MAX_AVOID).filter((t) => !typeList(params.get('t'), MAX_TYPES).includes(t)));
  const [level, setLevel] = useState<ExplainLevel>((EXPLAIN_LEVELS.find((l) => l.id === params.get('l'))?.id ?? 'general') as ExplainLevel);
  const [extras, setExtras] = useState<Extra[]>((params.get('x') ?? '').split(',').filter((x): x is Extra => EXTRAS.some((e) => e.id === x)));
  const [target, setTarget] = useState(params.get('ai') ?? params.get('a') ?? 'all');
  const [useDomains, setUseDomains] = useState(params.get('d') === '1');
  // 빠른 모드(질문 → 원하는 출처 → AI)가 기본. 자세한 조건이 주소에 있으면 자세히 모드로 연다
  const [mode, setMode] = useState<'quick' | 'full'>(params.get('m') === 'full' || ['g', 'v', 'l', 'x', 'd'].some((k) => params.get(k)) ? 'full' : 'quick');
  // 질문 내용은 개인적인 글일 수 있어 주소에 넣지 않는다
  const [question, setQuestion] = useState('');

  const st = useDiet(key);
  const parentNode = node && categoryLevel(node.sample) === 'insufficient' ? nearestGraded(node, categories) : null;
  const parentSt = useDiet(parentNode?.key ?? '');
  const prof = useProfiles();
  const profiles = prof.kind === 'ok' ? prof.data : null;
  const catalog = useMemo(() => buildCatalog(categories), [categories]);
  const suggestions = useMemo(() => suggestCategories(catalog, question).filter((e) => e.node.key !== key), [catalog, question, key]);

  const checked = st.kind === 'ok' ? st.result : null;
  const parent = parentSt.kind === 'ok' ? parentSt.result : null;
  const models = profiles ? profiles.profiles.map((p) => ({ id: p.id, name: p.name, collection: p.collection })) : (checked?.ais.filter((a) => a.status === 'ok').map((a) => ({ ...a.obs.model, collection: '' })) ?? []);
  const targetOk = target === 'all' || models.some((m) => m.id === target);
  const tgt = targetOk ? target : 'all';
  const targetModel = models.find((m) => m.id === tgt);
  const sources: RecipeSources = {
    category: checked,
    categoryName: node?.name ?? '',
    categoryPurpose: node?.purpose ?? null,
    parent,
    parentName: parentNode?.name ?? '',
    profiles,
    period: profiles ? `${profiles.weekStart} 주` : '',
    demo: provider.isDemo,
  };
  const input: RecipeInput = { goal, types, avoid, level, extras, target: tgt, question, useDomains };
  const recipe = buildRecipe(input, sources);
  const preview = previewTiers(sources, tgt);
  const near = profiles ? affinity(profiles.profiles, types, avoid) : [];
  const targetProfile = profiles?.profiles.find((p) => p.id === tgt);
  const complement = targetProfile
    ? (() => {
        const s = summarize(targetProfile);
        return [...new Set([...s.rare, ...s.less].map((x) => x.type))];
      })()
    : [];

  const urlState = { c: key, g: goal === 'explore' ? '' : goal, t: types.join(','), v: avoid.join(','), l: level === 'general' ? '' : level, x: extras.join(','), a: tgt === 'all' ? '' : tgt, d: useDomains ? '1' : '', m: mode === 'full' ? 'full' : '' };
  // 선택이 바뀔 때마다 주소를 갱신한다 (새로고침·공유해도 같은 조건)
  const urlKey = JSON.stringify(urlState);
  useEffect(() => replaceParams('recipe', JSON.parse(urlKey)), [urlKey]);
  const shareUrl = `${location.origin}${location.pathname}${href('recipe', urlState)}`;

  const toggleType = (t: SourceType) => {
    setAvoid((cur) => cur.filter((x) => x !== t));
    setTypes((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : cur.length >= MAX_TYPES ? cur : [...cur, t]));
  };
  const toggleAvoid = (t: SourceType) => {
    setTypes((cur) => cur.filter((x) => x !== t));
    setAvoid((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : cur.length >= MAX_AVOID ? cur : [...cur, t]));
  };
  const toggleExtra = (x: Extra) => setExtras((cur) => (cur.includes(x) ? cur.filter((y) => y !== x) : [...cur, x]));
  const addComplement = () => {
    setAvoid((cur) => cur.filter((x) => !complement.includes(x)));
    setTypes((cur) => [...new Set([...cur, ...complement])].slice(0, MAX_TYPES));
  };

  const dataNote =
    key && st.kind === 'none'
      ? `${node?.name ?? '이'} 분야는 이번 주 관측 데이터가 없어요.`
      : st.kind === 'fatal'
        ? '이 분야의 자료에 오류가 있어 분야 관측을 쓰지 않았어요.'
        : st.kind === 'error' || prof.kind === 'error'
          ? '관측 데이터 일부를 불러오지 못했어요.'
          : null;
  const loading = (!!key && st.kind === 'loading') || prof.kind === 'loading' || (!!parentNode && parentSt.kind === 'loading');


  const questionBlock = (
    <>
            <div className="field">
              <label className="field-label" htmlFor="rc-q">
                무엇을 알고 싶으세요? <small>(주소에 저장하지 않아요)</small>
              </label>
              <textarea id="rc-q" rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="예: 처음 사는 사람에게 맞는 무선 이어폰을 비교해 줘" />
            </div>
            {suggestions.length > 0 && (
              <div className="suggest" role="group" aria-label="관련 분야 후보">
                <p className="group-label">이름이 겹치는 분야예요. 고르면 그 분야 관측을 근거로 써요.</p>
                <ul>
                  {suggestions.map((e) => (
                    <li key={e.node.key}>
                      <button type="button" className="btn small ghost" onClick={() => setKey(e.node.key)}>
                        {e.node.name} <small>{e.pathText}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
    </>
  );
  const complementBlock = (
    <>
            {complement.length > 0 && targetModel && (
              <div className="complement">
                <p>
                  <b>{targetModel.name}</b>가 전체 관측에서 거의 인용하지 않았거나 다른 AI보다 꾸준히 적게 인용한 유형: {complement.map((t) => SOURCE_TYPE_INFO[t].label).join(', ')}
                </p>
                <button type="button" className="btn small" onClick={addComplement}>
                  이 유형들을 더 원하는 출처로 넣기
                </button>
              </div>
            )}
    </>
  );
  const targetBlock = (
            <div className="field">
              <label className="field-label" htmlFor="rc-target">
                붙여 넣을 AI
              </label>
              <select id="rc-target" value={tgt} onChange={(e) => setTarget(e.target.value)} disabled={!models.length}>
                <option value="all">{profiles ? '정하지 않음 (대화형 AI 중 가장 드물게 인용한 곳 기준)' : '정하지 않음 (가장 드물게 인용한 AI 기준)'}</option>
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                    {m.collection === 'serp' ? ' (검색형)' : ''}
                  </option>
                ))}
              </select>
              <small className="hint">{profiles && tgt === 'all' && '검색 결과에 붙는 검색형 AI는 프롬프트를 넣는 방식이 아니라 기준에서 뺐어요. '}GenRank.com이 측정한 모델·환경이에요. 여러분이 쓰는 앱과 모델이나 설정이 다를 수 있어요.</small>
              {targetModel?.collection === 'serp' && (
                <p className="notice">
                  {targetModel.name}는 검색 결과 화면에 붙는 AI 요약이라, 긴 프롬프트를 넣는 방식이 아니에요. 이 AI의 관측은 "검색하면 어떤 출처가 주로 나오는지" 참고로 보시고, 프롬프트는 대화형 AI에 쓰세요.
                </p>
              )}
            </div>
  );
  const quickForm = (
    <form className="recipe-form" onSubmit={(e) => e.preventDefault()} aria-label="레시피 조건 (빠른 모드)">
      <fieldset className="step">
        <legend>
          <span className="step-no">1</span> 알고 싶은 것
        </legend>
        {questionBlock}
        {node && (
          <p className="step-note">
            근거로 쓸 분야: <b>{node.name}</b>{' '}
            <button type="button" className="btn small ghost" onClick={() => setKey('')}>
              분야 빼기
            </button>
          </p>
        )}
      </fieldset>
      <fieldset className="step">
        <legend>
          <span className="step-no">2</span> 더 원하는 출처 <small>최대 {MAX_TYPES}개</small>
        </legend>
        {complementBlock}
        <div className="options cols-2">
          {SELECTABLE_TYPES.map((t) => {
            const on = types.includes(t);
            return (
              <label key={t} className={`opt ${on ? 'on' : ''}`}>
                <input type="checkbox" checked={on} disabled={!on && types.length >= MAX_TYPES} onChange={() => toggleType(t)} />
                <span>
                  <b>
                    <i className="swatch" style={{ background: SOURCE_TYPE_INFO[t].color }} aria-hidden="true" />
                    {SOURCE_TYPE_INFO[t].label}
                  </b>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <fieldset className="step">
        <legend>
          <span className="step-no">3</span> 쓸 AI
        </legend>
        {targetBlock}
      </fieldset>
      <p className="step-note">
        정보 목적, 줄이고 싶은 출처, 설명 수준 같은 조건은{' '}
        <button type="button" className="btn small ghost" onClick={() => setMode('full')}>
          자세히 모드
        </button>
        에서 고를 수 있어요.
      </p>
    </form>
  );

  return (
    <div className="recipe">
      <p className="kicker use">USE · 나만의 정보 레시피</p>
      <h1>원하는 정보를 얻기 위한 질문 설계하기</h1>
      <p className="lead">
        알고 싶은 것과 원하는 출처를 고르면, AI들이 <b>실제로 어떤 출처를 인용해 왔는지</b>에 맞춰 조건의 세기와 확인 방법이 달라지는 질문을 만들어 드려요. ChatGPT, Gemini, Claude 같은 대화형 AI에 붙여 넣어 쓰세요.
      </p>

      <div className="mode-switch" role="group" aria-label="레시피 모드">
        <button type="button" className={`btn small ${mode === 'quick' ? 'primary' : 'ghost'}`} aria-pressed={mode === 'quick'} onClick={() => setMode('quick')}>
          빠른 모드 <small>3단계</small>
        </button>
        <button type="button" className={`btn small ${mode === 'full' ? 'primary' : 'ghost'}`} aria-pressed={mode === 'full'} onClick={() => setMode('full')}>
          자세히 <small>모든 조건과 근거</small>
        </button>
      </div>

      <div className="recipe-grid">
        {mode === 'quick' ? quickForm : (
        <form className="recipe-form" onSubmit={(e) => e.preventDefault()} aria-label="레시피 조건">
          <fieldset className="step">
            <legend>
              <span className="step-no">1</span> 알고 싶은 것
            </legend>
            {questionBlock}
          </fieldset>

          <fieldset className="step">
            <legend>
              <span className="step-no">2</span> 분야 <small>(선택)</small>
            </legend>
            <CategoryPicker categories={categories} value={key} onChange={(k) => setKey(k)} />
            {node ? (
              <p className="step-note">
                <LevelBadge level={categoryLevel(node.sample)} title /> {node.sample ? `AI별 답변 ${node.sample.min}~${node.sample.max}개` : '이번 주 관측 데이터 없음'}
                {parentNode && ` · 답변이 적어 상위 분야 '${parentNode.name}' 관측을 함께 써요`}
              </p>
            ) : (
              <p className="step-note">분야를 고르지 않으면 AI 전체 성향(모든 분야 합산)을 근거로 써요.</p>
            )}
          </fieldset>

          <fieldset className="step">
            <legend>
              <span className="step-no">3</span> 어디에 쓰나요?
            </legend>
            <div className="options cols-2">
              {GOALS.map((g) => (
                <label key={g} className="opt">
                  <input type="radio" name="goal" checked={goal === g} onChange={() => setGoal(g)} />
                  <span>
                    <b>{GOAL_INFO[g].label}</b>
                    <small>{GOAL_INFO[g].desc}</small>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="step">
            <legend>
              <span className="step-no">4</span> 원하는 정보의 특성
            </legend>
            {complementBlock}
            <p className="group-label">
              더 원하는 출처 <small>최대 {MAX_TYPES}개</small>
            </p>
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
                        {pv.level !== 'none' && pv.rate ? (
                          <>
                            {LEVEL_LABEL[pv.level]}: <span aria-hidden="true">{TIER_INFO[pv.tier].mark}</span> {TIER_INFO[pv.tier].label} ({pct(pv.rate.p)}
                            {tgt === 'all' ? `, 가장 적은 ${pv.basisAi}` : ''})
                          </>
                        ) : (
                          '판단할 관측 없음'
                        )}
                      </small>
                    </span>
                  </label>
                );
              })}
            </div>
            <p className="group-label">
              줄이고 싶은 출처 <small>최대 {MAX_AVOID}개</small>
            </p>
            <div className="options cols-2">
              {SELECTABLE_TYPES.map((t) => {
                const on = avoid.includes(t);
                return (
                  <label key={t} className={`opt ${on ? 'on' : ''}`}>
                    <input type="checkbox" checked={on} disabled={!on && avoid.length >= MAX_AVOID} onChange={() => toggleAvoid(t)} />
                    <span>
                      <b>{SOURCE_TYPE_INFO[t].label}</b>
                    </span>
                  </label>
                );
              })}
            </div>
            <p className="step-note">'기타'는 성격이 정해지지 않은 묶음이라 고를 수 없어요. 한 유형을 양쪽에 함께 넣을 수는 없어요.</p>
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
          </fieldset>

          <fieldset className="step">
            <legend>
              <span className="step-no">5</span> 쓸 AI와 답변 방식
            </legend>
            {targetBlock}
            <p className="group-label">설명 수준</p>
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
            <p className="group-label">추가 조건</p>
            <div className="options">
              {EXTRAS.filter((x) => x.observable).map((x) => (
                <label key={x.id} className="opt">
                  <input type="checkbox" checked={extras.includes(x.id)} onChange={() => toggleExtra(x.id)} />
                  <span>
                    <b>{x.label}</b>
                  </span>
                </label>
              ))}
              <label className="opt">
                <input type="checkbox" checked={useDomains} onChange={(e) => setUseDomains(e.target.checked)} />
                <span>
                  <b>관측된 사이트를 프롬프트에 예시로 넣기</b>
                  <small>{provider.isDemo ? 'DEMO 도메인은 실제 사이트가 아니라 넣지 않아요' : '고른 분야에서 실제로 관측된 도메인만 넣어요'}</small>
                </span>
              </label>
            </div>
          </fieldset>
        </form>
        )}

        <section className="recipe-result" aria-label="레시피 결과">
          <h2 id="res-h">
            <span className="step-no">{mode === 'quick' ? 4 : 6}</span> 생성된 질문 레시피 {provider.isDemo && <DemoTag />}
          </h2>
          {loading ? (
            <Loading what="관측 근거를" />
          ) : (
            <>
              <ul className="summary-chips" aria-label="선택한 조건">
                <li>
                  <small>목적</small> {GOAL_INFO[goal].label}
                </li>
                <li>
                  <small>분야</small> {node?.name ?? '고르지 않음'}
                </li>
                <li>
                  <small>더 원함</small> {types.length ? types.map((t) => SOURCE_TYPE_INFO[t].label).join(', ') : '고르지 않음'}
                </li>
                {avoid.length > 0 && (
                  <li>
                    <small>줄임</small> {avoid.map((t) => SOURCE_TYPE_INFO[t].label).join(', ')}
                  </li>
                )}
                <li>
                  <small>AI</small> {targetModel?.name ?? '정하지 않음'}
                </li>
              </ul>
              {dataNote && <p className="notice">{dataNote}</p>}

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

              {recipe.warnings.length > 0 && (
                <>
                  <h3 className="res-h3">먼저 알아 둘 점</h3>
                  <ul className="warnings">
                    {recipe.warnings.map((w, i) => (
                      <li key={i} className={`w-${w.kind}`}>
                        <span aria-hidden="true">⚠</span> {w.text}
                      </li>
                    ))}
                  </ul>
                </>
              )}

              {mode === 'quick' ? (
                <p className="step-note">
                  {recipe.conditions.some((c) => c.basis === 'data') ? `관측 데이터로 정한 조건이 ${recipe.conditions.filter((c) => c.basis === 'data').length}개 있어요. ` : '판단할 관측이 없어 고른 조건만 넣었어요. '}
                  {!types.length && '원하는 출처를 고르면 그 AI의 관측에 맞춰 조건이 달라져요. '}
                  <button type="button" className="btn small ghost" onClick={() => setMode('full')}>
                    근거와 세부 조건 보기
                  </button>
                </p>
              ) : (
                <>
              <h3 className="res-h3">데이터 충분도</h3>
              <ul className="levels" aria-label="근거 단계별 자료">
                {recipe.levels.map((l) => (
                  <li key={l.level} className={l.enough ? 'ok' : 'weak'}>
                    <b>{LEVEL_LABEL[l.level]}</b> <span>{l.name || '–'}</span>
                    <small>
                      <span aria-hidden="true">{l.enough ? '● ' : '○ '}</span>
                      {!l.available
                        ? l.level === 'category'
                          ? node
                            ? '이번 주 관측 없음'
                            : '분야를 고르지 않음'
                          : l.level === 'parent'
                            ? '쓰지 않음'
                            : '없음'
                        : `${tgt === 'all' ? '가장 적은 AI의 ' : ''}답변 ${l.minAnswers?.toLocaleString()}개 · ${l.enough ? '판단에 쓸 수 있어요' : `기준 ${RULES.sample.limited}개 미만이라 판단에 쓰지 않아요`}`}
                    </small>
                  </li>
                ))}
              </ul>
              <p className="fine">
                관측은 이 순서로, 모든 AI의 답변이 기준 이상인 가장 가까운 단계에서 가져와요. AI 전체 성향은 분야 {profiles?.profiles[0]?.scope.categories ?? '–'}개 합산이라 고른 주제와 다를 수 있어요.
              </p>

              {types.length > 0 && (
                <>
                  <h3 className="res-h3">관측 근거</h3>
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
                            {levelText(e.level, e.levelName)} · {tgt === 'all' ? `가장 적게 인용한 ${e.basisAi}` : e.basisAi}의 답변 중 <b>{pct(e.rate.p)}</b>에 등장{' '}
                            <small>
                              (90% 범위 {rangeText(e.rate)}, 답변 {e.rate.n.toLocaleString()}개)
                            </small>
                          </p>
                        ) : (
                          <p className="ev-stat">
                            {e.perAi.length
                              ? `판단할 수 있는 관측이 없어요. ${node?.name ?? '이'} 분야: ${e.perAi.map((r) => `${r.name} ${r.rate ? share(r.rate.k, r.rate.n) : '자료 없음'}`).join(', ')}`
                              : '판단할 수 있는 관측이 없어요.'}
                          </p>
                        )}
                        {e.perAi.length > 1 && e.rate && <RateDots rows={e.perAi} color={SOURCE_TYPE_INFO[e.type].color} caption={`${SOURCE_TYPE_INFO[e.type].label} 출처의 AI별 등장률`} />}
                        {node && (
                          <div className="ev-domains">
                            <p className="group-label">확인할 수 있는 사이트 ({node.name} 분야 관측)</p>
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
                        )}
                      </article>
                    ))}
                  </div>
                </>
              )}

              {near.length > 0 && (
                <>
                  <h3 className="res-h3">출처 성향이 가까운 AI (참고)</h3>
                  <ol className="near">
                    {near.map((a) => (
                      <li key={a.id}>
                        <b>{a.name}</b>
                        <small>
                          {a.parts.map((p) => `${SOURCE_TYPE_INFO[p.type].label} ${pct(p.p)}${p.sign < 0 ? ' (줄일 유형)' : ''}`).join(' · ')}
                          {a.collection === 'serp' ? ' · 검색형 AI' : ''}
                        </small>
                      </li>
                    ))}
                  </ol>
                  <p className="fine">
                    순서 = 더 원하는 유형의 등장률 평균 − 줄이고 싶은 유형의 등장률 평균 (모든 분야 합산, {profiles?.weekStart} 주). 측정 환경의 기록일 뿐 추천이나 품질 평가가 아니고, 앞으로의 답을 보장하지 않아요.
                  </p>
                </>
              )}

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
                </>
              )}

              <section className="crosscheck" aria-labelledby="cc-h">
                <h3 id="cc-h" className="res-h3">
                  한 번 더 확인하기
                </h3>
                <ol>
                  <li>같은 프롬프트를 서로 다른 AI 두 곳에 넣어 보세요.</li>
                  <li>두 답변이 함께 인용한 출처와 한쪽만 인용한 출처를 나눠 보세요.</li>
                  <li>링크를 직접 열어, 주장과 출처 내용이 맞는지 확인하세요.</li>
                </ol>
              </section>
              <p className="disclaimer">
                이 레시피는 지난 관측 기록을 바탕으로 질문을 다듬을 뿐이에요. 출처 구성은 답의 정확성과 같지 않고, 이 프롬프트가 AI의 출처 선택이나 답의 정확성을 바꾸는지는 아직 검증하지 않았어요. 출처는 직접 열어 확인해 주세요.
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
