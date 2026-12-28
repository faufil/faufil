CREATE TABLE "solo_outing_check_ins" (
	"solo_outing_id" uuid NOT NULL,
	"client_id" text NOT NULL,
	"captured_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "solo_outings" (
	"id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"user_id" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_by" text,
	"planned_end_at" timestamp with time zone NOT NULL,
	"check_in_interval_minutes" integer NOT NULL,
	"grace_minutes" integer NOT NULL,
	"signal_lost_minutes" integer NOT NULL,
	"next_check_in_due_at" timestamp with time zone NOT NULL,
	"no_network_until" timestamp with time zone,
	"last_check_in_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"ended_by" text
);
--> statement-breakpoint
ALTER TABLE "operations" ADD COLUMN "solo_outing_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "operations" ADD COLUMN "solo_check_in_interval_minutes" integer DEFAULT 60 NOT NULL;--> statement-breakpoint
ALTER TABLE "operations" ADD COLUMN "solo_grace_minutes" integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE "operations" ADD COLUMN "solo_signal_lost_minutes" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "operations" ADD COLUMN "battery_low_threshold_percent" integer DEFAULT 20 NOT NULL;--> statement-breakpoint
ALTER TABLE "solo_outing_check_ins" ADD CONSTRAINT "solo_outing_check_ins_solo_outing_id_solo_outings_id_fk" FOREIGN KEY ("solo_outing_id") REFERENCES "public"."solo_outings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solo_outings" ADD CONSTRAINT "solo_outings_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solo_outings" ADD CONSTRAINT "solo_outings_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solo_outings" ADD CONSTRAINT "solo_outings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solo_outings" ADD CONSTRAINT "solo_outings_started_by_users_id_fk" FOREIGN KEY ("started_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solo_outings" ADD CONSTRAINT "solo_outings_ended_by_users_id_fk" FOREIGN KEY ("ended_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "solo_outing_check_ins_uidx" ON "solo_outing_check_ins" USING btree ("solo_outing_id","client_id");--> statement-breakpoint
CREATE INDEX "solo_outings_operation_idx" ON "solo_outings" USING btree ("operation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "solo_outings_one_active_per_user_uidx" ON "solo_outings" USING btree ("user_id") WHERE ended_at IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "solo_outings_one_active_per_asset_uidx" ON "solo_outings" USING btree ("asset_id") WHERE ended_at IS NULL;--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_solo_outing_id_solo_outings_id_fk" FOREIGN KEY ("solo_outing_id") REFERENCES "public"."solo_outings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "alerts_one_active_doubt_per_outing_uidx" ON "alerts" USING btree ("solo_outing_id","cause") WHERE solo_outing_id IS NOT NULL AND state <> 'closed';