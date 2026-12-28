ALTER TABLE "organizations" DROP CONSTRAINT "organizations_better_auth_organization_id_auth_organizations_id_fk";
--> statement-breakpoint
ALTER TABLE "organizations" ALTER COLUMN "better_auth_organization_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_better_auth_organization_id_auth_organizations_id_fk" FOREIGN KEY ("better_auth_organization_id") REFERENCES "public"."auth_organizations"("id") ON DELETE set null ON UPDATE no action;