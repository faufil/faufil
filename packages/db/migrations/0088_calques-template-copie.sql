-- #1296/ADR-0122 — Calques de référence join the Template→copy pattern.
-- Hand-written (not drizzle-kit generate, which needs a TTY to resolve a
-- rename non-interactively): map_layers becomes the Organization-scoped
-- Template, sort_order becomes position to join ADR-0079's convention, and a
-- brand-new Operation-scoped map_layers is created and backfilled.

-- 1. Rename the existing table + column into the Template tier.
ALTER TABLE "map_layers" RENAME TO "map_layer_templates";--> statement-breakpoint
ALTER TABLE "map_layer_templates" RENAME COLUMN "sort_order" TO "position";--> statement-breakpoint
ALTER INDEX "map_layers_organization_id_idx" RENAME TO "map_layer_templates_organization_id_idx";--> statement-breakpoint
ALTER TABLE "map_layer_templates" DROP CONSTRAINT "map_layers_organization_id_organizations_id_fk";--> statement-breakpoint
ALTER TABLE "map_layer_templates" ADD CONSTRAINT "map_layer_templates_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint

-- 2. Create the new Operation-scoped copy tier.
CREATE TABLE "map_layers" (
	"id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"name" text NOT NULL,
	"source_label" text NOT NULL,
	"url_template" text NOT NULL,
	"attribution" text NOT NULL,
	"default_opacity" integer DEFAULT 100 NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "map_layers" ADD CONSTRAINT "map_layers_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "map_layers_operation_id_idx" ON "map_layers" USING btree ("operation_id");--> statement-breakpoint

-- 3. Backfill: every existing Operation with an owning Organization (ADR-0002)
-- receives a copy of that Organization's current map_layer_templates catalog
-- as it stands today, dense position reported in the template's own order —
-- including CLOSED/archived Operations (ADR-0122 §6: their map must keep
-- showing what it showed). An Operation with no owning Organization receives
-- nothing, already its observable behavior.
INSERT INTO "map_layers"
	("id", "operation_id", "name", "source_label", "url_template", "attribution", "default_opacity", "position", "created_at")
SELECT
	gen_random_uuid(),
	o."id",
	t."name",
	t."source_label",
	t."url_template",
	t."attribution",
	t."default_opacity",
	(ROW_NUMBER() OVER (PARTITION BY o."id" ORDER BY t."position", t."created_at", t."id") - 1)::integer,
	now()
FROM "operations" o
JOIN "map_layer_templates" t ON t."organization_id" = o."owning_organization_id"
WHERE o."owning_organization_id" IS NOT NULL;
