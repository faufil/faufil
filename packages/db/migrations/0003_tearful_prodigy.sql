CREATE TYPE "public"."invitation_status" AS ENUM('PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED');--> statement-breakpoint
CREATE TABLE "operation_invitations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" "operation_role" NOT NULL,
	"organization_id" uuid,
	"attach_to_organization" boolean DEFAULT false NOT NULL,
	"status" "invitation_status" DEFAULT 'PENDING' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"invited_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "operation_invitations" ADD CONSTRAINT "operation_invitations_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operation_invitations" ADD CONSTRAINT "operation_invitations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operation_invitations" ADD CONSTRAINT "operation_invitations_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint

-- ADR-0023 — same generic trigger attached to every other Navis-owned table
-- with an `updated_at` column (see 0001_updated-at-trigger-and-member-role-check.sql).
CREATE TRIGGER operation_invitations_set_updated_at
	BEFORE UPDATE ON operation_invitations
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();