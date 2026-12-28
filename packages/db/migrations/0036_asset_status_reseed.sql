-- #443/ADR-0067 — reseed the Asset Status mission-lifecycle axis for Operations
-- created before this migration. Statuses are per-Operation (ADR-0019) and
-- code-bearing rows are unmodified seeds (there is no status-label editor yet),
-- so this only rewrites rows still carrying the retired codes; custom rows
-- (code NULL) are untouched. Labels are refreshed only when still the old French
-- seeded default, preserving any creation-time override.
UPDATE "asset_status_definitions"
SET "code" = 'en_route',
	"label" = CASE WHEN "label" = 'En mouvement' THEN 'En route' ELSE "label" END
WHERE "code" = 'moving';
--> statement-breakpoint
DO $$
DECLARE
	w RECORD;
	avail_id uuid;
BEGIN
	-- `waiting` merges into `available`: repoint any Asset pointing at a waiting
	-- definition to its Operation's `available` definition, then drop the waiting
	-- row. If the Operation has no `available` definition to merge into, promote
	-- the waiting row in place instead so no Asset is ever orphaned.
	FOR w IN SELECT "id", "operation_id" FROM "asset_status_definitions" WHERE "code" = 'waiting' LOOP
		SELECT "id" INTO avail_id
		FROM "asset_status_definitions"
		WHERE "operation_id" = w."operation_id" AND "code" = 'available'
		LIMIT 1;
		IF avail_id IS NOT NULL THEN
			UPDATE "assets" SET "status_id" = avail_id WHERE "status_id" = w."id";
			DELETE FROM "asset_status_definitions" WHERE "id" = w."id";
		ELSE
			UPDATE "asset_status_definitions"
			SET "code" = 'available',
				"label" = CASE WHEN "label" = 'En attente' THEN 'Disponible' ELSE "label" END
			WHERE "id" = w."id";
		END IF;
	END LOOP;
END $$;
