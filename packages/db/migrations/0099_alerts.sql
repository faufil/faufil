CREATE TYPE "public"."alert_cause" AS ENUM('sos', 'check_in_missed', 'signal_lost', 'battery_low');--> statement-breakpoint
CREATE TYPE "public"."alert_close_reason" AS ENUM('lifted', 'news_received', 'recharged', 'outing_ended');--> statement-breakpoint
CREATE TYPE "public"."alert_state" AS ENUM('open', 'acknowledged', 'closed');--> statement-breakpoint
CREATE TABLE "alerts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"user_id" text,
	"cause" "alert_cause" NOT NULL,
	"state" "alert_state" DEFAULT 'open' NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"acknowledged_at" timestamp with time zone,
	"acknowledged_by" text,
	"closed_at" timestamp with time zone,
	"closed_by" text,
	"close_reason" "alert_close_reason",
	"escalated_at" timestamp with time zone,
	"last_lat" double precision,
	"last_lon" double precision,
	"last_captured_at" timestamp with time zone,
	"last_battery_level" integer,
	"solo_outing_id" uuid
);
--> statement-breakpoint
ALTER TABLE "operations" ADD COLUMN "sos_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_acknowledged_by_users_id_fk" FOREIGN KEY ("acknowledged_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "alerts_operation_state_opened_idx" ON "alerts" USING btree ("operation_id","state","opened_at");--> statement-breakpoint
CREATE UNIQUE INDEX "alerts_one_active_sos_per_asset_uidx" ON "alerts" USING btree ("asset_id") WHERE cause = 'sos' AND state <> 'closed';