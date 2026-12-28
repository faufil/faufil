CREATE TYPE "public"."waitlist_intent" AS ENUM('demo', 'waitlist');--> statement-breakpoint
ALTER TABLE "waitlist_signups" ADD COLUMN "intent" "waitlist_intent";