# `@faufil/db`

Postgres/PostGIS/TimescaleDB schema and migrations, with **Drizzle**: it fits
PostGIS better (no fighting an `Unsupported` type as with Prisma) and TimescaleDB too
(editable SQL migrations for hypertables), and it ships no external engine binary, which
matters for a strictly off-grid deployment.

**TimescaleDB is not optional**: it was chosen from the start for position history, a
high-frequency stream.

Prerequisite: `docker compose up -d postgres` from the repository root (image
`timescale/timescaledb-ha`, PostGIS and TimescaleDB included).

The schema (`src/schema.ts`, which re-exports `src/schema/*.ts`) covers about fifty
Faufil-owned tables: Organizations, Operations, Teams, Assets and their configurable Types
(Template → Operation copy), invitations and memberships at both the Organization and the
Operation level, points of interest and their dispatches, `positions`/`asset_positions`
(real-time pipeline). Better Auth's own tables live in `auth-schema.ts`,
regenerated with `pnpm auth:generate` and never edited by hand.

Timescale's native retention policies delete, they do not anonymize. GDPR anonymization
is application logic: the sweep of closed Operations in
`packages/shared/src/history-retention.ts`, and anonymization on account deletion
in `packages/db/src/account-deletion.ts`.
