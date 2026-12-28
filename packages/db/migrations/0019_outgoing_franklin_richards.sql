ALTER TABLE "operations" ADD COLUMN "activated_at" timestamp with time zone;
--> statement-breakpoint
-- #173: backfill existing ACTIVE/CLOSED Operations with a best-effort
-- activatedAt (createdAt — the actual PREPARING->ACTIVE transition instant
-- isn't recorded anywhere pre-migration) so App Terrain's "elapsed since
-- start" doesn't regress to blank for Operations that were already running
-- before this column existed. Still-PREPARING rows are left null on purpose.
UPDATE "operations" SET "activated_at" = "created_at" WHERE "status" IN ('ACTIVE', 'CLOSED');