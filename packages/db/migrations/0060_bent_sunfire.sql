CREATE TABLE "device_debug_log" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"user_label" text NOT NULL,
	"platform" "device_platform" NOT NULL,
	"os_version" text,
	"app_version" text NOT NULL,
	"from_seq" integer NOT NULL,
	"to_seq" integer NOT NULL,
	"log" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "device_debug_log_user_created_idx" ON "device_debug_log" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "device_debug_log_created_idx" ON "device_debug_log" USING btree ("created_at");