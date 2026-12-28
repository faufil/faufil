CREATE TABLE "phone_measures" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"operation_id" uuid NOT NULL,
	"source" text NOT NULL,
	"captured_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"battery_level" integer,
	"is_charging" boolean,
	"network" text,
	"signal" integer,
	"power_saver" boolean,
	"app_state" text,
	"screen_on" boolean,
	"solo_outing_active" boolean,
	"activity" text,
	"activity_confidence" integer,
	"is_moving" boolean,
	"altitude" double precision,
	"odometer" double precision,
	"event" text,
	"exit_reason" text,
	"uptime_ms" bigint,
	"awake_uptime_ms" bigint,
	"launch_id" text,
	"seq" integer,
	"clock_offset_ms" bigint,
	"os_version" text,
	"app_version" text
);
--> statement-breakpoint
ALTER TABLE "phone_measures" ADD CONSTRAINT "phone_measures_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "phone_measures_user_captured_idx" ON "phone_measures" USING btree ("user_id","captured_at");--> statement-breakpoint
CREATE INDEX "phone_measures_received_idx" ON "phone_measures" USING btree ("received_at");--> statement-breakpoint
CREATE UNIQUE INDEX "phone_measures_position_unique" ON "phone_measures" USING btree ("user_id","captured_at") WHERE "phone_measures"."source" = 'position';--> statement-breakpoint
CREATE UNIQUE INDEX "phone_measures_phone_unique" ON "phone_measures" USING btree ("user_id","launch_id","seq") WHERE "phone_measures"."source" = 'phone';