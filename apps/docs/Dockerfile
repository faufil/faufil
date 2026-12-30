FROM node:24-slim AS build

RUN corepack enable
WORKDIR /app

# What decides the dependencies first, then the install, then the code. A page edit
# keeps the install layer cached. The site has no workspace dependency; it reads
# docs/changelog/user.md for the release notes, and nothing else of docs/, the short release
# notes of packages/i18n/src/release-notes for « Nouveautés », and the example of the developer
# pages from examples/api-client.
# scripts/check-dockerfile-packages.mjs fails CI when a workspace package is missing here.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches patches
COPY apps/docs/package.json apps/docs/
RUN pnpm install --frozen-lockfile --filter "@faufil/docs..."

COPY apps/docs apps/docs
COPY docs/changelog/user.md docs/changelog/user.md
COPY packages/i18n/src/release-notes packages/i18n/src/release-notes
COPY examples/api-client examples/api-client
RUN pnpm --filter @faufil/docs build
# The search must find the right page in the index just built; CI has no build to test.
RUN pnpm --filter @faufil/docs test:search

FROM nginx:1.27-alpine AS runtime
COPY --from=build /app/apps/docs/build /usr/share/nginx/html
COPY apps/docs/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
