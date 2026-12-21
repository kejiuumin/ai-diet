# AI DIET 데이터 구조와 실제 데이터 연결 설계

> 상태: **설계 문서 (실제 API 응답으로 아직 검증하지 않음)**.
> 근거는 GenRank.com 공개 API 문서(https://www.genrank.com/data/api, v2)의 서술뿐이다. 실제 응답을 받은 뒤
> 아래 "확인할 것"을 하나씩 확인하고 이 문서를 고친다. 응답 구조를 짐작해 코드로 먼저 만들지 않는다.

## 1. 전체 흐름

```
GenRank API ──(서버·CI에서만, 키 사용)──▶ 수집 스크립트 ──▶ 원본 보관(raw, 비공개)
                                                    │
                                                    ▼
                                         변환(normalize) ──▶ 정적 JSON(public data) ──▶ 브라우저
                                                                                      │
                                                         realProvider(정적 JSON 읽기) ◀┘
                                                                  │
                                                         checkDiet(검증) ──▶ 통계(stats) ──▶ 화면·레시피
```

- 브라우저는 **GenRank API를 부르지 않는다.** API 문서: "Call the API from a server. There are no CORS headers ... a key placed in a page would be public."
- 화면은 `DataProvider`만 안다. 지금은 `demoProvider`, 실제 연결 때는 정적 JSON을 읽는 `realProvider`로 `src/data/provider.ts` 한 줄을 바꾼다.

## 2. DataProvider 인터페이스 (`src/data/model.ts`)

| 메서드 | 돌려주는 것 | 비고 |
|---|---|---|
| `isDemo` | DEMO 여부 | true면 화면에 DEMO 띠·태그, DEMO 도메인은 프롬프트에 넣지 않음 |
| `loadMeta()` | `DataMeta` (기간, 출처, 전체 분야 수, 첫 화면 분야) | |
| `loadCategories()` | `CategoryNode[]` (분야 계층, 표본 요약, 볼 수 있는 지표) | 622개여도 한 번에 받고, 색인(`domain/catalog.ts`)은 브라우저에서 한 번 만든다 |
| `loadDiet(key)` | `CategoryDiet` 또는 `null`(데이터 없음) | 실패하면 Promise reject → 화면은 '불러오기 실패' |

### demoProvider와 realProvider
| | demoProvider (지금) | realProvider (계획) |
|---|---|---|
| 자료 | 코드로 만든 예시(이름에 "(예시)", 기간에 "(DEMO)", 도메인은 `.example`) | 수집·변환한 정적 JSON |
| 시험 사례 | `demo-case-*` (빈 표본·수치 모순·기간 불일치·누락·형식 오류·실패) | 없음 (단위 테스트로 대신) |
| 실패 | `demo-case-error`만 일부러 실패 | 네트워크·파일 없음 → reject |
| `isDemo` | true | false |

## 3. API 응답 → 내부 모델 변환

변환은 **수집 쪽(서버·CI)**에서 한다. 브라우저에는 변환된 결과만 보낸다.

### 3-1. 분야 식단 (`/categories/{key}/citations?language=ko&limit=50&urls=0`)
문서에 적힌 필드 → 내부 필드

| API (문서) | 내부 | 메모 |
|---|---|---|
| `category.key`, `name_ko`, `level` | `CategoryNode.key`, `name`, `level` | `parent`는 `/categories`의 `parent_key` |
| `week_start` | `CategoryDiet.weekStart` | 일요일 YYYY-MM-DD. NULL이면 "아직 인용 없음" → `loadDiet`가 `null` |
| `answers[].model_id` | `AiObservation.model.id` | 이름은 `/models`의 `name` |
| `answers[].asked` | `asked` | 질문 칸 수 (답이 없었던 칸 포함) |
| `answers[].answers` | `answers` | **등장률의 분모** |
| `answers[].cited_answers` | `citedAnswers` | |
| `types[].by_model[].responses` | `presence[type]` | **등장률의 분자** ("responses counts an answer once however many sites of the type it cites") |
| `domains[].domain`, `type`, `responses` | `DomainObservation.domain`, `type`, `answers` | 상위 `limit`개(최대 50)만 |
| `domains[].by_model[].responses` | `byModel[model_id]` | |
| `/models`의 패널 | `CategoryDiet.panel` | 그 주에 측정한 AI 목록. 빠진 AI를 알리는 데 쓴다 |

**확인할 것 (실제 응답으로)**
1. `types[].by_model[].answers`와 `answers[].answers`가 같은 값인지. 문서는 앞의 것을 "the denominator of the share", `asked`를 "the denominator of the public sources page"라고 적는다. AI DIET의 등장률은 **답변(answers)** 을 분모로 쓰므로, GenRank 공개 출처 페이지의 숫자(분모 asked)와 다를 수 있다. 화면에 분모를 명시한다.
2. `answers[]`가 "Empty for weeks kept before 18 October 2026"인 주를 어떻게 처리할지 (그 주는 수집하지 않는다).
3. 패널이 바뀐 주(문서: 2026-12-06 6개 표면)를 섞지 않는지.

### 3-2. 구성비·편식 지수
- 구성비(유형별 인용 수 ÷ 전체 인용 수)는 분야 집계(`/citations`)로는 **계산할 수 없다**. 집계는 '그 유형을 인용한 답변 수'만 주고, 한 답변이 같은 유형을 몇 번 인용했는지는 주지 않는다.
- 필요한 것: 질문 단위 응답(`/questions/{slug}/results` 또는 `/questions/results`)의 `responses[].citations[].type`.
- **위험:** 문서는 이 `type`을 "NULL until classification ships (REVAMP 6.3)"라고 적는다. 분류가 비어 있으면 구성비를 만들 수 없다. 실제 응답에서 `type`이 채워져 있는지 먼저 확인한다.
- 비용: `/questions/results`는 질문 1개당 일일 할당량 1을 쓴다. 분야 하나에 질문이 수십 개면 분야 몇 개만 가능하다. 그래서 구성비는 "질문 단위 데이터가 있는 분야에만" 보여 주고 (`CategoryNode.metrics.composition`), 나머지 분야에는 계산하지 않는다.

## 4. 데이터 검증 (`src/data/validate.ts`)

| 단계 | 처리 | 근거 |
|---|---|---|
| 구조 | 분야 key·name, 기간, AI 목록이 없으면 **화면 멈춤**(fatal) | 그릴 수 없음 |
| AI별 누락·범위 | 답변 수가 없거나 0 이상 정수가 아니면 그 AI 제외(error) | 정의상 개수 |
| AI별 관계 | `cited_answers ≤ answers ≤ asked`, `responses ≤ cited_answers` 위반 시 제외 | 문서의 정의 (부분집합) |
| 유형 누락 | 빠진 유형은 **0이 아니라 null('자료 없음')** | 0건과 모름을 구분 |
| 중복 | 같은 AI·같은 도메인(대소문자 무시)은 뒤의 것 제외 | |
| 기간 | `week_start` 형식(일요일 YYYY-MM-DD) 경고, AI끼리 기간이 다르면 비교 금지 | 문서 표기 |
| AI 표본 | 패널에 있는데 자료가 없는 AI, 답이 0인 AI, 표본 차이 경고 | |
| 도메인 | 형식 오류는 그 도메인만 제외. 도메인 수치와 유형 등장률이 어긋나면 **경고만** | 문서가 직접 보장하지 않고, 분류 보정으로도 생김 |

화면: 오류는 "표시에서 뺀 자료", 경고는 "주의할 점"으로 나누고 종류(빠진 값·범위 오류·수치 관계·중복·기간·AI 표본·도메인 목록)별로 묶는다.

## 5. 등장률 계산 (`src/domain/stats.ts`)
1. AI 한 곳: `p = presence[type] / answers`, Wilson 90% 구간.
2. AI 합산(레시피 '전체'): 분자·분모를 더하되, 같은 질문에 대한 여러 AI의 답변은 독립이 아니므로 구간과 표본 판정은 **유효 표본 = 가장 많이 답한 AI의 답변 수**로 계산한다(보수적).
3. 표본 수준: 답변 30개 미만 표본 부족, 30~79 제한적, 80 이상 충분. **잠정 기준**.
4. 등급: 구간 상한 5% 미만 거의 없음 / 15% 미만 드물게 / 하한 30% 이상 자주 / 구간 전체가 15~30% 중간 / 걸치면 판단 보류. **잠정 기준**.
5. AI끼리 판정이 엇갈리면(자주 ↔ 드물게, 구간이 겹치지 않음) 합산 결과와 별도로 알린다.

**미해결 (실데이터 분포를 본 뒤 정한다)**
- 경계값 5/15/30%, 표본 30/80개, 쏠림 60%, 기타 50%, 인용 없음 20%.
- 유효 표본 가정: 질문 안 상관을 1로 보는 가장 보수적인 가정이다. 실제 상관을 모르므로 구간이 지나치게 넓을 수 있다.
- 같은 틀로 반복되는 질문(군집)이 많은 분야는 AI 한 곳의 구간도 실제보다 좁을 수 있다. 질문 단위 자료 없이는 보정할 수 없다.

## 6. 갱신 주기와 캐시
- GenRank 한국어 지수는 매주 측정한다. 주는 일요일 00:00 KST에 시작하고, "a week's numbers are final once /runs?language=ko reports that run as completed."
- 계획: `/runs`로 완료를 확인한 뒤에만 그 주를 수집한다. 수집 결과는 `data/{week_start}/`처럼 **주 단위 폴더**에 쌓고, 화면은 `manifest.json`이 가리키는 주를 읽는다.
- 서버 캐시: 응답은 `ETag`를 주므로 다시 받을 때 `If-None-Match`로 304를 받을 수 있다(문서). 304가 할당량을 쓰는지는 **확인할 것**.
- 브라우저 캐시: 정적 JSON 파일 이름에 주를 넣어(바뀌지 않는 파일) 오래 캐시하고, `manifest.json`만 짧게 캐시한다.

## 7. API 키 보호
- 키는 **수집하는 쪽에만** 둔다: 로컬은 `.env`(커밋 안 함), CI는 저장소 Secret. 화면 코드·정적 JSON·로그에 남기지 않는다.
- 수집 원본(`collect/raw/`)은 `.gitignore`로 공개 저장소에서 뺀다. 공개하는 것은 변환한 집계뿐이다.
- 지금 공개 저장소의 코드에는 키를 읽는 코드가 없다.

## 8. 실패와 일부 누락
| 상황 | 수집 쪽 | 화면 |
|---|---|---|
| 429 RATE_LIMITED / QUOTA_EXCEEDED | 즉시 멈춤, 자동 재시도 안 함(그 주는 다음에 이어서) | 마지막으로 완성된 주를 그대로 보여 줌 |
| 503 (stale 응답 포함) | `X-GenRank-Stale`가 있으면 그 사실을 기록 | 기간 옆에 "이전 계산값" 표시(계획) |
| 404 WEEK_NOT_MEASURED / `week_start` NULL | 그 분야는 데이터 없음 | '아직 관측 데이터가 없어요' |
| 분야 일부만 수집 | `manifest`에 분야별 상태 | 분야 탐색에서 '데이터 없음'으로 표시 |
| 형식 오류 | 원본은 보관, 변환에서 제외하고 기록 | `checkDiet`가 한 번 더 걸러 냄 |

## 9. 출처와 측정 모델 표기
- 모든 화면 하단과 공유 카드에 "데이터 출처: GenRank.com" (문서: "name GenRank.com as the source").
- 분야 화면에 관측 기간(주), 분모(AI 답변), AI별 답변 수, 측정 AI 목록을 적는다.
- AI 이름은 `/models`의 `name`을 그대로 쓰고, 패널(`weight`, `effective_from`)이 바뀐 주는 비교하지 않는다.
- 방법 버전: `/methodology`의 `current.version`을 `manifest`에 기록한다(계획).

## 10. 데이터 버전과 관측 기간
- `manifest.json`(계획): `{ week_start, generated_at, api_version, methodology_version, panel[], categories: { key: status } }`.
- 화면의 기간 표기는 `week_start`에서 만든다(`YYYY-MM-DD 주`). 기간 비교는 문구가 아니라 `week_start`로 한다(`checkDiet`의 `periodKey`).
- 지난 주와의 비교는 하지 않는다(이번 범위 아님). 같은 주 자료끼리만 비교한다.

## 11. 연결 전 체크리스트
- [ ] 확인 호출로 할당량 차감 방식, 응답 구조, 한도 확인 (사용자 승인 필요)
- [ ] `types[].by_model[].answers` = `answers[].answers` 여부 확인
- [ ] 질문 단위 `citations[].type`이 채워져 있는지 확인 (구성비 가능 여부)
- [ ] 분야별·AI별 표본 분포와 결측률 분석 → 경계값 재검토 (등급은 그 뒤에)
- [ ] 변환 스크립트와 `realProvider` 작성, 실제 응답 일부를 단위 테스트 고정 자료로 (원본 대신 축약본)
- [ ] 화면의 분모 표기를 실제 정의에 맞게 확인
