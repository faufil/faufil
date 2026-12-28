CREATE TABLE "sms_relayed_records" (
	"id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"record_hash" text NOT NULL,
	"asset_id" uuid NOT NULL,
	"via_user_id" text,
	"captured_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"position_outcome" text,
	"alert_id" uuid,
	"message_id" uuid
);
--> statement-breakpoint
ALTER TABLE "sms_relayed_records" ADD CONSTRAINT "sms_relayed_records_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sms_relayed_records" ADD CONSTRAINT "sms_relayed_records_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sms_relayed_records" ADD CONSTRAINT "sms_relayed_records_via_user_id_users_id_fk" FOREIGN KEY ("via_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sms_relayed_records" ADD CONSTRAINT "sms_relayed_records_alert_id_alerts_id_fk" FOREIGN KEY ("alert_id") REFERENCES "public"."alerts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sms_relayed_records" ADD CONSTRAINT "sms_relayed_records_message_id_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."messages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sms_relayed_records_operation_hash_uidx" ON "sms_relayed_records" USING btree ("operation_id","record_hash");