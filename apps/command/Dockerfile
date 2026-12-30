FROM node:24-slim AS build

# python3/make/g++ back node-gyp, which better-sqlite3 (a better-auth dependency) falls back to
# compiling with whenever its prebuilt-binary download flakes (seen failing in production).
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

RUN corepack enable
WORKDIR /app

# What decides the dependencies first, then the install, then the code. A code-only
# change keeps the install layer cached. Only @faufil/command and the workspace packages it
# depends on. scripts/check-dockerfile-packages.mjs fails CI when one is missing here.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches patches
COPY apps/command/package.json apps/command/
# `xlsx` comes from this archive (`file:` in package.json), not from npm.
COPY apps/command/vendor apps/command/vendor
COPY packages/db/package.json packages/db/
COPY packages/design-tokens/package.json packages/design-tokens/
COPY packages/domain/package.json packages/domain/
COPY packages/i18n/package.json packages/i18n/
COPY packages/meshcore/package.json packages/meshcore/
COPY packages/realtime/package.json packages/realtime/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter "@faufil/command..."

COPY tsconfig.base.json ./
COPY apps/command apps/command
COPY packages/db packages/db
COPY packages/design-tokens packages/design-tokens
COPY packages/domain packages/domain
COPY packages/i18n packages/i18n
COPY packages/meshcore packages/meshcore
COPY packages/realtime packages/realtime
COPY packages/shared packages/shared

# The API origin and map style are NOT baked in: the container writes /config.js
# at start from FAUFIL_API_URL / FAUFIL_MAP_STYLE_URL / FAUFIL_TERRAIN_URL, so one image serves
# any instance.

# Same sha/timestamp computed once per deploy.yml run and passed to api as a k8s
# env var (infra/k8s/api.yaml) — baked in here instead since command is a static SPA.
ARG VITE_BUILD_SHA
ENV VITE_BUILD_SHA=${VITE_BUILD_SHA}
ARG VITE_BUILT_AT
ENV VITE_BUILT_AT=${VITE_BUILT_AT}

RUN pnpm --filter @faufil/command build

FROM nginx:1.27-alpine AS runtime
COPY --from=build /app/apps/command/dist /usr/share/nginx/html
COPY apps/command/nginx.conf /etc/nginx/conf.d/default.conf
COPY apps/command/nginx-security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --chmod=755 apps/command/docker/40-runtime-config.sh /docker-entrypoint.d/40-runtime-config.sh
EXPOSE 80
