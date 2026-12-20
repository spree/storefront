# syntax=docker/dockerfile:1.7

# Multi-stage build for Next.js 16 (standalone output) on Node.js 26 (Alpine).
#
# Builds the app in APP_DIR: apps/next in the storefront workspace, where the
# build context is the repository root. scripts/build-template.mjs sets it to
# `.` in the app it generates, so the same file builds that project.
#
# Build (Spree env required: pages are prerendered against the Spree API at build time):
#   docker build \
#     --build-arg SPREE_API_URL=https://your-spree.example.com \
#     --build-arg SPREE_PUBLISHABLE_KEY=your_publishable_key \
#     -t storefront .
#
# Run:
#   docker run -p 3001:3001 --env-file apps/next/.env.local storefront
#
# Optional Sentry source map upload at build time (skipped when SENTRY_DSN is unset).
# SENTRY_AUTH_TOKEN is read via a BuildKit secret so it never lands in image
# layers, history, or shared builder caches.
#   SENTRY_AUTH_TOKEN=... docker build \
#     --build-arg SPREE_API_URL=... \
#     --build-arg SPREE_PUBLISHABLE_KEY=... \
#     --build-arg SENTRY_DSN=... \
#     --build-arg SENTRY_ORG=... \
#     --build-arg SENTRY_PROJECT=... \
#     --secret id=sentry_auth_token,env=SENTRY_AUTH_TOKEN \
#     -t storefront .

ARG NODE_VERSION=26-alpine
ARG APP_DIR=apps/next


# ---- base: Node with pnpm (the version package.json's `packageManager` pins) ----
# Node.js 25+ ships no Corepack, so pnpm comes from npm. The version is read from
# package.json rather than repeated here, so a pin bump needs no Dockerfile edit;
# npm checks the tarball against the registry's integrity hash.
FROM node:${NODE_VERSION} AS base
COPY package.json /tmp/pnpm-pin/package.json
RUN npm install -g --no-audit --no-fund \
      "pnpm@$(node -p "/^pnpm@([^+]+)/.exec(require('/tmp/pnpm-pin/package.json').packageManager)[1]")" \
 && rm -rf /tmp/pnpm-pin /root/.npm \
 && pnpm --version
RUN apk add --no-cache libc6-compat


# ---- builder: compile the Next.js app ----
FROM base AS builder
WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

# Spree API config — required at build time because the app prerenders pages
# that fetch from Spree (categories, products, etc.).
ARG SPREE_API_URL
ARG SPREE_PUBLISHABLE_KEY
ENV SPREE_API_URL=$SPREE_API_URL \
    SPREE_PUBLISHABLE_KEY=$SPREE_PUBLISHABLE_KEY

# Optional Sentry release/source-map upload. When SENTRY_DSN is empty,
# next.config.ts skips withSentryConfig entirely, so the build still works.
# SENTRY_AUTH_TOKEN is intentionally not declared as ARG/ENV — it's mounted
# only for the build step via --mount=type=secret below, so it never persists
# in image layers or build cache.
ARG SENTRY_DSN=""
ARG SENTRY_ORG=""
ARG SENTRY_PROJECT=""
ENV SENTRY_DSN=$SENTRY_DSN \
    SENTRY_ORG=$SENTRY_ORG \
    SENTRY_PROJECT=$SENTRY_PROJECT

# Optional Vercel Web Analytics and Speed Insights override (true or false).
# Prerendered pages decide at build time whether to load them, so it is a
# build argument; the runner stage keeps the same value for on-demand pages.
ARG VERCEL_ANALYTICS=""
ENV VERCEL_ANALYTICS=$VERCEL_ANALYTICS

ARG APP_DIR

# The whole workspace is copied before the install: it needs every workspace
# package's package.json. The pnpm store lives in a cache mount, so a rebuild
# reuses the packages it already downloaded. The lockfile is enforced when
# there is one; a project just generated from the storefront has none until
# its first install.
COPY . .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    if [ -f pnpm-lock.yaml ]; then frozen=--frozen-lockfile; else frozen=--no-frozen-lockfile; fi \
 && pnpm install "$frozen" --prefer-offline --store-dir /pnpm/store

RUN --mount=type=secret,id=sentry_auth_token,required=false \
    SENTRY_AUTH_TOKEN="$(cat /run/secrets/sentry_auth_token 2>/dev/null || true)" \
    pnpm --dir "$APP_DIR" run build


# ---- runner: minimal runtime image ----
FROM node:${NODE_VERSION} AS runner
WORKDIR /app

RUN apk add --no-cache libc6-compat

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3001
ENV HOSTNAME=0.0.0.0

ARG VERCEL_ANALYTICS=""
ENV VERCEL_ANALYTICS=$VERCEL_ANALYTICS

ARG APP_DIR
ENV APP_DIR=$APP_DIR

RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 nextjs

# Static assets and the standalone server bundle.
# The standalone output ships its own minimal node_modules. Traced from the
# workspace root, it keeps the app at the same path inside it (APP_DIR).
COPY --from=builder --chown=nextjs:nodejs /app/${APP_DIR}/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/${APP_DIR}/public ./${APP_DIR}/public
COPY --from=builder --chown=nextjs:nodejs /app/${APP_DIR}/.next/static ./${APP_DIR}/.next/static

USER nextjs

EXPOSE 3001

CMD ["sh", "-c", "exec node \"$APP_DIR/server.js\""]
