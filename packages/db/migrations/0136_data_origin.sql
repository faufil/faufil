ALTER TABLE "asset_positions" ADD COLUMN "relayed_record_id" uuid;--> statement-breakpoint
ALTER TABLE "log_entries" ADD COLUMN "relayed_record_id" uuid;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "relayed_record_id" uuid;--> statement-breakpoint
ALTER TABLE "alerts" ADD COLUMN "relayed_record_id" uuid;--> statement-breakpoint
ALTER TABLE "sms_relayed_records" ADD COLUMN "status_outcome" text;--> statement-breakpoint
ALTER TABLE "sms_relayed_records" ADD COLUMN "channel" text DEFAULT 'sms' NOT NULL;--> statement-breakpoint
ALTER TABLE "sms_relayed_records" ADD COLUMN "connector_type" text;--> statement-breakpoint
ALTER TABLE "sms_relayed_records" ADD COLUMN "hops" smallint;--> statement-breakpoint
-- What was already deposited by SMS keeps that Origine; everything else stays « internet » (null).
UPDATE "messages" SET "relayed_record_id" = r."id"
FROM "sms_relayed_records" r WHERE r."message_id" = "messages"."id";--> statement-breakpoint
UPDATE "log_entries" SET "relayed_record_id" = r."id"
FROM "sms_relayed_records" r
WHERE "log_entries"."target_type" = 'message' AND "log_entries"."target_id" = r."message_id";--> statement-breakpoint
-- The record that opened the Alerte: its claim is written just before, in the same deposit.
UPDATE "alerts" SET "relayed_record_id" = (
	SELECT r."id" FROM "sms_relayed_records" r
	WHERE r."alert_id" = "alerts"."id"
		AND r."received_at" BETWEEN "alerts"."opened_at" - interval '1 minute' AND "alerts"."opened_at"
	ORDER BY r."received_at" LIMIT 1
);--> statement-breakpoint
UPDATE "asset_positions" SET "relayed_record_id" = r."id"
FROM "sms_relayed_records" r
WHERE r."asset_id" = "asset_positions"."asset_id" AND r."position_outcome" = 'current'
	AND r."captured_at" = "asset_positions"."last_captured_at"
	AND "asset_positions"."accuracy" IS NULL;
