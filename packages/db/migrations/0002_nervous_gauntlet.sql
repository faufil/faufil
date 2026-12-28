CREATE TYPE "public"."operation_role" AS ENUM('ADMIN', 'EDITOR', 'MEMBER', 'OBSERVER');--> statement-breakpoint
CREATE TABLE "operation_members" (
	"id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"organization_id" uuid,
	"role" "operation_role" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "operation_members" ADD CONSTRAINT "operation_members_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operation_members" ADD CONSTRAINT "operation_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operation_members" ADD CONSTRAINT "operation_members_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "operation_members_operation_user_uidx" ON "operation_members" USING btree ("operation_id","user_id");--> statement-breakpoint

-- ADR-0023 — same generic trigger attached to every other Navis-owned table
-- with an `updated_at` column (see 0001_updated-at-trigger-and-member-role-check.sql).
CREATE TRIGGER operation_members_set_updated_at
	BEFORE UPDATE ON operation_members
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();