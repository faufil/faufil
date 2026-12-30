-- One Tracker reading is stored once: unique index on `positions (tracker_id, captured_at)`.
--
-- ⚠️ HAND-WRITTEN steps: everything above the CREATE UNIQUE INDEX. A `drizzle-kit
-- generate` regeneration drops them silently; restore them from git if that happens.
--
-- ⚠️ The DELETEs are IRREVERSIBLE. Check that a backup of the day exists and restores
-- before deploying. Before this index, a Meshtastic or fake reading sent twice was
-- inserted twice. For each (tracker_id, captured_at) only the row received first is kept
-- (`received_at`, then `id`), even when the coordinates differ: the first one received is
-- the one that was broadcast and drawn on the map, so the stored trail keeps matching
-- what the crews saw. Rows with `tracker_id IS NULL` (phones, anonymized trails) are never read,
-- deleted or constrained here (NULLS DISTINCT).
--
-- Read-only count to run against production first:
--
--   SELECT count(*) AS duplicate_groups, coalesce(sum(n - 1), 0) AS rows_to_delete,
--          count(*) FILTER (WHERE places > 1) AS groups_with_different_coordinates
--   FROM (SELECT count(*) AS n, count(DISTINCT (lat, lon)) AS places
--         FROM positions WHERE tracker_id IS NOT NULL
--         GROUP BY tracker_id, captured_at HAVING count(*) > 1) g;
--
-- Locking. Only `positions` is touched: no ALTER TABLE, no lock on `trackers` or any
-- other table: a reading inserted meanwhile takes a lock on `trackers` (its foreign key)
-- and, for a new chunk, on every table `positions` references, so holding any of them
-- here would deadlock with it.
--   1. The bulk DELETE runs without a table lock: readings keep being inserted.
--   2. LOCK ... IN SHARE MODE then stops writes to `positions` until commit, a second
--      DELETE removes the duplicates inserted during step 1 (only recent rows, through
--      `positions_received_at_idx`), and the index is built. Writes are stalled for
--      steps 2 and the index build only.
-- `lock_timeout` makes every lock wait (table or row) fail fast: the migration aborts and
-- rolls back with nothing changed rather than queue the API behind it. Deploy this file
-- alone: the migrator runs all pending files in one transaction, so a file before it that
-- locks another table would keep that lock for the whole run.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
DO $$
DECLARE
	rows_deleted bigint;
	duplicate_groups bigint;
	rows_with_other_coordinates bigint;
BEGIN
	WITH deleted AS (
		DELETE FROM positions p
		USING (
			SELECT id, captured_at, tracker_id, (lat, lon) IS DISTINCT FROM (kept_lat, kept_lon) AS differs_from_kept
			FROM (
				SELECT
					id, captured_at, tracker_id, lat, lon,
					row_number() OVER w AS rank_in_group,
					first_value(lat) OVER w AS kept_lat,
					first_value(lon) OVER w AS kept_lon
				FROM positions
				WHERE tracker_id IS NOT NULL
				WINDOW w AS (PARTITION BY tracker_id, captured_at ORDER BY received_at ASC, id ASC)
			) ranked
			WHERE rank_in_group > 1
		) duplicate
		-- The full primary key: `captured_at` lets TimescaleDB prune chunks.
		WHERE p.id = duplicate.id AND p.captured_at = duplicate.captured_at
		RETURNING duplicate.tracker_id, duplicate.captured_at, duplicate.differs_from_kept
	)
	SELECT count(*), count(DISTINCT (tracker_id, captured_at)), count(*) FILTER (WHERE differs_from_kept)
		INTO rows_deleted, duplicate_groups, rows_with_other_coordinates
	FROM deleted;

	RAISE NOTICE 'tracker positions dedupe: % duplicate (tracker_id, captured_at) groups, % rows deleted, % of them at other coordinates than the kept row',
		duplicate_groups, rows_deleted, rows_with_other_coordinates;
END $$;
--> statement-breakpoint
LOCK TABLE positions IN SHARE MODE;
--> statement-breakpoint
-- Duplicates committed after the snapshot of the DELETE above. `now()` is the start of
-- the migrator's transaction, before that DELETE began, so every such row is in the
-- window; the ten minutes leave room for an insert that started earlier and was slow. The earliest row of a group never matches the EXISTS, so it stays.
DO $$
DECLARE
	late_rows_deleted bigint;
BEGIN
	DELETE FROM positions p
	WHERE p.tracker_id IS NOT NULL
		AND p.received_at >= now() - interval '10 minutes'
		AND EXISTS (
			SELECT 1 FROM positions kept
			WHERE kept.tracker_id = p.tracker_id
				AND kept.captured_at = p.captured_at
				AND (kept.received_at, kept.id) < (p.received_at, p.id)
		);
	GET DIAGNOSTICS late_rows_deleted = ROW_COUNT;
	RAISE NOTICE 'tracker positions dedupe: % duplicate rows inserted during the migration deleted',
		late_rows_deleted;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX "positions_tracker_captured_at_uniq" ON "positions" USING btree ("tracker_id","captured_at");
--> statement-breakpoint
SET LOCAL lock_timeout = DEFAULT;
