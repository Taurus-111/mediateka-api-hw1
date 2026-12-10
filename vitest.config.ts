import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    env: {
      DATABASE_URL: "file:./test.db",
    },
    globalSetup: ["./vitest.global-setup.ts"],
    fileParallelism: false,
  },
});
