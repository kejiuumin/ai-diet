// AI별 정보 영양 성분표 묶음.
// - 넓은 화면: 성분표를 격자로 모두 펼친다 (기존 정보 밀도 유지).
// - 좁은 화면(640px 이하): AI마다 한 줄 요약(표본·표본 수준·많이 등장한 유형 3개·주의)을 먼저 보여 주고,
//   누르면 그 AI의 성분표 전체가 펼쳐진다. 가로 넘기기보다 접기를 고른 이유: 화면 읽기 프로그램과 키보드로
//   AI 6곳을 순서대로 훑기 쉽고, 접힌 상태에서도 AI끼리 숫자를 위아래로 견줄 수 있다.
import { useState } from 'react';
import type { CheckedAi } from '../data/validate';
import { SOURCE_TYPE_INFO } from '../domain/sourceTypes';
import { useMedia } from '../hooks/useMedia';
import { LevelBadge } from './Badges';
import { NutritionLabel } from './NutritionLabel';
import { share } from './format';
import { NARROW, labelSummary } from './labelSummary';

export function LabelDeck({ ais }: { ais: CheckedAi[] }) {
  const narrow = useMedia(NARROW);
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  if (!narrow)
    return (
      <div className="labels">
        {ais.map((a) => (
          <NutritionLabel key={a.obs.model.id} ai={a} />
        ))}
      </div>
    );

  const all = open.size === ais.length;
  const toggle = (id: string, on: boolean) =>
    setOpen((s) => {
      const n = new Set(s);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });
  return (
    <div className="deck">
      <div className="deck-bar">
        <p className="fine">AI마다 요약을 먼저 보여 드려요. 누르면 성분표 전체가 펼쳐져요.</p>
        <button type="button" className="btn small ghost" aria-pressed={all} onClick={() => setOpen(all ? new Set() : new Set(ais.map((a) => a.obs.model.id)))}>
          {all ? '모두 접기' : '모두 펼치기'}
        </button>
      </div>
      <ul className="deck-list">
        {ais.map((a) => {
          const id = a.obs.model.id;
          const { top, missing } = labelSummary(a);
          return (
            <li key={id}>
              <details className="deck-item" open={open.has(id)} onToggle={(e) => toggle(id, (e.currentTarget as HTMLDetailsElement).open)}>
                <summary>
                  <span className="deck-head">
                    <b className="deck-ai">{a.obs.model.name}</b>
                    <LevelBadge level={a.level} />
                  </span>
                  <span className="deck-sample">
                    {a.status === 'invalid' ? '자료 오류로 표시하지 않음' : a.status === 'no-answers' ? '답한 기록 없음' : `답변 ${a.obs.answers}개 (인용 ${a.obs.citedAnswers}개)`}
                  </span>
                  {top.length > 0 && (
                    <span className="deck-top">
                      <span className="sr-only">많이 등장한 유형: </span>
                      {top.map((x) => (
                        <span key={x.type}>
                          <i style={{ background: SOURCE_TYPE_INFO[x.type].color }} aria-hidden="true" />
                          {SOURCE_TYPE_INFO[x.type].label} <b>{share(x.k, x.n)}</b>
                        </span>
                      ))}
                    </span>
                  )}
                  {missing > 0 && <span className="deck-warn">⚠ 유형 {missing}개 자료 없음</span>}
                </summary>
                <NutritionLabel ai={a} />
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
