ALTER TABLE "asset_type_templates" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "asset_types" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
--
-- HAND-WRITTEN DATA MIGRATION (#646/ADR-0079 decision 5) — NOT produced by
-- `drizzle-kit generate`. A regeneration (e.g. to resolve a parallel-PR index
-- conflict) WILL drop these and they must be restored by hand. Same shape as
-- 0056's POI backfill.
--
-- Existing catalogs adopt their creation order, which is what every screen already
-- shows today. `id` breaks a same-millisecond tie so the numbering is deterministic
-- and matches the read order the routers now use.
UPDATE "asset_type_templates" AS t
SET "position" = ordered.rank - 1
FROM (
	SELECT "id", row_number() OVER (
		PARTITION BY "organization_id" ORDER BY "created_at", "id"
	) AS rank
	FROM "asset_type_templates"
) AS ordered
WHERE t."id" = ordered."id";--> statement-breakpoint
UPDATE "asset_types" AS t
SET "position" = ordered.rank - 1
FROM (
	SELECT "id", row_number() OVER (
		PARTITION BY "operation_id" ORDER BY "created_at", "id"
	) AS rank
	FROM "asset_types"
) AS ordered
WHERE t."id" = ordered."id";
