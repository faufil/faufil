CREATE TABLE "meshcore_replies" (
	"id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"recipient_user_id" text NOT NULL,
	"number" bigint NOT NULL,
	"kind" text NOT NULL,
	"bytes" text NOT NULL,
	"alert_id" uuid,
	"message_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"acknowledged_at" timestamp with time zone,
	CONSTRAINT "meshcore_replies_subject" CHECK ((alert_id IS NULL) <> (message_id IS NULL))
);
--> statement-breakpoint
ALTER TABLE "sms_relayed_records" ADD COLUMN "author_user_id" text;--> statement-breakpoint
ALTER TABLE "meshcore_replies" ADD CONSTRAINT "meshcore_replies_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meshcore_replies" ADD CONSTRAINT "meshcore_replies_recipient_user_id_users_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meshcore_replies" ADD CONSTRAINT "meshcore_replies_alert_id_alerts_id_fk" FOREIGN KEY ("alert_id") REFERENCES "public"."alerts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meshcore_replies" ADD CONSTRAINT "meshcore_replies_message_id_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."messages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "meshcore_replies_subject_uidx" ON "meshcore_replies" USING btree ("kind","recipient_user_id",coalesce(alert_id, message_id));--> statement-breakpoint
CREATE UNIQUE INDEX "meshcore_replies_number_uidx" ON "meshcore_replies" USING btree ("operation_id","number");--> statement-breakpoint
CREATE INDEX "meshcore_replies_pending_idx" ON "meshcore_replies" USING btree ("operation_id","expires_at");--> statement-breakpoint
ALTER TABLE "sms_relayed_records" ADD CONSTRAINT "sms_relayed_records_author_user_id_users_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;