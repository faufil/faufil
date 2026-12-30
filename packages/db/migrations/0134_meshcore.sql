CREATE TABLE "meshcore_connector_settings" (
	"connector_id" uuid PRIMARY KEY NOT NULL,
	"world_region" text DEFAULT 'europe' NOT NULL,
	"position_interval_seconds" integer DEFAULT 300 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meshcore_connector_settings_interval_min" CHECK (position_interval_seconds >= 120)
);
--> statement-breakpoint
CREATE TABLE "operation_meshcore_channels" (
	"operation_id" uuid PRIMARY KEY NOT NULL,
	"network" text DEFAULT 'own' NOT NULL,
	"meshcore_region" text DEFAULT 'fr' NOT NULL,
	"channel_name" text,
	"channel_key_encrypted" text,
	"channel_created_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "operation_meshcore_channels_network" CHECK (network IN ('own', 'public')),
	CONSTRAINT "operation_meshcore_channels_key_with_name" CHECK ((channel_name IS NULL) = (channel_key_encrypted IS NULL))
);
--> statement-breakpoint
ALTER TABLE "meshcore_connector_settings" ADD CONSTRAINT "meshcore_connector_settings_connector_id_connectors_id_fk" FOREIGN KEY ("connector_id") REFERENCES "public"."connectors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operation_meshcore_channels" ADD CONSTRAINT "operation_meshcore_channels_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "connectors_one_per_organization_uidx" ON "connectors" USING btree ("organization_id","type") WHERE type IN ('meshcore');