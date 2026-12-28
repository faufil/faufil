ALTER TABLE "poi_assignments" ALTER COLUMN "poi_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "poi_assignments" ADD COLUMN "target_asset_id" uuid;--> statement-breakpoint
ALTER TABLE "poi_assignments" ADD CONSTRAINT "poi_assignments_target_asset_id_assets_id_fk" FOREIGN KEY ("target_asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- #222 — the destination is polymorphic (a fixed POI, or another Asset in motion):
-- hand-written CHECK constraint (drizzle-kit doesn't generate these), same
-- precedent as 0001's auth_members role/status checks.
ALTER TABLE "poi_assignments"
	ADD CONSTRAINT "poi_assignments_exactly_one_destination_check"
	CHECK (num_nonnulls(poi_id, target_asset_id) = 1);