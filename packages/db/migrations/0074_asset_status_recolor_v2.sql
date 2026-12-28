-- #992 — #495's rotation was never fully delivered: it landed on
-- `DEFAULT_ASSET_STATUSES` (operation.ts) but `DEFAULT_ASSET_STATUS_TEMPLATES`
-- (organization.ts, added the same day by #497/ADR-0071) kept the pre-#495
-- seed, so every Organization created since #495 still gets the old wrong
-- colours via operation.create's template copy. This ticket also supersedes
-- #495's own choice: `available` orange (not green), `active` green (not
-- orange), `unavailable` grey — settled 2026-08-20.
--
-- Both constants now derive from one shared seed (`ASSET_STATUS_DEFAULT_SEED`,
-- packages/shared/src/asset-status-defaults.ts), so new rows are correct from
-- here on; this migration only recolours rows already in the database, three
-- populations per code depending on which seed/rotation they were last
-- touched by:
--
--   `available`   grey `#9ca3af` (never touched — original/template seed,
--                 still live on any post-#495 Organization) OR green
--                 `#22c55e` (rows 0044 rotated to the #495 palette) → orange
--                 `#f97316`.
--   `active`      orange `#f97316` (rows 0044 rotated to the #495 palette) →
--                 green `#22c55e`. Rows already green (never touched, or
--                 pre-#495 template seed) are already correct — no statement
--                 needed for that population.
--   `unavailable` amber `#f59e0b` (never touched — original/template seed) →
--                 grey `#9ca3af`. Rows 0044 already rotated to grey are
--                 already correct.
--
-- Same "only rewrite rows still at a known old seed" discipline as 0044: each
-- UPDATE is guarded by `code = <c> AND color = <old hex>`, so a colour an
-- Organization Éditeur customised (#473) is never touched. The guards make
-- the statements order-independent even though `available`'s new colour
-- equals `active`'s old (post-0044) colour would have been under a naive
-- unguarded rewrite (#f97316) — each statement only ever matches its own
-- `code`, never another's.

-- Per-Operation definitions (every Operation, ADR-0019).
UPDATE "asset_status_definitions" SET "color" = '#f97316'
WHERE "code" = 'available' AND "color" = '#9ca3af';
--> statement-breakpoint
UPDATE "asset_status_definitions" SET "color" = '#f97316'
WHERE "code" = 'available' AND "color" = '#22c55e';
--> statement-breakpoint
UPDATE "asset_status_definitions" SET "color" = '#22c55e'
WHERE "code" = 'active' AND "color" = '#f97316';
--> statement-breakpoint
UPDATE "asset_status_definitions" SET "color" = '#9ca3af'
WHERE "code" = 'unavailable' AND "color" = '#f59e0b';
--> statement-breakpoint
-- Organization-level templates (#470/ADR-0071, table added in 0040). Same
-- recolour, guarded the same way, so a template still at any earlier seed
-- also lands on the settled palette.
UPDATE "asset_status_templates" SET "color" = '#f97316'
WHERE "code" = 'available' AND "color" = '#9ca3af';
--> statement-breakpoint
UPDATE "asset_status_templates" SET "color" = '#f97316'
WHERE "code" = 'available' AND "color" = '#22c55e';
--> statement-breakpoint
UPDATE "asset_status_templates" SET "color" = '#22c55e'
WHERE "code" = 'active' AND "color" = '#f97316';
--> statement-breakpoint
UPDATE "asset_status_templates" SET "color" = '#9ca3af'
WHERE "code" = 'unavailable' AND "color" = '#f59e0b';
