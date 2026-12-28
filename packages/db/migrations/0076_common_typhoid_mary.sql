-- #946 — `asset_position_history` becomes a TimescaleDB hypertable, same idiom as
-- `positions` (migration 0004/ADR-0034): partitioned on `captured_at`, 1-day chunks
-- (explicit, not Timescale's 7-day default — see the ticket's derivation from the
-- measured ~13 MB/day production regime), compression on chunks older than 7 days,
-- deliberately NO retention policy (this table carries no `user_id`, so ADR-0003's
-- regime doesn't apply to it, and compression alone already gets the bulk of the win —
-- see the ticket for why retention is a one-line addition later rather than a decision
-- to make now).
--
-- HAND-WRITTEN. `drizzle-kit generate` cannot resolve the primary key's current
-- constraint name (a known drizzle-kit limitation, see its own comment in the
-- generated output) and has no hypertable DSL at all — every statement below replaces
-- what `db:generate` produced. A regeneration will silently drop this file's content;
-- restore it from git if that happens.
--
-- Step 1 — widen the primary key to include the partition column. TimescaleDB requires
-- every unique/primary key to contain it, exactly the constraint `positions` already
-- lives under (migration 0004).
ALTER TABLE "asset_position_history" DROP CONSTRAINT "asset_position_history_pkey";
--> statement-breakpoint
ALTER TABLE "asset_position_history" ADD CONSTRAINT "asset_position_history_id_captured_at_pk" PRIMARY KEY("id","captured_at");
--> statement-breakpoint
-- Step 2 — convert to a hypertable. `migrate_data => true` moves the table's existing
-- rows into chunks as part of the same statement; per the ticket's production
-- measurement (588 MB) this completes in seconds, not a maintenance window, so no
-- separate backfill step is needed. `chunk_time_interval` is explicit 1 day rather than
-- Timescale's 7-day default (decision 2 of the ticket).
SELECT create_hypertable(
	'asset_position_history',
	'captured_at',
	migrate_data => true,
	chunk_time_interval => INTERVAL '1 day'
);
--> statement-breakpoint
-- Step 3 — compression. `segmentby = 'asset_id'` because every read (`listHistory`,
-- ADR-0093's replay) filters to one or a handful of specific Assets within an
-- Operation; `orderby = 'captured_at DESC'` matches the read pattern (most recent
-- first) and keeps same-Asset rows physically adjacent inside a compressed batch.
ALTER TABLE "asset_position_history" SET (
	timescaledb.compress,
	timescaledb.compress_segmentby = 'asset_id',
	timescaledb.compress_orderby = 'captured_at DESC'
);
--> statement-breakpoint
-- Compress chunks whose data is older than 7 days — not sooner, because the native
-- catch-up window is 3 days (`maxDaysToPersist`, ADR-0090), doubled for margin (decision
-- 3 of the ticket): a late-arriving report must always land in an uncompressed chunk.
-- Supported directly on 2.28.3 (DML on a compressed chunk works since 2.11) but
-- noticeably slower, hence never compressing before the window a late report could
-- still touch.
SELECT add_compression_policy('asset_position_history', INTERVAL '7 days');
--> statement-breakpoint
-- Deliberately no retention policy — see the header comment and the ticket's decision
-- 4. A reader of this migration in six months should not mistake the absence for an
-- oversight.
