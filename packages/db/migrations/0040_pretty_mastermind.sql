CREATE TABLE "asset_status_templates" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" uuid NOT NULL,
	"code" text NOT NULL,
	"label" text,
	"color" text NOT NULL,
	"is_reserved" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "asset_status_templates" ADD CONSTRAINT "asset_status_templates_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "asset_status_templates_org_code_uidx" ON "asset_status_templates" USING btree ("organization_id","code");--> statement-breakpoint
-- #470/ADR-0071 backfill: seed the 5 lifecycle statuses for every existing
-- Organization, mirroring DEFAULT_ASSET_STATUSES (labels/colors, out_of_service
-- reserved). `label` is seeded non-null with the current FR wording — an org can
-- reset any of them to NULL ("not customized") later via the org editor (next ticket).
INSERT INTO "asset_status_templates" ("id", "organization_id", "code", "label", "color", "is_reserved")
SELECT gen_random_uuid(), o."id", v.code, v.label, v.color, v.is_reserved
FROM "organizations" o
CROSS JOIN (VALUES
	('available', 'Disponible', '#9ca3af', false),
	('en_route', 'En route', '#3b82f6', false),
	('active', 'Actif', '#22c55e', false),
	('unavailable', 'Indisponible', '#f59e0b', false),
	('out_of_service', 'Hors service', '#ef4444', true)
) AS v(code, label, color, is_reserved);