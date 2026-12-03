# zeta-recap — Claude Code 작업 규칙

zeta 웹(zeta-ai.io)에서 동작하는 크롬 익스텐션 "지난 이야기".
방에 다시 들어오면 지금까지의 이야기를 리캡 카드로 보여주고, 사이드패널에서 지난 이야기·인물·내 선택 기록을 보여준다.

- 기획·설계 결정·구현 명세는 `docs/DESIGN.md`에 있다. 작업 전에 해당 장을 읽는다.
- 단계는 DESIGN.md 14장 순서대로 하나씩 진행한다.
- 이 파일, DESIGN.md, 실제 zeta 동작이 서로 다르면 추측으로 메우지 않는다. 멈추고 아래 "막히면" 규칙을 따른다.

## 가장 중요한 것
이 과제는 코드보다 **결과물 설명서**(기획 의도, 어려웠던 점과 해결)로 평가된다.
그래서 어려운 문제는 사람이 판단해서 풀어야 한다. 혼자 우회해서 "어쨌든 돌아가게" 만들지 않는다.

## 막히면 멈추고 묻는다
아래 중 하나면 코드로 우회하지 말고 `docs/TROUBLESHOOTING.md`에 기록한 뒤, 선택지 2~3개와 장단점을 들고 사람에게 묻는다.
- zeta가 DESIGN.md와 다르게 동작한다
- DESIGN.md의 설계대로 하면 문제가 생긴다
- 같은 문제를 두 번 고쳤는데 여전히 안 된다
- 테스트를 통과시키려고 테스트나 요구를 바꾸고 싶어진다

기록 형식 (T1, T2 … 번호, 기각한 가설도 남긴다):
```
## T1. 한 줄 제목
- 증상:
- 가설:
- 원인:
- 해결: (사람이 고른 방향과 이유, 버린 선택지)
- 교훈: (반영한 규칙·테스트 위치)
```
AI가 잘못 짠 코드를 사람이 리뷰에서 잡았다면 `docs/ai-log.md`에 한 줄 남긴다.

## 스택
- WXT + React + TypeScript (strict), zod, Vitest, npm
- 런타임 의존성은 react, react-dom, zod만. 추가하려면 이유를 말하고 허락을 받는다.
- 별도 서버 없음. AI 리캡은 사용자가 옵션에 넣은 Gemini 키로 background에서만 호출한다.

## 구조 (자세한 건 DESIGN.md 8장)
- src/core/ — UI 무관 순수 함수: urls, schema, sse, text, store, recap-rule, panel, recap-ai, types. 테스트는 여기에 집중한다. gemini.ts만 예외로 fetch를 부른다(Gemini 호출과 재시도, background만 사용, 테스트는 fetch를 모킹).
- src/entrypoints/main-world.content.ts — MAIN world, document_start. fetch를 감싸 관찰만 한다. (WXT는 파일 이름이 `*.content.ts`여야 콘텐츠 스크립트로 등록한다. T3)
- src/entrypoints/content/ — 이벤트 검증·저장(방별 쓰기 큐), 재입장 감지, 리캡 카드(Shadow DOM). SPA 이동은 wxt:locationchange.
- src/entrypoints/background.ts — Gemini 호출(core/gemini.ts), key:check, 설치 시 패널 동작 설정.
- src/entrypoints/sidepanel/ — 활성 탭 URL(/[a-z]{2}/rooms/{id})로 현재 방 추적, 탭 3개, 상태 화면.
- src/entrypoints/options/ — 키 입력·확인, AI 동의(기본 꺼짐), 리캡 기준 시간, 로컬 데이터 지우기.
- src/ui/ — 카드와 패널이 함께 쓰는 React 조각(RecapView 등).
- public/icon/ — 확장 아이콘 PNG(직접 그린 책갈피 모양). WXT의 public 폴더는 src/가 아니라 저장소 루트 기준이다.
- fixtures/ — 합성 응답(DESIGN.md 부록 A). 실제 크리에이터 대사·유저 정보는 넣지 않는다.

## 관찰 대상 (이것 외의 URL은 손대지 않는다)
1. GET  https://api.zeta-ai.io/v1/rooms/{roomId}                      → { id, plot: { name, characters[{name, imageUrl}] } }
2. GET  https://api.zeta-ai.io/v1/rooms/{roomId}/messages?...          → { messages[], nextCursor, prevCursor }, 오래된 순, isIntro 포함
3. POST https://api.zeta-ai.io/v1/rooms/{roomId}/messages/stream       → SSE `data:{json}\n\n`, event: IN_PROGRESS | CHAT_COMPLETE(requestMessage, replyMessage)
4. PUT  https://api.zeta-ai.io/v1/rooms/{roomId}/messages/{messageId}  → { message } (재생성 후보 선택 결과, 같은 id)
판별은 stream을 4번보다 먼저 한다.
메시지: { id, sender:{type: USER|BOT}, contents:[{ type, speakerName, position: LEFT|RIGHT|NARRATOR, text }], candidateId, messageTime, isIntro }
지문은 text 안에서 *...* 로 감싸져 있다. contents.type은 "TEXT"만 저장한다.
TEXT가 아닌 contents(IMAGE 등)와, 목록에 섞인 USER·BOT이 아닌 메시지(SYSTEM)는 종류만 확인하고 저장하지 않는다(T5). 아는 종류의 모양이 어긋나면 지금처럼 멈춘다.

## 절대 지킬 불변식
- zeta API(api.zeta-ai.io)로 요청을 새로 보내지 않는다. 관찰만 한다. 캐릭터 이미지는 zeta가 응답에 담아 준 주소를 `<img>`로 그대로 표시한다(토큰 없이, zeta 화면이 이미 하는 것과 같은 요청).
- 원본 Response를 바꾸거나 소비하지 않는다. 항상 res.clone()을 읽는다. 래퍼 안의 예외는 전부 잡고 페이지에는 원본을 돌려준다.
- 토큰·쿠키·localStorage·Authorization 헤더를 읽지 않는다.
- SSE는 스트림 종료를 기다리지 않는다. reader로 읽으며 CHAT_COMPLETE 이벤트에서 확정한다(종료가 안 오는 경우가 실측됨).
- 메시지 id는 시간순이 아니다. 정렬은 messageTime으로 한다.
- 저장은 메시지 id 기준 upsert. 같은 이벤트가 여러 번·역순으로 와도 결과가 같아야 한다.
- 저장 키마다 쓰는 곳은 하나다(room·dismissed·status: content / recap: background / settings·geminiKey: options).
- zod 검증에 실패하면 그 이벤트를 버리고 그 방의 status(`status:{roomId}`)를 halted로 기록한다. 추측해서 고치지 않는다. 중단은 방 단위다. 다른 방의 수집과 표시는 건드리지 않는다(T7).
- Gemini 키는 background와 options에서만 다룬다. 로그·에러 메시지·커밋에 절대 넣지 않는다. 키는 `settings`가 아니라 별도 저장 키 `geminiKey`에 둔다(콘텐츠 스크립트와 패널이 `settings`를 읽기 때문, T4).
- AI 리캡 문장마다 refs(근거 번호)를 받고, 입력에 없는 ref를 단 문장은 버린다. 2줄 미만이 남으면 결정적 리캡을 유지한다.
- Gemini로는 화자명과 본문만 보낸다. 닉네임·방 id·플롯 id는 보내지 않는다. 유저는 "나"로 적는다.

## 작업 방식
- 한 번에 한 단계. 끝나면 무엇을 만들었고 어떻게 확인했는지 짧게 보고하고 커밋 메시지를 하나 제안한다. 커밋·푸시는 사람이 한다.
- core/의 로직은 테스트를 먼저 쓰고 구현한다. `npm test`가 통과하지 않으면 끝난 게 아니다.
- 사람이 면접에서 설명해야 하는 코드다. 영리한 한 줄보다 읽히는 다섯 줄. 불필요한 추상화, 쓰지 않는 옵션, 미래를 위한 코드는 만들지 않는다.
- 요구하지 않은 기능(애니메이션, 아이콘 라이브러리, 다국어 등)을 넣지 않는다.
- 주석은 "왜"만 한국어 한 줄로.

## 커밋과 PR
- 형식: `[태그] 한국어 요약`. 태그: feat, fix, refactor, test, docs, chore
  - 예: `[feat] 프로젝트 초기 세팅 및 구현`, `[test] SSE 파서 청크 경계 테스트 추가`
- 커밋 하나에 한 가지 변경. 테스트와 구현은 같은 커밋에 둔다.
- 커밋 전 `npm run lint && npm test`
- PR은 .github/pull_request_template.md를 채운다. "어려웠던 점" 칸은 비워 두지 않는다(없으면 "없음").

## 명령
- npm run dev — 개발 모드(확장이 로드된 Chrome 실행)
- npm run build / npm run zip — 배포용 빌드와 zip
- npm test — Vitest
- npm run lint
