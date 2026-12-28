-- #1376 — audit-identified missing indexes across hot read/write paths, the exact
-- mechanism migration 0079 (#1121) already fixed once for `positions`' asset_id/
-- tracker_id gap. Every index below is CREATE INDEX (not CONCURRENTLY): drizzle-kit
-- migrate wraps the whole file in one transaction, and CONCURRENTLY cannot run inside
-- one — same trade-off 0079/0061 already accepted for `positions`. `positions` and
-- `asset_position_history` are the two multi-million-row hypertables here, so this
-- deploy should budget the same short write-stall window 0079 documents.
--
-- `positions(operation_id, user_id, captured_at)` goes first per the issue's own
-- framing: `positions` had NO index at all covering `operation_id`, so the
-- anonymization sweep (history-retention.ts), every `DELETE FROM operations` cascade,
-- and `positionRouter.listLatestByUser` (Équipes panel) all fell back to a full
-- hypertable scan (measured: 4.36M rows). `user_id`/`captured_at DESC` after it match
-- `listLatestByUser`'s own `DISTINCT ON (user_id) ... WHERE operation_id = $1 ORDER BY
-- user_id, captured_at DESC` exactly, so that query is served with no extra sort.
CREATE INDEX "positions_operation_user_captured_at_idx" ON "positions" USING btree ("operation_id","user_id","captured_at" DESC NULLS LAST);--> statement-breakpoint
-- `instanceAdmin.listTrackerFreshness` runs an instance-wide `DISTINCT ON (operation_id,
-- user_id, asset_id) ... ORDER BY received_at DESC` with no equality prefix at all
-- (it spans every Operation, polled every 15s) — the composite above can't bound it.
-- That query is now itself bounded by a `received_at >= cutoff` WHERE clause
-- (instance-admin.ts) instead of scanning full history each time; this index is what
-- turns that bound into a cheap ranged Index Scan rather than a scan of every chunk.
CREATE INDEX "positions_received_at_idx" ON "positions" USING btree ("received_at" DESC NULLS LAST);--> statement-breakpoint
-- `replay.ts`'s map-trail/replay-window query: `WHERE operation_id = $1 AND asset_id
-- IN (...) AND captured_at >= $since [AND captured_at <= $until] ORDER BY captured_at
-- DESC`, same unindexed hypertable gap as `positions` above (this table carried no
-- index at all beyond its primary key).
CREATE INDEX "asset_position_history_operation_asset_captured_idx" ON "asset_position_history" USING btree ("operation_id","asset_id","captured_at" DESC NULLS LAST);--> statement-breakpoint
-- `assignments` already had `(operation_id, ended_at)` (#793) for `assignment.listActive`,
-- but the far more common shape across this codebase (assignment.ts,
-- asset-self-service-change.ts, temporary-asset.ts, poi-assignment.ts, instance-admin.ts…)
-- is the exclusivity check `WHERE operation_id = ? AND user_id = ? AND ended_at IS NULL`
-- — "does this User already have an active assignment in this Operation" — run on nearly
-- every assignment write. Widened to a 3-column composite rather than adding a second
-- index: the old 2-column shape still resolves from this one via an equality-bound
-- `operation_id` prefix scan, `ended_at` checked in the same index-only pass.
DROP INDEX "assignments_operation_id_ended_at_idx";--> statement-breakpoint
CREATE INDEX "assignments_operation_id_user_id_ended_at_idx" ON "assignments" USING btree ("operation_id","user_id","ended_at");--> statement-breakpoint
-- `poi_assignment_routes` carried no index at all. Every call site (poi-assignment-
-- routing.ts, poi-assignment.ts) fetches routes as `WHERE poi_assignment_id = ? ORDER
-- BY computed_at DESC` — one composite serves both the equality filter and the sort.
CREATE INDEX "poi_assignment_routes_poi_assignment_id_computed_at_idx" ON "poi_assignment_routes" USING btree ("poi_assignment_id","computed_at" DESC NULLS LAST);--> statement-breakpoint
-- `poi_assignments` carried no index at all. Three shapes recur across the codebase:
-- the Moyen's own current-dispatch check (`asset_id`+`ended_at IS NULL`, run on nearly
-- every field/PC dispatch action)...
CREATE INDEX "poi_assignments_asset_id_ended_at_idx" ON "poi_assignments" USING btree ("asset_id","ended_at");--> statement-breakpoint
-- ...the per-Operation active-dispatch list (`operation_id`+`ended_at IS NULL`)...
CREATE INDEX "poi_assignments_operation_id_ended_at_idx" ON "poi_assignments" USING btree ("operation_id","ended_at");--> statement-breakpoint
-- ...and "is this POI still targeted" (poi.ts's visibility rule, temporary-poi.ts,
-- import-batch.ts), looked up by `poi_id` alone.
CREATE INDEX "poi_assignments_poi_id_idx" ON "poi_assignments" USING btree ("poi_id");--> statement-breakpoint
-- `points_of_interest`/`zones` carried no index at all: `poi.list`/`zone.list` and
-- every other per-Operation read filter on `operation_id` alone, the same unindexed-FK
-- gap #793 already fixed on `poiTypes`/`zoneTypes`/`assignments`.
CREATE INDEX "points_of_interest_operation_id_idx" ON "points_of_interest" USING btree ("operation_id");--> statement-breakpoint
CREATE INDEX "zones_operation_id_idx" ON "zones" USING btree ("operation_id");--> statement-breakpoint
-- `resolveAssetPauseIntervals` (position.ts) runs `WHERE target_type = 'asset' AND
-- target_id = ? AND code = 'ASSET_STATUS_CHANGED' ORDER BY created_at` on **every
-- native position batch** to reconstruct an Asset's Pause intervals; import-batch.ts
-- and instance-journal.ts share the same `(target_type, target_id)` equality shape.
-- `created_at` trails so the ORDER BY above is satisfied by the same index.
CREATE INDEX "log_entries_target_type_target_id_created_at_idx" ON "log_entries" USING btree ("target_type","target_id","created_at");--> statement-breakpoint
-- #1376 — Better Auth's own `sessions` table (packages/db/src/auth-schema.ts) has no
-- index on `expires_at`, and nothing ever purges expired rows (Better Auth doesn't do
-- this itself): 146 110 stale rows measured in local dev. Hand-added here rather than
-- declared in auth-schema.ts, which is regenerated wholesale by `pnpm auth:generate`
-- from the Better Auth CLI's own plugin config and isn't meant to carry an
-- application-specific performance index that regeneration knows nothing about — the
-- same "hand-added SQL invisible to schema.ts" idiom this package already uses for
-- `create_hypertable` (migration 0004/0076). Supports the new `purge:expired-sessions`
-- script's `WHERE expires_at < $cutoff` delete.
CREATE INDEX "sessions_expires_at_idx" ON "sessions" USING btree ("expires_at");
