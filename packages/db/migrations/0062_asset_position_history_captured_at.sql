-- #815 — `asset_position_history` gains the GPS timestamp its trail is actually drawn
-- against. `computed_at` (server processing time) was the only time column, which works
-- silently until reports arrive late in a burst: ~300 buffered positions land with a
-- `computed_at` compressed into the minutes of the flush rather than spread over the
-- hour travelled, and the sampler steps right over the middle of the trip.
--
-- HAND-WRITTEN, in three steps. `drizzle-kit generate` produced a bare
-- `ADD COLUMN … NOT NULL` with no default, which cannot run against a table that already
-- has rows — it would abort the deploy. A regeneration will silently restore that form;
-- restore this file from git if it does.
ALTER TABLE "asset_position_history" ADD COLUMN "captured_at" timestamp with time zone;
--> statement-breakpoint
-- Backfill from `computed_at`. It is the only time these rows carry, and for everything
-- written under normal operation (prompt reports) the two are within seconds of each
-- other — which is precisely why the bug stayed invisible until a catch-up burst. It is
-- an approximation for old rows and an exact value for every row from here on; the
-- alternative, a nullable column, would push that same approximation into every reader
-- forever.
UPDATE "asset_position_history" SET "captured_at" = "computed_at" WHERE "captured_at" IS NULL;
--> statement-breakpoint
ALTER TABLE "asset_position_history" ALTER COLUMN "captured_at" SET NOT NULL;
