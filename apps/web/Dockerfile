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
# The scope is positional in turbo 2.x; the installed version is pinned in the
# root lockfile. `--docker` emits out/json (manifests) and out/full (sources).
RUN npx --yes turbo@2.11.13 prune --docker @fokuslah/web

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
ARG NEXT_PUBLIC_FEATURE_FIREBASE_AUTH
ARG NEXT_PUBLIC_FEATURE_FIREBASE_ACCOUNT_LINKING
ARG NEXT_PUBLIC_FEATURE_FIREBASE_MAILBOX_LINKING
ARG NEXT_PUBLIC_FEATURE_FIREBASE_MAILBOX_RESUME
ARG NEXT_PUBLIC_FEATURE_FIREBASE_EMAIL_SIGN_IN
ARG NEXT_PUBLIC_FEATURE_FIREBASE_PASSWORD_SIGN_IN_OPTION
ARG NEXT_PUBLIC_FIREBASE_GITHUB_EMAIL_PROOF
ARG NEXT_PUBLIC_FIREBASE_PROJECT_ID
ARG NEXT_PUBLIC_FIREBASE_APP_ID
ARG NEXT_PUBLIC_FIREBASE_API_KEY
ARG NEXT_PUBLIC_REALTIME_URL
ARG NEXT_PUBLIC_FEATURE_BROWSER_ENFORCEMENT
ARG NEXT_PUBLIC_FEATURE_ENFORCEMENT
ARG NEXT_PUBLIC_FEATURE_AI_PLANNING
ARG NEXT_PUBLIC_FEATURE_SOCIAL
ARG NEXT_PUBLIC_LIVEKIT_URL
# This image exposes web and API on two different host ports, so the browser
# must reach the API through Next's same-origin rewrite (the e2e production
# pattern) instead of the Caddy edge. Rewrites are baked into the build.
ARG PLAYWRIGHT_API_REWRITE=1
ARG API_INTERNAL_URL=http://api:4000
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_FEATURE_FIREBASE_AUTH=$NEXT_PUBLIC_FEATURE_FIREBASE_AUTH \
    NEXT_PUBLIC_FEATURE_FIREBASE_ACCOUNT_LINKING=$NEXT_PUBLIC_FEATURE_FIREBASE_ACCOUNT_LINKING \
    NEXT_PUBLIC_FEATURE_FIREBASE_MAILBOX_LINKING=$NEXT_PUBLIC_FEATURE_FIREBASE_MAILBOX_LINKING \
    NEXT_PUBLIC_FEATURE_FIREBASE_MAILBOX_RESUME=$NEXT_PUBLIC_FEATURE_FIREBASE_MAILBOX_RESUME \
    NEXT_PUBLIC_FEATURE_FIREBASE_EMAIL_SIGN_IN=$NEXT_PUBLIC_FEATURE_FIREBASE_EMAIL_SIGN_IN \
    NEXT_PUBLIC_FEATURE_FIREBASE_PASSWORD_SIGN_IN_OPTION=$NEXT_PUBLIC_FEATURE_FIREBASE_PASSWORD_SIGN_IN_OPTION \
    NEXT_PUBLIC_FIREBASE_GITHUB_EMAIL_PROOF=$NEXT_PUBLIC_FIREBASE_GITHUB_EMAIL_PROOF \
    NEXT_PUBLIC_FIREBASE_PROJECT_ID=$NEXT_PUBLIC_FIREBASE_PROJECT_ID \
    NEXT_PUBLIC_FIREBASE_APP_ID=$NEXT_PUBLIC_FIREBASE_APP_ID \
    NEXT_PUBLIC_FIREBASE_API_KEY=$NEXT_PUBLIC_FIREBASE_API_KEY \
    NEXT_PUBLIC_REALTIME_URL=$NEXT_PUBLIC_REALTIME_URL \
    NEXT_PUBLIC_FEATURE_BROWSER_ENFORCEMENT=$NEXT_PUBLIC_FEATURE_BROWSER_ENFORCEMENT \
    NEXT_PUBLIC_FEATURE_ENFORCEMENT=$NEXT_PUBLIC_FEATURE_ENFORCEMENT \
    NEXT_PUBLIC_FEATURE_AI_PLANNING=$NEXT_PUBLIC_FEATURE_AI_PLANNING \
    NEXT_PUBLIC_FEATURE_SOCIAL=$NEXT_PUBLIC_FEATURE_SOCIAL \
    NEXT_PUBLIC_LIVEKIT_URL=$NEXT_PUBLIC_LIVEKIT_URL \
    PLAYWRIGHT_API_REWRITE=$PLAYWRIGHT_API_REWRITE \
    API_INTERNAL_URL=$API_INTERNAL_URL \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=prune /repo/out/full/ .
COPY --from=install --chown=node:node /repo/node_modules ./node_modules
COPY --from=install --chown=node:node /repo/packages ./packages
COPY --from=install --chown=node:node /repo/apps ./apps
# The FaceLandmarker model is gitignored and must be staged on the build host
# with `pnpm --filter @fokuslah/web stage:face <path>` before building. turbo
# prune only copies tracked files, so copy it from the Docker build context.
COPY apps/web/public/models/face-v1 ./apps/web/public/models/face-v1
RUN test -f apps/web/public/models/face-v1/face_landmarker.task \
  && node apps/web/tools/stage-face-landmarker.mjs --check
# The manifest check needs the generation tool, which prune does not keep.
COPY tools/codegen/media-manifest.mjs ./tools/codegen/media-manifest.mjs
RUN pnpm --filter @fokuslah/web... build

# --- runtime ---------------------------------------------------------------
FROM base AS runtime
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    PLAYWRIGHT_API_REWRITE=1 \
    API_INTERNAL_URL=http://api:4000
RUN apk add --no-cache curl
WORKDIR /repo
# pnpm keeps the app's dependencies in apps/web/node_modules (symlinks into the
# root store), so the compiled app is copied together with those links.
COPY --from=install --chown=node:node /repo/node_modules ./node_modules
COPY --from=build --chown=node:node /repo/apps/web ./apps/web
COPY --from=build --chown=node:node /repo/packages ./packages
COPY --from=prune /repo/out/full/package.json ./package.json
COPY --from=prune /repo/out/full/pnpm-workspace.yaml ./pnpm-workspace.yaml

USER node
EXPOSE 3000
# The rewrite makes /api/v1/health reachable through Next once the API is up.
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/api/v1/health || exit 1

CMD ["apps/web/node_modules/.bin/next", "start", "apps/web", "-p", "3000"]
