CREATE TABLE "tour_stops" (
	"id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"poi_id" uuid NOT NULL,
	"rank" integer NOT NULL,
	"pinned" boolean DEFAULT false NOT NULL,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tour_stops_poi_id_unique" UNIQUE("poi_id"),
	CONSTRAINT "tour_stops_asset_id_rank_unique" UNIQUE("asset_id","rank")
);
--> statement-breakpoint
ALTER TABLE "operations" ADD COLUMN "field_tour_reorder_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tour_stops" ADD CONSTRAINT "tour_stops_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tour_stops" ADD CONSTRAINT "tour_stops_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tour_stops" ADD CONSTRAINT "tour_stops_poi_id_points_of_interest_id_fk" FOREIGN KEY ("poi_id") REFERENCES "public"."points_of_interest"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tour_stops" ADD CONSTRAINT "tour_stops_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tour_stops_operation_id_idx" ON "tour_stops" USING btree ("operation_id");--> statement-breakpoint
CREATE TRIGGER tour_stops_set_updated_at
	BEFORE UPDATE ON "tour_stops"
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();