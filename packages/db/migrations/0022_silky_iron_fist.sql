CREATE TYPE "public"."log_entry_kind" AS ENUM('manual', 'system');--> statement-breakpoint
CREATE TYPE "public"."log_entry_level" AS ENUM('info', 'important', 'critical');--> statement-breakpoint
-- Renamed rather than added alongside: pre-#171 `PUBLIC` already meant "whole
-- Operation" (confirmed by reading log-entry.ts/journal-panel.tsx), so existing
-- rows keep their meaning unchanged under the new name. The new `PUBLIC` below
-- is a genuinely new, wider tier (ADR-0043) — existing data is unaffected by it.
ALTER TYPE "public"."log_entry_visibility" RENAME VALUE 'PUBLIC' TO 'OPERATION';--> statement-breakpoint
ALTER TYPE "public"."log_entry_visibility" ADD VALUE 'PUBLIC';--> statement-breakpoint
ALTER TABLE "log_entries" ADD COLUMN "kind" "log_entry_kind";--> statement-breakpoint
ALTER TABLE "log_entries" ADD COLUMN "target_type" text;--> statement-breakpoint
ALTER TABLE "log_entries" ADD COLUMN "target_id" uuid;--> statement-breakpoint
ALTER TABLE "log_entries" ADD COLUMN "target_label" text;--> statement-breakpoint
ALTER TABLE "log_entries" ADD COLUMN "code" text;--> statement-breakpoint
ALTER TABLE "log_entries" ADD COLUMN "level" "log_entry_level";--> statement-breakpoint
-- Every pre-#171 row is a manual, human-authored entry (the only kind that
-- existed before this migration) — same backfill-then-tighten pattern as
-- 0019_outgoing_franklin_richards.sql.
UPDATE "log_entries" SET "kind" = 'manual' WHERE "kind" IS NULL;--> statement-breakpoint
ALTER TABLE "log_entries" ALTER COLUMN "kind" SET NOT NULL;
