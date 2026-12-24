import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { createBotstackEnv } from "~/env";

const requiredEnv = {
  DATABASE_URL: "postgres://user:password@localhost:5432/botstack",
  REDIS_URL: "redis://localhost:6379",
  BETTER_AUTH_SECRET: "a-secret-of-at-least-32-characters-long",
  BETTER_AUTH_URL: "http://localhost:3000",
};

describe("createBotstackEnv", () => {
  it("rejects an AI provider it doesn't know", () => {
    expect(() =>
      createBotstackEnv({ ...requiredEnv, AI_PROVIDER: "skynet" }),
    ).toThrowError();
  });

  it("keeps signup closed and http Odoo off unless switched on", () => {
    const safe = createBotstackEnv(requiredEnv);
    expect([safe.ARIKET_OPEN_SIGNUP, safe.ARIKET_ALLOW_HTTP_ODOO]).toEqual([
      false,
      false,
    ]);
    expect(
      createBotstackEnv({ ...requiredEnv, ARIKET_OPEN_SIGNUP: "false" })
        .ARIKET_OPEN_SIGNUP,
    ).toBe(false);
  });

  it("rejects a database url that is not Postgres", () => {
    expect(() =>
      createBotstackEnv({
        ...requiredEnv,
        DATABASE_URL: "mysql://localhost/db",
      }),
    ).toThrowError(/DATABASE_URL must be a Postgres URL/);
  });

  it("rejects an https Redis URL, which is Upstash's REST endpoint", () => {
    expect(() =>
      createBotstackEnv({
        ...requiredEnv,
        REDIS_URL: "https://example.upstash.io",
      }),
    ).toThrowError(/REDIS_URL must be a redis:\/\/ or rediss:\/\/ URL/);
  });

  it("accepts a rediss URL", () => {
    expect(
      createBotstackEnv({
        ...requiredEnv,
        REDIS_URL: "rediss://default:pw@host:6379",
      }).REDIS_URL,
    ).toBe("rediss://default:pw@host:6379");
  });
});

describe("createBotstackEnv in the browser", () => {
  it("loads without the server variables, which the browser never has", () => {
    expect(
      createBotstackEnv({ NODE_ENV: "production" }, { isServer: false })
        .NODE_ENV,
    ).toBe("production");
  });
});

describe("createBotstackEnv for the tRPC client's base URL", () => {
  it("defaults the port to 3000", () => {
    expect(createBotstackEnv(requiredEnv).PORT).toBe(3000);
  });

  it("rejects a port that is not a number", () => {
    expect(() =>
      createBotstackEnv({ ...requiredEnv, PORT: "http" }),
    ).toThrowError(/PORT must be a port number/);
  });

  it("rejects a VERCEL_URL with a scheme", () => {
    expect(() =>
      createBotstackEnv({ ...requiredEnv, VERCEL_URL: "https://x.vercel.app" }),
    ).toThrowError(/VERCEL_URL must be a bare host name/);
  });
});

describe("createBotstackEnv during next build", () => {
  it("refuses SKIP_ENV_VALIDATION, so a deploy never skips validation", () => {
    expect(() =>
      createBotstackEnv(
        {},
        { skipValidation: true, nextPhase: "phase-production-build" },
      ),
    ).toThrowError(/SKIP_ENV_VALIDATION is set during next build\. Unset it/);
  });

  it("allows SKIP_ENV_VALIDATION outside a production build", () => {
    expect(() => createBotstackEnv({}, { skipValidation: true })).not.toThrow();
  });

  it("validates normally during a production build", () => {
    expect(
      createBotstackEnv(requiredEnv, { nextPhase: "phase-production-build" })
        .DATABASE_URL,
    ).toBe(requiredEnv.DATABASE_URL);
  });
});

describe(".env.example", () => {
  it("names every variable of the app and of compose.yml, and nothing neither reads", () => {
    const read = (path: string) =>
      readFileSync(new URL(path, import.meta.url), "utf8");
    const schema = read("./env.js").split("const sharedSchema")[0] ?? "";
    const known = [...schema.matchAll(/^ {2}([A-Z_]+):/gm)].map(([, n]) => n);
    const [app = ""] = read("../.env.example").split("# @module");
    const shown = [...app.matchAll(/^#? ?([A-Z_]+)=/gm)].map(([, n]) => n);
    // Set by the host, not by a person.
    const byHost = ["PORT", "VERCEL_URL"];
    const compose = [...read("../compose.yml").matchAll(/\$\{([A-Z_]+)/g)].map(
      ([, n]) => n,
    );
    expect([...shown, ...byHost].sort()).toEqual(
      [...known, ...new Set(compose)].sort(),
    );
  });
});
