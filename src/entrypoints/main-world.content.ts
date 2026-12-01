export default defineContentScript({
  matches: ["https://zeta-ai.io/*"],
  world: "MAIN",
  runAt: "document_start",
  main() {
    // fetch 관찰 추가 예정 
  },
});
