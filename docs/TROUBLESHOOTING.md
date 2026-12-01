# 트러블슈팅 기록

어려웠던 점과 해결을 생길 때마다 적는다. 결과물 설명서의 "어려웠던 부분과 해결한 방법"은 여기서 고른다.
형식은 CLAUDE.md "막히면 멈추고 묻는다"를 따른다. 기각한 가설과 고르지 않은 선택지도 남긴다.

---

## T1. 채팅 메시지가 DOM에서 보이지 않는다 (분석 단계, 2026-11-30)

- 증상: zeta 대화방 페이지(`zeta-ai.io/ko/rooms/{id}`)에서 메시지 요소를 찾으려 했으나 문서에 입력창·말풍선이 없었다. 접근성 트리에도 광고 요소 하나만 잡혔다.
- 가설:
  1. 가상 스크롤이라 화면 밖 요소만 없는 것이다 → 화면에 보이는 말풍선도 없어서 기각.
  2. 채팅이 iframe 안에 있다 → `iframe` 목록을 확인하니 `https://frame.pingpong.ai/v1/index.html#run=…&host=https://zeta-ai.io`가 있었고, cross-origin이라 부모 문서에서 접근이 막혀 있었다. 확인.
- 원인: 채팅 화면은 다른 출처(`frame.pingpong.ai`)의 iframe이 그린다. 데이터는 호스트 페이지가 `api.zeta-ai.io`를 fetch로 받아 iframe에 넘긴다.
- 해결: 선택지는 ① iframe에도 콘텐츠 스크립트를 넣어 DOM을 긁기 ② 토큰을 읽어 API를 직접 부르기 ③ 호스트 페이지의 fetch 응답 복사본을 관찰하기. ①은 Tailwind 클래스·스트리밍 중간 텍스트 때문에 깨지기 쉽고, ②는 유저 토큰을 다루는 순간 보안 문제라 버렸다. ③을 골랐다(ADR 1).
- 교훈: 관찰 대상 URL 4개와 "zeta로 요청 0건, 원본 응답 불변" 불변식을 CLAUDE.md에 고정했다.

## T2. 스트림 응답을 끝까지 읽기를 기다리면 끝나지 않는다 (분석 단계, 2026-11-30)

- 증상: fetch를 감싸 `res.clone().text()`로 SSE 본문을 읽었다. 첫 시도에서는 읽혔지만, 다른 메시지에서는 화면에 응답이 다 나온 뒤에도 25초 넘게 본문 길이가 0이었다.
- 가설:
  1. 응답이 아직 생성 중이다 → 화면에는 이미 완성된 답이 있어서 기각.
  2. 스트림이 닫히지 않거나, 페이지가 완료 이벤트를 받은 뒤 읽기를 중단해 복사본의 `text()`가 끝나지 않는다 → 같은 조건에서 `getReader()`로 조금씩 읽도록 바꾸자 이벤트 33개와 `CHAT_COMPLETE`가 12.6초 만에 정상으로 잡혔다.
- 원인: "스트림 종료"를 확정 시점으로 삼으면 종료가 오지 않는 경우에 영영 저장되지 않는다. (정확히 어느 쪽이 닫지 않는지는 확인하지 못했다.)
- 해결: 스트림 종료를 기다리지 않고, reader로 읽으며 `\n\n` 단위로 이벤트를 잘라 `CHAT_COMPLETE`에서 확정한다(ADR 10).
- 교훈: CLAUDE.md 불변식에 추가. `core/sse.ts` 테스트에서 청크 경계를 임의 위치로 잘라도 같은 이벤트가 나오는지 확인한다.

## T3. `main-world.ts`가 매니페스트의 콘텐츠 스크립트로 등록되지 않는다 (0단계, 2026-12-01)

- 증상: DESIGN.md 8장대로 `src/entrypoints/main-world.ts`에 `defineContentScript({ world: "MAIN", runAt: "document_start" })`를 두고 `npm run build`(WXT 0.21.5)를 했다. 매니페스트 `content_scripts`에 `content`만 있고 `main-world`가 없었다. 빌드 오류나 경고는 없었고, 결과물은 `.output/chrome-mv3/main-world.js`(루트)에 따로 떨어졌다.
- 가설:
  1. `world: "MAIN"` 옵션을 WXT가 매니페스트에 못 옮긴다 → 파일 이름만 `main-world.content.ts`로 바꿔 다시 빌드하니 `content_scripts`에 `"world": "MAIN"`, `"run_at": "document_start"`로 등록됐다. 기각.
  2. WXT는 파일 이름으로 엔트리포인트 종류를 정한다 → 이름이 `content` 또는 `*.content`가 아니면 "unlisted script"로 취급해 번들만 하고 매니페스트에는 넣지 않는다. 확인.
- 원인: 엔트리포인트 종류는 `defineContentScript` 호출이 아니라 파일 이름 규칙으로 정해진다. 설계 문서의 파일 이름이 그 규칙에 맞지 않았다. 조용히 빠지므로 그대로 뒀다면 2단계에서 "fetch가 하나도 관찰되지 않는다"로 나타났을 것이다.
- 해결: 선택지는 ① 파일 이름을 `main-world.content.ts`로 바꾼다 ② 이름을 두고 content 스크립트가 `injectScript`로 주입한다 ③ 이름을 두고 `wxt.config.ts`에 `content_scripts`를 손으로 적는다. ①을 골랐다. 설계 의도(매니페스트 등록, MAIN world, `document_start`)가 그대로 유지되고 바뀌는 것은 파일 이름뿐이다. ②는 주입이 비동기라 방 입장 직후의 첫 fetch(방 정보, 첫 메시지 페이지)를 놓칠 수 있어 버렸다. ③은 스크립트 설정이 파일과 config 두 곳으로 갈라져 버렸다.
- 교훈: 엔트리포인트를 추가하면 빌드 출력이 아니라 생성된 `manifest.json`을 직접 확인한다. CLAUDE.md 구조 항목과 DESIGN.md 8·9·14장의 파일 이름을 `main-world.content.ts`로 고쳤다.
