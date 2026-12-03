# Fokuslah! API — production image (ADR 0017, deployment.md §3).
# Multi-stage build: the whole monorepo is pruned with `turbo prune` so only
# the API's dependency graph (packages + api app) is installed and built.
# Corepack provides pnpm; node:22-alpine is Node 22 (the pinned runtime).

FROM node:22-alpine AS base
ENV CI=1
RUN corepack enable
WORKDIR /repo

# --- deps: install once with the frozen lockfile --------------------------
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm fetch

# --- prune: compute the API's dependency closure --------------------------
FROM base AS prune
COPY . .
# The scope is positional in turbo 2.x; the installed version is pinned in the
# root lockfile. `--docker` emits out/json (manifests) and out/full (sources).
RUN npx --yes turbo@2.11.13 prune --docker @fokuslah/api

# --- install: prune output already has the lockfile ----------------------
FROM base AS install
COPY --from=prune /repo/out/json/ .
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# --- build: compile shared -> schemas -> db -> api (turbo resolves order) --
FROM base AS build
COPY --from=prune /repo/out/full/ .
COPY --from=install --chown=node:node /repo/node_modules ./node_modules
COPY --from=install --chown=node:node /repo/packages ./packages
COPY --from=install --chown=node:node /repo/apps ./apps
# The web app is pruned away, so the media manifest is seeded from source after
# the API compiles (the script copies into apps/api/dist).
COPY tools/codegen/media-manifest.mjs ./tools/codegen/media-manifest.mjs
COPY apps/web/public/media ./apps/web/public/media
RUN pnpm --filter @fokuslah/api... build
RUN node tools/codegen/media-manifest.mjs --copy-api

# --- runtime: only node_modules + compiled output -------------------------
FROM base AS runtime
ENV NODE_ENV=production
RUN apk add --no-cache curl
RUN addgroup -g 1001 node 2>/dev/null || true && adduser -u 1001 -G node -S -H node 2>/dev/null || true
WORKDIR /repo
# pnpm does not hoist workspace dependencies to the root, so the app-level
# node_modules (symlinks into /repo/node_modules/.pnpm) must ship as well.
COPY --from=install --chown=node:node /repo/node_modules ./node_modules
# The build stage carries the compiled dist for the API, its scripts (seed)
# and every workspace package it imports.
COPY --from=build --chown=node:node /repo/apps/api ./apps/api
COPY --from=build --chown=node:node /repo/packages ./packages
COPY --from=prune /repo/out/full/package.json ./package.json
COPY --from=prune /repo/out/full/pnpm-workspace.yaml ./pnpm-workspace.yaml
# Docker initialises an empty named volume from this directory, so the mounted
# /repo/fokuslah-data inherits node ownership on first start.
RUN mkdir -p /repo/fokuslah-data && chown node:node /repo/fokuslah-data
# bcrypt (node-gyp) and other install-time builds belong to devDependencies...
RUN rm -f /repo/.npmrc

USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD curl -fsS http://127.0.0.1:4000/api/v1/health || exit 1

# The API reads its configuration from the environment (validated by Zod at
# startup; production requires CORS_ORIGINS, JWT secret, VAPID, SMTP and file
# encryption keys). Compose injects them from .env.prod.
CMD ["node", "apps/api/dist/main.js"]
