ALTER TABLE "zone_type_templates" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "zone_types" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
--
-- HAND-WRITTEN DATA MIGRATION (#647/ADR-0079 decision 5) — NOT produced by
-- `drizzle-kit generate`. A regeneration WILL drop these; restore them by hand. Same
-- shape as 0056 (POI) and 0057 (Moyen), the last of the three.
--
-- Existing catalogs adopt their creation order, which is what every screen already
-- shows today. `id` breaks a same-millisecond tie so the numbering is deterministic
-- and matches the read order the routers now use.
UPDATE "zone_type_templates" AS t
SET "position" = ordered.rank - 1
FROM (
	SELECT "id", row_number() OVER (
		PARTITION BY "organization_id" ORDER BY "created_at", "id"
	) AS rank
	FROM "zone_type_templates"
) AS ordered
WHERE t."id" = ordered."id";--> statement-breakpoint
UPDATE "zone_types" AS t
SET "position" = ordered.rank - 1
FROM (
	SELECT "id", row_number() OVER (
		PARTITION BY "operation_id" ORDER BY "created_at", "id"
	) AS rank
	FROM "zone_types"
) AS ordered
WHERE t."id" = ordered."id";
