-- Hand-added (ADR-0034) — first migration touching PostGIS/TimescaleDB (cahier des
-- charges §6, ADR-0014). Both extensions already ship in the timescale/timescaledb-ha
-- image used by docker-compose.yml, no image change needed.
CREATE EXTENSION IF NOT EXISTS postgis;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS timescaledb;
--> statement-breakpoint
CREATE TABLE "asset_positions" (
	"asset_id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"lat" double precision NOT NULL,
	"lon" double precision NOT NULL,
	"accuracy" double precision NOT NULL,
	"last_captured_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assignments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"asset_id" uuid NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "positions" (
	"id" uuid NOT NULL,
	"operation_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"asset_id" uuid NOT NULL,
	"lat" double precision NOT NULL,
	"lon" double precision NOT NULL,
	"accuracy" double precision NOT NULL,
	"heading" double precision,
	"speed" double precision,
	"battery_level" integer,
	"captured_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "positions_id_captured_at_pk" PRIMARY KEY("id","captured_at")
);
--> statement-breakpoint
ALTER TABLE "asset_positions" ADD CONSTRAINT "asset_positions_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_positions" ADD CONSTRAINT "asset_positions_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "positions" ADD CONSTRAINT "positions_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "positions" ADD CONSTRAINT "positions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "positions" ADD CONSTRAINT "positions_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
-- Hand-added (ADR-0034) — convert to a TimescaleDB hypertable, partitioned on the
-- client-supplied capture timestamp (not receivedAt). Insert-only log, no updated_at
-- trigger below for this table.
SELECT create_hypertable('positions', 'captured_at');
--> statement-breakpoint
-- Hand-added (ADR-0023) — set_updated_at() is defined in migration 0001; assignments
-- and asset_positions are mutable, positions (above) is an insert-only log and is
-- deliberately excluded.
CREATE TRIGGER assignments_set_updated_at
	BEFORE UPDATE ON assignments
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER asset_positions_set_updated_at
	BEFORE UPDATE ON asset_positions
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();