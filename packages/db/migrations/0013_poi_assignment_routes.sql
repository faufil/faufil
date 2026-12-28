CREATE TYPE "public"."route_status" AS ENUM('ok', 'not_found', 'unavailable');--> statement-breakpoint
CREATE TABLE "poi_assignment_routes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"poi_assignment_id" uuid NOT NULL,
	"status" "route_status" NOT NULL,
	"geometry" jsonb,
	"profile" "asset_type_profile" NOT NULL,
	"active_zone_ids" jsonb NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "poi_assignment_routes" ADD CONSTRAINT "poi_assignment_routes_poi_assignment_id_poi_assignments_id_fk" FOREIGN KEY ("poi_assignment_id") REFERENCES "public"."poi_assignments"("id") ON DELETE cascade ON UPDATE no action;