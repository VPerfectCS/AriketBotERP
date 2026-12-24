// Live tests against the Odoo test bench: BENCH=20 pnpm bench
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import base from "../vitest.config.ts";

export default defineConfig({
  ...base,
  test: {
    environment: "node",
    include: ["live/**/*.live.ts"],
    root: fileURLToPath(new URL(".", import.meta.url)),
    env: { SKIP_ENV_VALIDATION: "1" },
    // One file at a time: the change tests add records that the read tests count.
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
