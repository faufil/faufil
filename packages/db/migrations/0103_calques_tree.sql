CREATE TYPE "public"."map_layer_kind" AS ENUM('tiles', 'image');--> statement-breakpoint
CREATE TABLE "layer_features" (
	"id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"layer_id" uuid NOT NULL,
	"geometry" jsonb NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"properties" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"color" text,
	"stroke_width" integer,
	"fill_opacity" integer,
	"position" integer DEFAULT 0 NOT NULL,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "layers" (
	"id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"parent_layer_id" uuid,
	"name" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"color" text,
	"stroke_width" integer,
	"fill_opacity" integer,
	"default_visible" boolean DEFAULT true NOT NULL,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "map_layers" ADD COLUMN "layer_id" uuid;--> statement-breakpoint
ALTER TABLE "map_layers" ADD COLUMN "default_visible" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "map_layers" ADD COLUMN "kind" "map_layer_kind" DEFAULT 'tiles' NOT NULL;--> statement-breakpoint
ALTER TABLE "map_layers" ADD COLUMN "image_file_ref" text;--> statement-breakpoint
ALTER TABLE "map_layers" ADD COLUMN "image_corners" jsonb;--> statement-breakpoint
ALTER TABLE "layer_features" ADD CONSTRAINT "layer_features_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "layer_features" ADD CONSTRAINT "layer_features_layer_id_layers_id_fk" FOREIGN KEY ("layer_id") REFERENCES "public"."layers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "layer_features" ADD CONSTRAINT "layer_features_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "layers" ADD CONSTRAINT "layers_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "layers" ADD CONSTRAINT "layers_parent_layer_id_layers_id_fk" FOREIGN KEY ("parent_layer_id") REFERENCES "public"."layers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "layers" ADD CONSTRAINT "layers_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "layer_features_operation_id_idx" ON "layer_features" USING btree ("operation_id");--> statement-breakpoint
CREATE INDEX "layer_features_layer_id_idx" ON "layer_features" USING btree ("layer_id");--> statement-breakpoint
CREATE INDEX "layers_operation_id_idx" ON "layers" USING btree ("operation_id");--> statement-breakpoint
CREATE INDEX "layers_parent_layer_id_idx" ON "layers" USING btree ("parent_layer_id");--> statement-breakpoint
ALTER TABLE "map_layers" ADD CONSTRAINT "map_layers_layer_id_layers_id_fk" FOREIGN KEY ("layer_id") REFERENCES "public"."layers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "map_layers_layer_id_idx" ON "map_layers" USING btree ("layer_id");--> statement-breakpoint
CREATE TRIGGER layers_set_updated_at
	BEFORE UPDATE ON "layers"
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER layer_features_set_updated_at
	BEFORE UPDATE ON "layer_features"
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();
