<!-- review-md:v1 head=73686d858397 fixes=28 reverts=0 records=0 blocks=0 -->
# 리뷰 이력 (자동 생성 — 손으로 고치지 않음)

`review-md.py build`가 git 이력(과 비공개 모드의 검토 기록)에서 다시 만든 파일입니다. REVIEW.md 규칙을 쓰기 위한 근거이며 합치기·위험 판단의 입력이 아닙니다 (위험 경로 목록은 따로 만들거나 손으로 관리하지 않습니다).

## 자주 고친 곳

점수 = 되돌림 3 + 긴급 수정 2 + 수정 1 + 회귀 1(수정 직전 10개 변경 안에 같은 파일을 바꾼 일반 변경이 있음) + 검토 차단 1(최대 3), 최근 절반은 2배. 점수 3 이상이고 사건 2건 이상만 적습니다. 한 커밋에서 2줄 이하만 바뀐 파일(판 번호 올림 등)은 사건으로 세지 않고, 같은 사건에서 나온 파일은 한 행으로 묶습니다. 분류는 정적 위험 경로 규칙과 겹치는지만 표시합니다.

| 파일 | 점수 | 사건 | 함께 고친 시험 | 분류 |
|---|---|---|---|---|
| `workers/assistant/src/chat-stream.ts`, `workers/assistant/wrangler.toml` | 8 | 수정 4 · 회귀 4 | `workers/assistant/src/chat-stream.test.ts`, `workers/assistant/src/index.test.ts` | 이력만 |
| `workers/assistant/src/types.ts` | 8 | 수정 3 · 회귀 3 | `workers/assistant/eval/safety.eval.test.ts`, `workers/assistant/src/chat-stream.test.ts` | 이력만 |
| `src/api/registry.ts` | 6 | 수정 2 · 회귀 1 | `src/api/registry.test.ts`, `src/components/AirLensMark.test.tsx` | 이력만 |
| `src/components/chat/ChatPanel.tsx`, `workers/assistant/src/index.ts`, `workers/assistant/eval/baseline.json` 외 1개 | 6 | 수정 2 · 회귀 2 | `workers/assistant/eval/safety.eval.test.ts`, `src/api/assistant.test.ts` | 이력만 |
| `src/components/fluid/capsule/AqiCapsule.tsx` | 6 | 수정 3 · 회귀 2 | `src/components/fluid/capsule/AqiCapsule.test.tsx`, `src/App.test.tsx` | 이력만 |
| `src/components/home/HomeHero.tsx` | 6 | 수정 2 · 회귀 1 | `src/components/home/HomeHero.test.tsx`, `src/components/content/StateChip.test.tsx` | 이력만 |
| `src/components/weather/WeatherHero.tsx` | 6 | 수정 2 · 회귀 1 | `src/components/weather/WeatherHero.test.tsx`, `src/components/home/HomeHero.test.tsx` | 이력만 |
| `src/lib/config/globeOntology.ts` | 6 | 수정 2 · 회귀 1 | `src/components/globe/observatory/atmosphericViewModel.test.ts`, `src/components/globe/views/GlobeTableView.test.tsx` | 이력만 |
| `workers/assistant/eval/generate.ts` | 6 | 수정 3 · 회귀 3 | `workers/assistant/eval/generate.test.ts`, `workers/assistant/src/chat-stream.test.ts` | 이력만 |
| `src/App.tsx` | 4 | 수정 2 | `src/App.test.tsx`, `src/components/chat/ChatMessageBubble.test.tsx` | 이력만 |
| `src/components/weather/CitySearch.tsx` | 4 | 수정 2 | `src/components/home/HomeHero.test.tsx`, `src/components/weather/CitySearch.test.tsx` | 이력만 |
| `src/content/methodologySections.ts` | 4 | 수정 2 | `src/components/globe/observatory/atmosphericViewModel.test.ts`, `src/components/globe/views/GlobeTableView.test.tsx` | 이력만 |
| `src/lib/config/dataSources.ts` | 4 | 수정 2 · 회귀 2 | `src/api/airQualityGrid.test.ts`, `src/components/fluid/capsule/AqiCapsule.test.tsx` | 이력만 |
| `.github/workflows/assistant-generation-smoke.yml` | 3 | 수정 3 | `workers/assistant/src/chat-stream.test.ts`, `workers/assistant/src/index.test.ts` | 이력만 |
| `src/api/gridSnapshot.ts` | 3 | 수정 2 | `src/api/gridSnapshot.test.ts`, `src/lib/config/aqi.test.ts` | 이력만 |

## 있었던 일

되돌림·긴급 수정 기록이 없습니다.

## 근거

- 기간: 2026-08-26 ~ 2026-11-16 (첫 부모 이력 110개, 봇 제외)
- 사건: 수정 28 (긴급 포함) · 되돌림 0 · 검토 기록 0
- 출처: git 첫 부모 이력
- 생성기: review-md.py v1
