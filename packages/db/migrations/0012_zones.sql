CREATE TYPE "public"."zone_kind" AS ENUM('interdite', 'information');--> statement-breakpoint
CREATE TYPE "public"."zone_status" AS ENUM('actif', 'levé');--> statement-breakpoint
CREATE TABLE "zone_status_changes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"zone_id" uuid NOT NULL,
	"status" "zone_status" NOT NULL,
	"changed_by_user_id" text,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "zones" (
	"id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" "zone_kind" NOT NULL,
	"zone_type_id" uuid NOT NULL,
	"geometry" jsonb NOT NULL,
	"status" "zone_status" DEFAULT 'actif' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "zone_status_changes" ADD CONSTRAINT "zone_status_changes_zone_id_zones_id_fk" FOREIGN KEY ("zone_id") REFERENCES "public"."zones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zone_status_changes" ADD CONSTRAINT "zone_status_changes_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zones" ADD CONSTRAINT "zones_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zones" ADD CONSTRAINT "zones_zone_type_id_zone_types_id_fk" FOREIGN KEY ("zone_type_id") REFERENCES "public"."zone_types"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
-- Hand-added (ADR-0023) — set_updated_at() is defined in migration 0001.
CREATE TRIGGER zones_set_updated_at
	BEFORE UPDATE ON zones
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();