CREATE TABLE "instance_stats_snapshots" (
	"id" uuid PRIMARY KEY NOT NULL,
	"captured_at" timestamp with time zone DEFAULT now() NOT NULL,
	"users_total" integer NOT NULL,
	"users_active" integer NOT NULL,
	"organizations_total" integer NOT NULL,
	"organizations_free" integer NOT NULL,
	"organizations_paid" integer NOT NULL,
	"operations_preparing" integer NOT NULL,
	"operations_active" integer NOT NULL,
	"operations_closed" integer NOT NULL,
	"assets_total" integer NOT NULL,
	"assets_fresh" integer NOT NULL,
	"sessions_open" integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX "instance_stats_snapshots_captured_at_idx" ON "instance_stats_snapshots" USING btree ("captured_at");