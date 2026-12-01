export default defineContentScript({
  matches: ["https://zeta-ai.io/*"],
  runAt: "document_start",
  main() {
    // 이벤트 수신/저장 추가예정
  },
});
