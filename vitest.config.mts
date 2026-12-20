import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // each test file gets its own in-memory Postgres (see src/test/db.ts)
    env: { PGLITE_DIR: "memory://" },
    testTimeout: 20_000,
  },
});
