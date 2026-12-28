CREATE TYPE "public"."zone_stroke_style" AS ENUM('solid', 'dashed');--> statement-breakpoint
CREATE TABLE "zone_type_templates" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"stroke_color" text NOT NULL,
	"stroke_style" "zone_stroke_style" DEFAULT 'solid' NOT NULL,
	"stroke_width" integer DEFAULT 2 NOT NULL,
	"fill_color" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "zone_types" (
	"id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"name" text NOT NULL,
	"stroke_color" text NOT NULL,
	"stroke_style" "zone_stroke_style" DEFAULT 'solid' NOT NULL,
	"stroke_width" integer DEFAULT 2 NOT NULL,
	"fill_color" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "zone_type_templates" ADD CONSTRAINT "zone_type_templates_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zone_types" ADD CONSTRAINT "zone_types_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
-- Hand-added (ADR-0023) — set_updated_at() is defined in migration 0001.
CREATE TRIGGER zone_type_templates_set_updated_at
	BEFORE UPDATE ON zone_type_templates
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER zone_types_set_updated_at
	BEFORE UPDATE ON zone_types
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();