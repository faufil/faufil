ALTER TABLE "poi_type_templates" ADD COLUMN "dangerous" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "poi_types" ADD COLUMN "dangerous" boolean DEFAULT false NOT NULL;