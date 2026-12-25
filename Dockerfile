# syntax=docker/dockerfile:1
# Two images come out of this: `migrate` sets up the database and stops, `app` runs AriketBotERP.
FROM node:26.15.0-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# Only Prisma, in the version package.json names, with the same patched packages as pnpm-workspace.yaml.
FROM base AS migrate
LABEL org.opencontainers.image.source="https://github.com/VPerfectCS/AriketBotERP" org.opencontainers.image.licenses="Apache-2.0"
COPY package.json /tmp/app.json
RUN node -e "const { prisma } = JSON.parse(require('fs').readFileSync('/tmp/app.json')).devDependencies; require('fs').writeFileSync('package.json', JSON.stringify({ private: true, type: 'module', dependencies: { prisma }, overrides: { effect: '3.22.6', mysql2: '3.25.0' } }))" \
  && npm install --no-audit --no-fund && npm cache clean --force
COPY prisma.config.ts ./
COPY prisma ./prisma
CMD ["npx", "--no-install", "prisma", "migrate", "deploy"]

FROM base AS packages
RUN npm install --global pnpm@12.29.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml prisma.config.ts ./
COPY prisma ./prisma
COPY packages ./packages
RUN pnpm install --frozen-lockfile

FROM packages AS build
COPY . .
# The build checks that the settings exist but never uses these values; the real ones come when the app starts.
RUN DATABASE_URL=postgres://build:build@localhost:5432/build \
    REDIS_URL=redis://localhost:6379 \
    BETTER_AUTH_SECRET=only-for-the-build-never-used-to-sign \
    BETTER_AUTH_URL=http://localhost:3000 \
    ARIKET_STANDALONE=1 NEXT_TELEMETRY_DISABLED=1 \
    pnpm exec next build

FROM base AS app
LABEL org.opencontainers.image.source="https://github.com/VPerfectCS/AriketBotERP" org.opencontainers.image.licenses="Apache-2.0"
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY LICENSE NOTICE compose.yml tools/docker/setup.js ./
COPY LICENSES ./LICENSES
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server.js"]
