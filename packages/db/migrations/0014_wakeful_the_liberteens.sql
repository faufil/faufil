CREATE TYPE "public"."asset_change_request_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TABLE "asset_change_requests" (
	"id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"requested_by_user_id" text NOT NULL,
	"current_asset_id" uuid NOT NULL,
	"requested_asset_id" uuid NOT NULL,
	"status" "asset_change_request_status" DEFAULT 'pending' NOT NULL,
	"resolved_by_user_id" text,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "operations" ADD COLUMN "self_service_asset_change_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "asset_change_requests" ADD CONSTRAINT "asset_change_requests_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_change_requests" ADD CONSTRAINT "asset_change_requests_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_change_requests" ADD CONSTRAINT "asset_change_requests_current_asset_id_assets_id_fk" FOREIGN KEY ("current_asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_change_requests" ADD CONSTRAINT "asset_change_requests_requested_asset_id_assets_id_fk" FOREIGN KEY ("requested_asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_change_requests" ADD CONSTRAINT "asset_change_requests_resolved_by_user_id_users_id_fk" FOREIGN KEY ("resolved_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
-- Hand-added (ADR-0023) — set_updated_at() is defined in migration 0001.
CREATE TRIGGER asset_change_requests_set_updated_at
	BEFORE UPDATE ON asset_change_requests
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();