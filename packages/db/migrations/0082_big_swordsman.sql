CREATE TABLE "organization_provisioning_invites" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"tier" "organization_tier" NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"organization_id" uuid,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "organization_provisioning_invites" ADD CONSTRAINT "organization_provisioning_invites_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_provisioning_invites" ADD CONSTRAINT "organization_provisioning_invites_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint

-- ADR-0023 — same generic trigger attached to every other Navis-owned table
-- with an `updated_at` column (see 0001_updated-at-trigger-and-member-role-check.sql).
CREATE TRIGGER organization_provisioning_invites_set_updated_at
	BEFORE UPDATE ON organization_provisioning_invites
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();