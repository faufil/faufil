-- #539 — the legacy `device` column held the raw userAgent (web) / null (field). It is
-- superseded by the clearer `user_agent` (added in 0049), now distinct from the new
-- `device_model`. Preserve existing rows' history (user story #13) by copying the value
-- across before dropping the old column — only where user_agent wasn't already set.
UPDATE "feedback" SET "user_agent" = "device" WHERE "user_agent" IS NULL AND "device" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "feedback" DROP COLUMN "device";