# Run via tsx (like `pnpm dev`), not a `tsc` build — packages/db, packages/domain and
# packages/shared have no "build" script of their own (see their package.json), only
# apps/command/apps/field do. A `tsc`-compiled dist/ for apps/api would `require()` those
# workspace packages' unbuilt TS source and crash at runtime. Revisit once those packages
# grow a real build step.
# trixie, not bookworm: GDAL ≥ 3.8 is needed for the PMTiles driver; bookworm ships 3.6.
FROM node:24-trixie-slim

# python3/make/g++ back node-gyp, which better-sqlite3 (a better-auth dependency) falls back to
# compiling with whenever its prebuilt-binary download flakes (seen failing in production).
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

# GDAL reads and converts the vector sources imported into the layer tree
# (ogrinfo / ogr2ogr as sub-processes). It adds about 290 MB to the image. The check fails the
# build if the installed version cannot write PMTiles.
RUN apt-get update && apt-get install -y --no-install-recommends gdal-bin \
    && rm -rf /var/lib/apt/lists/* \
    && ogr2ogr --version && ogrinfo --formats | grep -q PMTiles

RUN corepack enable
WORKDIR /app

# What decides the dependencies first, then the install, then the code. A code-only
# change keeps the install layer cached. Only @faufil/api and the workspace packages it
# depends on: apps/field, apps/docs and docs/ stay out of the image.
# scripts/check-dockerfile-packages.mjs fails CI when a workspace package is missing here.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches patches
COPY apps/api/package.json apps/api/
COPY packages/db/package.json packages/db/
COPY packages/domain/package.json packages/domain/
COPY packages/i18n/package.json packages/i18n/
COPY packages/meshcore/package.json packages/meshcore/
COPY packages/realtime/package.json packages/realtime/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter "@faufil/api..."

COPY tsconfig.base.json ./
COPY apps/api apps/api
COPY packages/db packages/db
COPY packages/domain packages/domain
COPY packages/i18n packages/i18n
COPY packages/meshcore packages/meshcore
COPY packages/realtime packages/realtime
COPY packages/shared packages/shared
# `seed:demo` reads its scenario from docs/scenarios/ (apps/api/scripts/demo-scenario.ts), and
# docs/demo-operation.md runs it from inside the api pod.
COPY docs/scenarios docs/scenarios

WORKDIR /app/apps/api
ENV NODE_ENV=production
EXPOSE 3000
CMD ["pnpm", "run", "start"]
