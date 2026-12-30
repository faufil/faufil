ALTER TABLE "messages" ADD COLUMN "author_was_descending" boolean;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "author_asset_id" uuid;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_author_asset_id_assets_id_fk" FOREIGN KEY ("author_asset_id") REFERENCES "public"."assets"("id") ON DELETE set null ON UPDATE no action;