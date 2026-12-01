import { defineConfig } from "wxt";

export default defineConfig({
  srcDir: "src",
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "지난 이야기",
    description:
      "zeta 대화방에 다시 들어오면 지금까지의 이야기를 리캡으로 보여줘요. 비공식 확장 프로그램이에요.",
    // tabs 권한은 넣지 않는다. 
    permissions: ["storage", "unlimitedStorage", "sidePanel"],
    // 채팅 iframe(frame.pingpong.ai)은 넣지 않는다. 호스트 페이지의 fetch 응답만 관찰
    host_permissions: [
      "https://zeta-ai.io/*",
      "https://generativelanguage.googleapis.com/*",
    ],
    action: { default_title: "지난 이야기" },
  },
});
