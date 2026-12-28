-- ADR-0067 (#439) — replace the 3-value log_entry_level scale
-- (info/important/critical) with the 5-tier TAK ladder ('1'..'5'), remapping
-- existing rows info→1, important→3, critical→4 (mirrors LEGACY_LOG_LEVEL_REMAP
-- in packages/shared/src/log-levels.ts). Manual entries keep NULL. Done by
-- widening to text, remapping in place, then narrowing to the new enum — a
-- direct `USING level::log_entry_level` would reject the old labels outright.
ALTER TABLE "log_entries" ALTER COLUMN "level" SET DATA TYPE text;--> statement-breakpoint
UPDATE "log_entries" SET "level" = CASE "level"
	WHEN 'info' THEN '1'
	WHEN 'important' THEN '3'
	WHEN 'critical' THEN '4'
	ELSE "level"
END WHERE "level" IS NOT NULL;--> statement-breakpoint
DROP TYPE "public"."log_entry_level";--> statement-breakpoint
CREATE TYPE "public"."log_entry_level" AS ENUM('1', '2', '3', '4', '5');--> statement-breakpoint
ALTER TABLE "log_entries" ALTER COLUMN "level" SET DATA TYPE "public"."log_entry_level" USING "level"::"public"."log_entry_level";
