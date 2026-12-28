CREATE TYPE "public"."tracker_kind" AS ENUM('fake', 'meshtastic', 'aprs', 'external_api', 'organization', 'user');--> statement-breakpoint
CREATE TABLE "trackers" (
	"id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"kind" "tracker_kind" NOT NULL,
	"label" text NOT NULL,
	"secret_hash" text NOT NULL,
	"user_id" text,
	"asset_id" uuid,
	"battery_level" integer,
	"firmware_version" text,
	"last_seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trackers_secret_hash_unique" UNIQUE("secret_hash"),
	CONSTRAINT "trackers_owner_exactly_one" CHECK ((user_id IS NULL) <> (asset_id IS NULL))
);
--> statement-breakpoint
ALTER TABLE "positions" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "positions" ADD COLUMN "tracker_id" uuid;--> statement-breakpoint
ALTER TABLE "trackers" ADD CONSTRAINT "trackers_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trackers" ADD CONSTRAINT "trackers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trackers" ADD CONSTRAINT "trackers_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "positions" ADD CONSTRAINT "positions_tracker_id_trackers_id_fk" FOREIGN KEY ("tracker_id") REFERENCES "public"."trackers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "positions" ADD CONSTRAINT "positions_source_exactly_one" CHECK ((user_id IS NULL) <> (tracker_id IS NULL));