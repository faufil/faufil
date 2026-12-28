ALTER TABLE "assets" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "teams" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
--
-- HAND-WRITTEN DATA MIGRATION (#890/ADR-0079 decision 5) — NOT produced by
-- `drizzle-kit generate`. A regeneration (e.g. to resolve a parallel-PR index
-- conflict) WILL drop these and they must be restored by hand. Same shape as
-- 0056/0057's Type-catalog backfills.
--
-- Existing Teams adopt their creation order within their Operation, which is what
-- the panel already shows today. `id` breaks a same-millisecond tie.
UPDATE "teams" AS t
SET "position" = ordered.rank - 1
FROM (
	SELECT "id", row_number() OVER (
		PARTITION BY "operation_id" ORDER BY "created_at", "id"
	) AS rank
	FROM "teams"
) AS ordered
WHERE t."id" = ordered."id";--> statement-breakpoint
-- Existing Assets adopt their creation order within their own périmètre: their Team
-- if they have one, or the Operation's "sans équipe" bucket otherwise. Partitioning
-- by (operation_id, team_id) rather than team_id alone keeps every Operation's own
-- "sans équipe" Assets in their own bucket — team_id is NULL for all of them, and a
-- partition on NULL alone would otherwise merge every Operation's unassigned Assets
-- into one shared numbering.
UPDATE "assets" AS t
SET "position" = ordered.rank - 1
FROM (
	SELECT "id", row_number() OVER (
		PARTITION BY "operation_id", "team_id" ORDER BY "created_at", "id"
	) AS rank
	FROM "assets"
) AS ordered
WHERE t."id" = ordered."id";