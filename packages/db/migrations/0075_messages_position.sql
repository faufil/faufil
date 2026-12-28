ALTER TABLE "messages" ADD COLUMN "lat" double precision;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "lon" double precision;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "captured_at" timestamp with time zone;