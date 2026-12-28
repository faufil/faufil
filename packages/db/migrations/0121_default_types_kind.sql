-- #2283/ADR-0066 — the default Type Templates seeded on every Organization never
-- carried their danger: « Interdite » and « Dangereuse » came out `information` and
-- « Zone dangereuse » not dangerous (the columns took their own defaults). This
-- fixes the three Organization Templates, and only those still exactly as seeded
-- (same name, colours, and stroke or icon): one an administrator renamed or
-- recoloured is theirs and stays as it is. Operation copies (zone_types,
-- poi_types) and the Zones and POI already placed are left alone, as the
-- two-tier snapshot model requires. Idempotent: a second run matches the same
-- rows and sets the same values.

UPDATE "zone_type_templates" SET "default_kind" = 'interdite', "updated_at" = now()
WHERE "name" = 'Interdite'
	AND "stroke_color" = '#ef4444'
	AND "stroke_style" = 'dashed'
	AND "stroke_width" = 3
	AND "fill_color" = '#ef444433'
	AND "default_kind" <> 'interdite';
--> statement-breakpoint
UPDATE "zone_type_templates" SET "default_kind" = 'interdite', "updated_at" = now()
WHERE "name" = 'Dangereuse'
	AND "stroke_color" = '#f97316'
	AND "stroke_style" = 'solid'
	AND "stroke_width" = 2
	AND "fill_color" = '#f9731633'
	AND "default_kind" <> 'interdite';
--> statement-breakpoint
UPDATE "poi_type_templates" SET "dangerous" = true, "updated_at" = now()
WHERE "name" = 'Zone dangereuse'
	AND "icon" = 'AlertTriangle'
	AND "color" = '#ef4444'
	AND "dangerous" = false;
