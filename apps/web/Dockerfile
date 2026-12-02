# Fokuslah! Web — production image (ADR 0017, deployment.md §3).
# Multi-stage: `turbo prune --docker=web` keeps only the web app's dependency
# graph. The web build is NOT standalone output, so the runtime image ships
# node_modules and runs `next start`.

FROM node:22-alpine AS base
ENV CI=1
RUN corepack enable
WORKDIR /repo

# --- deps: prefetch with the frozen lockfile ------------------------------
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm fetch

# --- prune: compute the web's dependency closure --------------------------
FROM base AS prune
COPY . .
RUN npx turbo@2.4.0 prune --docker=web

# --- install ---------------------------------------------------------------
FROM base AS install
COPY --from=prune /repo/out/json/ .
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# --- build -----------------------------------------------------------------
# NEXT_PUBLIC_* values are baked in at build time (frontend.md §13): pass them
# through build-args from deploy/.env. The service worker (app/sw.ts) is
# compiled by the build script itself.
FROM base AS build
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_REALTIME_URL
ARG NEXT_PUBLIC_FEATURE_BROWSER_ENFORCEMENT
ARG NEXT_PUBLIC_FEATURE_ENFORCEMENT
ARG NEXT_PUBLIC_FEATURE_AI_PLANNING
ARG NEXT_PUBLIC_FEATURE_SOCIAL
ARG NEXT_PUBLIC_LIVEKIT_URL
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_REALTIME_URL=$NEXT_PUBLIC_REALTIME_URL \
    NEXT_PUBLIC_FEATURE_BROWSER_ENFORCEMENT=$NEXT_PUBLIC_FEATURE_BROWSER_ENFORCEMENT \
    NEXT_PUBLIC_FEATURE_ENFORCEMENT=$NEXT_PUBLIC_FEATURE_ENFORCEMENT \
    NEXT_PUBLIC_FEATURE_AI_PLANNING=$NEXT_PUBLIC_FEATURE_AI_PLANNING \
    NEXT_PUBLIC_FEATURE_SOCIAL=$NEXT_PUBLIC_FEATURE_SOCIAL \
    NEXT_PUBLIC_LIVEKIT_URL=$NEXT_PUBLIC_LIVEKIT_URL \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=prune /repo/out/full/ .
COPY --from=install --chown=node:node /repo/node_modules ./node_modules
COPY --from=install --chown=node:node /repo/packages ./packages
COPY --from=install --chown=node:node /repo/apps ./apps
# The manifest check needs the generation tool, which prune does not keep.
COPY tools/codegen/media-manifest.mjs ./tools/codegen/media-manifest.mjs
RUN pnpm --filter @fokuslah/web... build

# --- runtime ---------------------------------------------------------------
FROM base AS runtime
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN apk add --no-cache curl
WORKDIR /repo
COPY --from=install --chown=node:node /repo/node_modules ./node_modules
COPY --from=build --chown=node:node /repo/apps/web/.next ./apps/web/.next
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public
COPY --from=prune /repo/out/full/apps/web/package.json ./apps/web/package.json
COPY --from=prune /repo/out/full/apps/web/next.config.ts ./apps/web/next.config.ts
# next-intl messages and route configs live in the app source tree, which
# `next start` resolves from disk next to package.json.
COPY --from=build --chown=node:node /repo/apps/web/app ./apps/web/app
COPY --from=build --chown=node:node /repo/apps/web/i18n ./apps/web/i18n
COPY --from=build --chown=node:node /repo/apps/web/messages ./apps/web/messages
COPY --from=build --chown=node:node /repo/apps/web/proxy.ts apps/web/proxy.ts
COPY --from=build --chown=node:node /repo/apps/web/lib ./apps/web/lib
COPY --from=build --chown=node:node /repo/apps/web/features ./apps/web/features
COPY --from=build --chown=node:node /repo/apps/web/stores ./apps/web/stores
COPY --from=prune /repo/out/full/package.json ./package.json
COPY --from=prune /repo/out/full/pnpm-workspace.yaml ./pnpm-workspace.yaml

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/api/v1/health || curl -fsS -o /dev/null http://127.0.0.1:3000/ || exit 1

CMD ["node_modules/.bin/next", "start", "apps/web", "-p", "3000"]
