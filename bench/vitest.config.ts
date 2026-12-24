// Live tests against the Odoo test bench: BENCH=20 pnpm bench
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "~": fileURLToPath(new URL("../src", import.meta.url)),
      "server-only": fileURLToPath(
        new URL("../node_modules/server-only/empty.js", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    include: ["live/**/*.live.ts"],
    root: fileURLToPath(new URL(".", import.meta.url)),
    env: {
      SKIP_ENV_VALIDATION: "1",
      BETTER_AUTH_SECRET:
        process.env.BETTER_AUTH_SECRET ?? "only-for-tests-0123456789abcdefghij",
    },
    // One file at a time: the change tests add records that the read tests count.
    fileParallelism: false,
    maxConcurrency: 5,
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
