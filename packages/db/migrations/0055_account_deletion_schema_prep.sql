ALTER TABLE "positions" DROP CONSTRAINT "positions_source_exactly_one";--> statement-breakpoint
ALTER TABLE "asset_change_requests" DROP CONSTRAINT "asset_change_requests_requested_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "assignments" DROP CONSTRAINT "assignments_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "broadcasts" DROP CONSTRAINT "broadcasts_sender_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "log_entries" DROP CONSTRAINT "log_entries_author_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "messages" DROP CONSTRAINT "messages_author_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "positions" DROP CONSTRAINT "positions_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "zone_status_changes" DROP CONSTRAINT "zone_status_changes_changed_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "asset_change_requests" ALTER COLUMN "requested_by_user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "assignments" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "broadcasts" ALTER COLUMN "sender_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "log_entries" ALTER COLUMN "author_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ALTER COLUMN "author_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "log_entries" ADD COLUMN "author_label" text;--> statement-breakpoint
--
-- HAND-WRITTEN DATA MIGRATION (#652/ADR-0080) — NOT produced by `drizzle-kit generate`.
-- If this migration is ever regenerated (e.g. to resolve a parallel-PR index conflict),
-- this statement WILL be dropped and must be restored by hand.
--
-- Snapshot the author's name onto every pre-existing `manual` Journal entry. Without
-- it, narratives written before this migration lose their author the moment that User
-- is deleted — `authorId` goes NULL by the FK above and nothing else carries the name.
-- ADR-0043/ADR-0076 decision 5 keeps a deliberate human narrative nominative forever.
-- `system` entries are deliberately left NULL: their `authorId` going NULL *is* their
-- anonymization.
UPDATE "log_entries"
SET "author_label" = "users"."name"
FROM "users"
WHERE "log_entries"."author_id" = "users"."id"
  AND "log_entries"."kind" = 'manual';--> statement-breakpoint
ALTER TABLE "asset_change_requests" ADD CONSTRAINT "asset_change_requests_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "broadcasts" ADD CONSTRAINT "broadcasts_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "log_entries" ADD CONSTRAINT "log_entries_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "positions" ADD CONSTRAINT "positions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zone_status_changes" ADD CONSTRAINT "zone_status_changes_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "positions" ADD CONSTRAINT "positions_source_at_most_one" CHECK (NOT (user_id IS NOT NULL AND tracker_id IS NOT NULL));