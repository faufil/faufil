ALTER TABLE "operations" ADD COLUMN "team_sms_number" text;--> statement-breakpoint
ALTER TABLE "operations" ADD COLUMN "team_sms_name" text;--> statement-breakpoint
ALTER TABLE "operations" ADD COLUMN "team_sms_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "alerts" ADD COLUMN "sos_attempt_key" text;--> statement-breakpoint
CREATE UNIQUE INDEX "alerts_operation_sos_attempt_uidx" ON "alerts" USING btree ("operation_id","sos_attempt_key");