ALTER TABLE "poi_type_templates" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "poi_types" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
--
-- HAND-WRITTEN DATA MIGRATION (#645/ADR-0079 decision 5) — NOT produced by
-- `drizzle-kit generate`. If this migration is ever regenerated (e.g. to resolve a
-- parallel-PR index conflict), these statements WILL be dropped and must be restored.
--
-- Existing catalogs adopt their creation order, which is what every screen already
-- shows today — the migration must surprise nobody. `id` breaks a same-millisecond
-- tie so the numbering is deterministic, matching the read order the routers now use.
UPDATE "poi_type_templates" AS t
SET "position" = ordered.rank - 1
FROM (
	SELECT "id", row_number() OVER (
		PARTITION BY "organization_id" ORDER BY "created_at", "id"
	) AS rank
	FROM "poi_type_templates"
) AS ordered
WHERE t."id" = ordered."id";--> statement-breakpoint
UPDATE "poi_types" AS t
SET "position" = ordered.rank - 1
FROM (
	SELECT "id", row_number() OVER (
		PARTITION BY "operation_id" ORDER BY "created_at", "id"
	) AS rank
	FROM "poi_types"
) AS ordered
WHERE t."id" = ordered."id";
