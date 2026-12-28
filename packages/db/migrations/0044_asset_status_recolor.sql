-- #495 — new default Asset Status palette (rotation of 3): `available` grey→green,
-- `active` green→orange, `unavailable` amber→grey. `en_route` (blue) and
-- `out_of_service` (red) are unchanged. The seed source (`DEFAULT_ASSET_STATUSES`,
-- packages/shared/src/routers/operation.ts) already carries the new hexes, so NEW
-- Operations/Organizations get them for free; this migration only recolours the
-- rows created *before* it.
--
-- Same "only rewrite rows still at the old seed" discipline as 0036: each UPDATE is
-- guarded by `code = <c> AND color = <old seed hex>`, so any colour a future editor
-- customised is preserved. The `code` guard also makes the three statements
-- order-independent even though `available`'s new colour equals `active`'s old one
-- (#22c55e): each statement touches exactly one `code`.

-- Per-Operation definitions (every Operation, ADR-0019).
UPDATE "asset_status_definitions" SET "color" = '#22c55e'
WHERE "code" = 'available' AND "color" = '#9ca3af';
--> statement-breakpoint
UPDATE "asset_status_definitions" SET "color" = '#f97316'
WHERE "code" = 'active' AND "color" = '#22c55e';
--> statement-breakpoint
UPDATE "asset_status_definitions" SET "color" = '#9ca3af'
WHERE "code" = 'unavailable' AND "color" = '#f59e0b';
--> statement-breakpoint
-- Organization-level templates (#470/ADR-0071, table added in 0040). Same recolour
-- so a customised Organization created before #495 also picks up the new defaults on
-- its still-at-seed rows. `to_regclass` guards the case where this runs on a DB where
-- 0040 hasn't (the two migration orders #495 §3 asks to handle both resolve here).
DO $$
BEGIN
	IF to_regclass('public.asset_status_templates') IS NOT NULL THEN
		UPDATE "asset_status_templates" SET "color" = '#22c55e'
		WHERE "code" = 'available' AND "color" = '#9ca3af';
		UPDATE "asset_status_templates" SET "color" = '#f97316'
		WHERE "code" = 'active' AND "color" = '#22c55e';
		UPDATE "asset_status_templates" SET "color" = '#9ca3af'
		WHERE "code" = 'unavailable' AND "color" = '#f59e0b';
	END IF;
END $$;
