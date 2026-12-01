import { defineConfig } from "vitest/config";

// 테스트 대상은 src/core의 순수 함수뿐이라 브라우저 환경이나 WXT 플러그인이 필요 없다.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
  },
});
