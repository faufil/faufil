ALTER TABLE "asset_status_definitions" ALTER COLUMN "label" DROP NOT NULL;--> statement-breakpoint
-- #471/ADR-0071 — `label` becomes a nullable override: null = "not customized"
-- (the client resolves `assets.statusDefaults.<code>` per locale), non-null =
-- verbatim and authoritative over the `code` translation. Normalize rows still
-- carrying the seeded French default for their `code` back to NULL so they
-- translate per locale (safe: the resolver already fell through to the `code`
-- translation for these). A genuinely customized label (≠ the seed) is preserved
-- verbatim; a codeless custom row (code NULL) never matches and is untouched. The
-- seed labels below are DEFAULT_ASSET_STATUSES (operation.ts) / the #470 backfill.
UPDATE "asset_status_definitions"
SET "label" = NULL
WHERE ("code" = 'available' AND "label" = 'Disponible')
	OR ("code" = 'en_route' AND "label" = 'En route')
	OR ("code" = 'active' AND "label" = 'Actif')
	OR ("code" = 'unavailable' AND "label" = 'Indisponible')
	OR ("code" = 'out_of_service' AND "label" = 'Hors service');--> statement-breakpoint
-- Same normalization for the Organization-level templates the #470 backfill
-- seeded with those same non-null French labels: a template still at its default
-- seed is "not customized" (null), so operation.create's plain copy yields a null
-- definition that resolves per locale. Only a template an Organization actually
-- renamed (via the #473 editor) keeps a verbatim, non-null label.
UPDATE "asset_status_templates"
SET "label" = NULL
WHERE ("code" = 'available' AND "label" = 'Disponible')
	OR ("code" = 'en_route' AND "label" = 'En route')
	OR ("code" = 'active' AND "label" = 'Actif')
	OR ("code" = 'unavailable' AND "label" = 'Indisponible')
	OR ("code" = 'out_of_service' AND "label" = 'Hors service');
