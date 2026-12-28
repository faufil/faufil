CREATE TABLE "operation_public_links" (
	"id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"label" text NOT NULL,
	"secret_hash" text NOT NULL,
	"secret" text,
	"service_user_id" text NOT NULL,
	"revoked_at" timestamp with time zone,
	"view_count" integer DEFAULT 0 NOT NULL,
	"last_viewed_at" timestamp with time zone,
	"created_by" text,
	"operation_type" "operation_type" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "operation_public_links_secret_hash_unique" UNIQUE("secret_hash"),
	CONSTRAINT "operation_public_links_service_user_id_unique" UNIQUE("service_user_id"),
	CONSTRAINT "operation_public_links_secret_training_only" CHECK (secret IS NULL OR operation_type = 'TRAINING')
);
--> statement-breakpoint
ALTER TABLE "operation_public_links" ADD CONSTRAINT "operation_public_links_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operation_public_links" ADD CONSTRAINT "operation_public_links_service_user_id_users_id_fk" FOREIGN KEY ("service_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operation_public_links" ADD CONSTRAINT "operation_public_links_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "operation_public_links_operation_id_idx" ON "operation_public_links" USING btree ("operation_id");
--> statement-breakpoint

-- ADR-0023 — same generic trigger attached to every other Navis-owned table
-- with an `updated_at` column (see 0001_updated-at-trigger-and-member-role-check.sql),
-- drizzle-kit has no trigger DSL so this is hand-added, same precedent as
-- 0030_secret_microbe.sql's operation_join_links trigger.
CREATE TRIGGER operation_public_links_set_updated_at
	BEFORE UPDATE ON operation_public_links
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();