-- #788 / D4 — server-side idempotence for `positions`.
--
-- The `CREATE UNIQUE INDEX` at the bottom is the only schema-diffed statement here
-- (schema.ts's `positions_user_captured_at_uniq`); everything above it is a
-- HAND-WRITTEN data migration that must run first, because the index cannot be
-- created while duplicates exist. A `drizzle-kit generate` regeneration will drop
-- these steps silently — restore them from git if that ever happens.
--
-- Why duplicates exist at all: `onLocation` and `onHeartbeat` can carry the *same*
-- SDK `Location`, so both produce the same `captured_at`, and `insertAndPublishPosition`
-- minted a fresh `generateId()` per call. Production traces contain strictly identical
-- rows (same coordinates, accuracy, heading, speed, battery). #788 adds a client-side
-- timeout and retry on top of that, which would make it worse — a request that times
-- out but succeeded server-side gets re-sent — so the guarantee has to be a database
-- constraint, not client discipline.
--
-- Scope: rows with `user_id IS NOT NULL` only. Tracker-sourced rows (ADR-0063) and
-- anonymized rows (ADR-0080) both carry a NULL `user_id` and are never in conflict
-- with each other under NULLS DISTINCT (the Postgres default) — this migration does
-- not read, delete or constrain a single one of them.
--
-- ⚠️ The DELETE below is IRREVERSIBLE. Back the database up before running this in
-- production. There is no down migration for it; the index alone can be undone with
-- `DROP INDEX positions_user_captured_at_uniq`.
--
-- Run this READ-ONLY query against production before deploying, to know in advance
-- what the DELETE will touch (it is the same shape as step 1 below):
--
--   SELECT count(*) AS duplicate_groups, coalesce(sum(occurrences - 1), 0) AS rows_to_delete
--   FROM (SELECT count(*) AS occurrences FROM positions WHERE user_id IS NOT NULL
--         GROUP BY user_id, captured_at HAVING count(*) > 1) g;
--
-- And this one to inspect any group the audit refuses to accept:
--
--   SELECT user_id, captured_at, id, lat, lon, accuracy, heading, speed, battery_level, received_at
--   FROM positions
--   WHERE (user_id, captured_at) IN (
--     SELECT user_id, captured_at FROM positions WHERE user_id IS NOT NULL
--     GROUP BY user_id, captured_at
--     HAVING count(*) > 1 AND count(DISTINCT (lat, lon, accuracy, heading, speed)) > 1)
--   ORDER BY user_id, captured_at, received_at;
--
-- Steps 1 and 2 of the ticket (count, then audit) run as one guarded DO block: the
-- counts are RAISEd as NOTICEs so they land in the deploy log, and a group whose rows
-- disagree on the *position* aborts the whole migration instead of silently picking a
-- winner. "Keep the oldest" is only a neutral choice when the rows describe the same
-- place at the same instant; when they do not, the decision belongs to a human,
-- exactly as the ticket asks. Divergence in `battery_level` alone does not qualify —
-- it is transmission-time telemetry, not part of the reading (see the NOTICE below).
DO $$
DECLARE
	duplicate_groups bigint;
	rows_to_delete bigint;
	divergent_groups bigint;
	divergent_battery_groups bigint;
	divergent_owner_groups bigint;
BEGIN
	SELECT count(*), coalesce(sum(occurrences - 1), 0)
		INTO duplicate_groups, rows_to_delete
	FROM (
		SELECT count(*) AS occurrences
		FROM positions
		WHERE user_id IS NOT NULL
		GROUP BY user_id, captured_at
		HAVING count(*) > 1
	) grouped;

	RAISE NOTICE '[#788] duplicate (user_id, captured_at) groups: %; rows to delete: %',
		duplicate_groups, rows_to_delete;

	-- The audit list is the *geographic* reading: lat/lon/accuracy/heading/speed.
	-- `battery_level` is deliberately NOT in it — see the NOTICE below. `count(DISTINCT
	-- (…))` over a row constructor treats NULLs as equal, which is what "identical"
	-- means for these nullable columns.
	SELECT count(*) INTO divergent_groups
	FROM (
		SELECT 1
		FROM positions
		WHERE user_id IS NOT NULL
		GROUP BY user_id, captured_at
		HAVING count(*) > 1
		   AND count(DISTINCT (lat, lon, accuracy, heading, speed)) > 1
	) diverging;

	IF divergent_groups > 0 THEN
		RAISE EXCEPTION
			'[#788] % duplicate (user_id, captured_at) group(s) hold DIVERGENT readings. Deleting all but the oldest would lose real data, so this migration refuses to run. Escalate: inspect them with the query in this file''s header before deciding.',
			divergent_groups;
	END IF;

	-- Not an abort condition, but worth seeing in the deploy log. `battery_level` is
	-- sampled when the report is *transmitted*, not at `captured_at`: a re-send of a
	-- buffered fix minutes later legitimately carries a lower charge. Two rows that
	-- agree on every coordinate and differ by a percent of battery are the same
	-- reading sent twice — exactly what this migration exists to collapse — so
	-- aborting on them would make the migration permanently unrunnable against real
	-- production data (it did: 1503 groups, 0 of them geographically divergent).
	SELECT count(*) INTO divergent_battery_groups
	FROM (
		SELECT 1
		FROM positions
		WHERE user_id IS NOT NULL
		GROUP BY user_id, captured_at
		HAVING count(*) > 1
		   AND count(DISTINCT battery_level) > 1
	) diverging_battery;

	IF divergent_battery_groups > 0 THEN
		RAISE NOTICE '[#788] % duplicate group(s) share an identical geographic reading but differ on battery_level (re-send after the charge moved); the oldest is kept.',
			divergent_battery_groups;
	END IF;

	-- A re-send that landed after the crew was reassigned would show up here.
	SELECT count(*) INTO divergent_owner_groups
	FROM (
		SELECT 1
		FROM positions
		WHERE user_id IS NOT NULL
		GROUP BY user_id, captured_at
		HAVING count(*) > 1
		   AND count(DISTINCT (asset_id, operation_id)) > 1
	) diverging_owner;

	IF divergent_owner_groups > 0 THEN
		RAISE NOTICE '[#788] % duplicate group(s) carry identical readings but differ on (asset_id, operation_id); the oldest is kept.',
			divergent_owner_groups;
	END IF;
END $$;
--> statement-breakpoint
-- Step 3 — keep the row received first, drop the rest. `received_at` is the ticket's
-- criterion; `id` breaks a tie (UUIDv7 is time-ordered, so the smaller id is also the
-- earlier one) because two rows sharing a `received_at` to the microsecond would
-- otherwise both survive and the index creation below would fail.
--
-- Matched on the full primary key `(id, captured_at)` — `positions` is a hypertable
-- partitioned on `captured_at`, so including it lets the planner prune chunks instead
-- of scanning every one of them.
DELETE FROM positions p
USING (
	SELECT id, captured_at
	FROM (
		SELECT
			id,
			captured_at,
			row_number() OVER (
				PARTITION BY user_id, captured_at
				ORDER BY received_at ASC, id ASC
			) AS rank_in_group
		FROM positions
		WHERE user_id IS NOT NULL
	) ranked
	WHERE rank_in_group > 1
) doomed
WHERE p.id = doomed.id AND p.captured_at = doomed.captured_at;
--> statement-breakpoint
-- Step 4 — the constraint itself. `captured_at` is in the key because TimescaleDB
-- requires the partition column in every unique index; it also happens to be exactly
-- the business key ("a person is in one place at one instant").
CREATE UNIQUE INDEX "positions_user_captured_at_uniq" ON "positions" USING btree ("user_id","captured_at");
