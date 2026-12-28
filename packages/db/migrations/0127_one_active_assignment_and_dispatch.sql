-- #2494 — end the duplicates two simultaneous gestures left behind, keeping the most
-- recent one active, before the indexes below forbid them.
UPDATE "assignments" AS a SET "ended_at" = now(), "updated_at" = now()
WHERE a."ended_at" IS NULL AND a."user_id" IS NOT NULL AND EXISTS (
	SELECT 1 FROM "assignments" AS b
	WHERE b."operation_id" = a."operation_id" AND b."user_id" = a."user_id" AND b."ended_at" IS NULL
		AND (b."started_at", b."created_at", b."id") > (a."started_at", a."created_at", a."id")
);--> statement-breakpoint
UPDATE "poi_assignments" AS a SET "ended_at" = now(), "updated_at" = now()
WHERE a."ended_at" IS NULL AND EXISTS (
	SELECT 1 FROM "poi_assignments" AS b
	WHERE b."asset_id" = a."asset_id" AND b."ended_at" IS NULL
		AND (b."started_at", b."created_at", b."id") > (a."started_at", a."created_at", a."id")
);--> statement-breakpoint
CREATE UNIQUE INDEX "assignments_one_active_per_user_uidx" ON "assignments" USING btree ("operation_id","user_id") WHERE ended_at IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "poi_assignments_one_active_per_asset_uidx" ON "poi_assignments" USING btree ("asset_id") WHERE ended_at IS NULL;
