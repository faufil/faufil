ALTER TABLE "log_entries" ADD COLUMN "occurred_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "written_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "log_entries_operation_occurred_idx" ON "log_entries" USING btree ("operation_id",coalesce("occurred_at", "created_at"));