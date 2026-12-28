CREATE TYPE "public"."organization_tracker_mode" AS ENUM('private', 'public');--> statement-breakpoint
CREATE TABLE "operation_meshtastic_channels" (
	"id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"channel_name" text NOT NULL,
	"position_psk" text NOT NULL,
	"messages_psk" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "operation_meshtastic_channels_operation_id_unique" UNIQUE("operation_id")
);
--> statement-breakpoint
CREATE TABLE "organization_trackers" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" uuid NOT NULL,
	"kind" "tracker_kind" NOT NULL,
	"mode" "organization_tracker_mode" NOT NULL,
	"node_id" text NOT NULL,
	"label" text NOT NULL,
	"last_battery_level" integer,
	"last_firmware_version" text,
	"last_seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "trackers" ALTER COLUMN "secret_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "trackers" ADD COLUMN "organization_tracker_id" uuid;--> statement-breakpoint
ALTER TABLE "operation_meshtastic_channels" ADD CONSTRAINT "operation_meshtastic_channels_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_trackers" ADD CONSTRAINT "organization_trackers_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "organization_trackers_org_node_uidx" ON "organization_trackers" USING btree ("organization_id","node_id");--> statement-breakpoint
ALTER TABLE "trackers" ADD CONSTRAINT "trackers_organization_tracker_id_organization_trackers_id_fk" FOREIGN KEY ("organization_tracker_id") REFERENCES "public"."organization_trackers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trackers" ADD CONSTRAINT "trackers_secret_hash_unless_meshtastic" CHECK (secret_hash IS NOT NULL OR kind = 'meshtastic');--> statement-breakpoint
-- ADR-0023 — the generic `updated_at` trigger, attached to every Navis-owned table
-- carrying an `updated_at` column (Drizzle has no trigger DSL, so this is hand-written;
-- see 0001_updated-at-trigger-and-member-role-check.sql). `organization_trackers` has
-- no `updated_at` (its health mirror + `last_seen_at` are app-written on report), so it
-- needs no trigger.
CREATE TRIGGER operation_meshtastic_channels_set_updated_at
	BEFORE UPDATE ON operation_meshtastic_channels
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();
