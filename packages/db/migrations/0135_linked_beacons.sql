CREATE TABLE "linked_beacons" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"phone_id" text NOT NULL,
	"operation_id" uuid NOT NULL,
	"type" text NOT NULL,
	"name" text NOT NULL,
	"model" text,
	"firmware_version" text,
	"battery_percent" integer,
	"channel_ok" boolean NOT NULL,
	"connected" boolean NOT NULL,
	"reported_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "linked_beacons_battery_range" CHECK (battery_percent IS NULL OR battery_percent BETWEEN 0 AND 100)
);
--> statement-breakpoint
ALTER TABLE "linked_beacons" ADD CONSTRAINT "linked_beacons_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "linked_beacons" ADD CONSTRAINT "linked_beacons_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "linked_beacons_user_phone_uidx" ON "linked_beacons" USING btree ("user_id","phone_id");--> statement-breakpoint
CREATE INDEX "linked_beacons_operation_idx" ON "linked_beacons" USING btree ("operation_id");