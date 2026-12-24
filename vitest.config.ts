import { globSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// `**/src` and `**/scripts` rather than one path per package, so this file holds as-is in a generated app.
const include = [
  "**/src/**/*.test.ts",
  "**/scripts/**/*.test.ts",
  "tools/**/*.test.ts",
];
// A file that swaps modules or globals needs a worker of its own; the others share one, which saves most of the loading.
const replaces =
  /vi\.(mock|doMock|stubGlobal|stubEnv|useFakeTimers|spyOn|resetModules|hoisted)|globalThis/;
const root = fileURLToPath(new URL(".", import.meta.url));
const alone = globSync(include, {
  cwd: root,
  exclude: ["**/node_modules/**"],
}).filter((file) => replaces.test(readFileSync(`${root}/${file}`, "utf8")));

const resolve = {
  alias: {
    "~": fileURLToPath(new URL("./src", import.meta.url)),
    // Tests run outside React Server Components, where `server-only` throws on import.
    "server-only": fileURLToPath(
      new URL("./node_modules/server-only/empty.js", import.meta.url),
    ),
  },
};
const test = {
  environment: "node",
  testTimeout: 30_000,
  env: {
    SKIP_ENV_VALIDATION: "1",
    BETTER_AUTH_SECRET: "only-for-tests-0123456789abcdefghij",
  },
} as const;

export default defineConfig({
  resolve,
  test: {
    // Many tests start their own in-memory Postgres; more at once only fight over memory.
    maxWorkers: 4,
    projects: [
      { resolve, test: { ...test, name: "alone", include: alone } },
      {
        resolve,
        test: {
          ...test,
          name: "shared",
          include,
          exclude: ["**/node_modules/**", ...alone],
          isolate: false,
        },
      },
    ],
  },
});
