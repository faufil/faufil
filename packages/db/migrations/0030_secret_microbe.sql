CREATE TABLE "operation_join_links" (
	"id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"organization_id" uuid,
	"role" "operation_role" NOT NULL,
	"attach_to_organization" boolean DEFAULT true NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "operation_join_links" ADD CONSTRAINT "operation_join_links_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operation_join_links" ADD CONSTRAINT "operation_join_links_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operation_join_links" ADD CONSTRAINT "operation_join_links_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint

-- ADR-0023 — same generic trigger attached to every other Navis-owned table
-- with an `updated_at` column (see 0001_updated-at-trigger-and-member-role-check.sql).
CREATE TRIGGER operation_join_links_set_updated_at
	BEFORE UPDATE ON operation_join_links
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint

-- ADR-0053 — role is capped below ADMIN, always, even for an Admin generator:
-- hand-written CHECK constraint (drizzle-kit doesn't generate these), same
-- precedent as 0001's auth_members role/status checks and 0025's poi_assignments
-- destination check.
ALTER TABLE "operation_join_links"
	ADD CONSTRAINT "operation_join_links_role_never_admin_check"
	CHECK (role <> 'ADMIN');
