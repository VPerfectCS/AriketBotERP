/**
 * Importing env here validates it at build time. `SKIP_ENV_VALIDATION` skips that for lint and
 * tests only: `src/env.js` refuses it during `next build`, which it learns from `NEXT_PHASE`.
 */

/** @type {import("next").NextConfig} */
const config = {
  reactStrictMode: true,
  // `next dev` otherwise writes its own agent rules into the repo on every run.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // The Docker image holds only the files the server needs.
  ...(process.env.ARIKET_STANDALONE === "1" && { output: "standalone" }),
};

/** @param {string} phase */
export default async function nextConfig(phase) {
  process.env.NEXT_PHASE ??= phase;
  await import("./src/env.js");
  return config;
}
