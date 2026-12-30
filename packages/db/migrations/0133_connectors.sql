-- Connectors, the devices they detect, and a Tracker enrolled through a Connector.
--
-- ⚠️ HAND-WRITTEN lines: the two `SET LOCAL lock_timeout`. A `drizzle-kit generate`
-- regeneration drops them; restore them from git if that happens.
--
-- `positions` is not touched. The ALTER TABLE on `trackers` takes an exclusive lock that
-- blocks reading inserts (their foreign key) until commit; the table holds one row per
-- bound device, so the CHECK validates in milliseconds. `lock_timeout` makes any lock wait
-- fail fast: the migration rolls back with nothing changed rather than queue the API
-- behind it. Do not deploy it in the same run as the positions dedupe migration before it:
-- the migrator runs all pending files in one transaction.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE "connector_detected_devices" (
	"id" uuid PRIMARY KEY NOT NULL,
	"connector_id" uuid NOT NULL,
	"device_id" text NOT NULL,
	"name" text,
	"first_seen_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	CONSTRAINT "connector_detected_devices_seen_order" CHECK (first_seen_at <= last_seen_at)
);
--> statement-breakpoint
CREATE TABLE "connectors" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" uuid NOT NULL,
	"type" text NOT NULL,
	"name" text NOT NULL,
	"key_hash" text,
	"enabled" boolean DEFAULT true NOT NULL,
	"last_reading_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "connectors_key_hash_unique" UNIQUE("key_hash")
);
--> statement-breakpoint
ALTER TABLE "trackers" DROP CONSTRAINT "trackers_secret_hash_unless_meshtastic";--> statement-breakpoint
DROP INDEX "organization_trackers_org_node_uidx";--> statement-breakpoint
ALTER TABLE "organization_trackers" ALTER COLUMN "mode" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "organization_trackers" ADD COLUMN "connector_id" uuid;--> statement-breakpoint
ALTER TABLE "organization_trackers" ADD COLUMN "report_interval_seconds" integer;--> statement-breakpoint
ALTER TABLE "connector_detected_devices" ADD CONSTRAINT "connector_detected_devices_connector_id_connectors_id_fk" FOREIGN KEY ("connector_id") REFERENCES "public"."connectors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connectors" ADD CONSTRAINT "connectors_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "connector_detected_devices_connector_device_uidx" ON "connector_detected_devices" USING btree ("connector_id","device_id");--> statement-breakpoint
ALTER TABLE "organization_trackers" ADD CONSTRAINT "organization_trackers_connector_id_connectors_id_fk" FOREIGN KEY ("connector_id") REFERENCES "public"."connectors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "organization_trackers_connector_node_uidx" ON "organization_trackers" USING btree ("connector_id","node_id");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_trackers_org_node_uidx" ON "organization_trackers" USING btree ("organization_id","node_id") WHERE connector_id IS NULL;--> statement-breakpoint
ALTER TABLE "organization_trackers" ADD CONSTRAINT "organization_trackers_connector_kind" CHECK ((connector_id IS NOT NULL) = (kind = 'external_api'));--> statement-breakpoint
ALTER TABLE "organization_trackers" ADD CONSTRAINT "organization_trackers_mode_meshtastic" CHECK (kind <> 'meshtastic' OR mode IS NOT NULL);--> statement-breakpoint
ALTER TABLE "organization_trackers" ADD CONSTRAINT "organization_trackers_report_interval_range" CHECK (report_interval_seconds IS NULL OR report_interval_seconds BETWEEN 10 AND 86400);--> statement-breakpoint
ALTER TABLE "trackers" ADD CONSTRAINT "trackers_secret_hash_unless_registry" CHECK (secret_hash IS NOT NULL OR kind IN ('meshtastic', 'external_api'));
--> statement-breakpoint
SET LOCAL lock_timeout = DEFAULT;
