-- ADR-0091 §10 — hand-written backfill before the drop: `fieldRepliesEnabled`
-- (added in 0067) inherits each Operation's existing choice rather than
-- silently resetting everyone to its own default.
UPDATE "operations" SET "field_replies_enabled" = "upstream_messaging_enabled";--> statement-breakpoint
ALTER TABLE "operations" DROP COLUMN "upstream_messaging_enabled";
