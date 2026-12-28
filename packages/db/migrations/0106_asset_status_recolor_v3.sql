-- #1541 (Coordination refonte, #1539 Q2) — new default status palette:
-- available #15803d, en_route #1d4ed8, active #6d28d9, unavailable #57534e,
-- out_of_service #b91c1c. Unlike 0044/0074 this recolours EVERY row of the five
-- seeded codes whatever its current colour (decision: no Organization in
-- production, so no customised colour to protect). Custom statuses (code IS NULL
-- in asset_status_definitions) are left alone. Idempotent: running it twice
-- leaves the same colours.

UPDATE "asset_status_definitions" SET "color" = '#15803d' WHERE "code" = 'available';
--> statement-breakpoint
UPDATE "asset_status_definitions" SET "color" = '#1d4ed8' WHERE "code" = 'en_route';
--> statement-breakpoint
UPDATE "asset_status_definitions" SET "color" = '#6d28d9' WHERE "code" = 'active';
--> statement-breakpoint
UPDATE "asset_status_definitions" SET "color" = '#57534e' WHERE "code" = 'unavailable';
--> statement-breakpoint
UPDATE "asset_status_definitions" SET "color" = '#b91c1c' WHERE "code" = 'out_of_service';
--> statement-breakpoint
UPDATE "asset_status_templates" SET "color" = '#15803d' WHERE "code" = 'available';
--> statement-breakpoint
UPDATE "asset_status_templates" SET "color" = '#1d4ed8' WHERE "code" = 'en_route';
--> statement-breakpoint
UPDATE "asset_status_templates" SET "color" = '#6d28d9' WHERE "code" = 'active';
--> statement-breakpoint
UPDATE "asset_status_templates" SET "color" = '#57534e' WHERE "code" = 'unavailable';
--> statement-breakpoint
UPDATE "asset_status_templates" SET "color" = '#b91c1c' WHERE "code" = 'out_of_service';
