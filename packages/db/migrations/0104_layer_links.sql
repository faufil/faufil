CREATE TABLE "layer_links" (
	"layer_id" uuid PRIMARY KEY NOT NULL,
	"operation_id" uuid NOT NULL,
	"source_kind" text NOT NULL,
	"source_format" text NOT NULL,
	"source_url" text,
	"source_options" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"original_name" text DEFAULT '' NOT NULL,
	"file_ref" text,
	"size_bytes" bigint DEFAULT 0 NOT NULL,
	"feature_count" integer DEFAULT 0 NOT NULL,
	"perimeter_only" boolean DEFAULT false NOT NULL,
	"status" text NOT NULL,
	"error_message" text,
	"refreshed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "layer_links" ADD CONSTRAINT "layer_links_layer_id_layers_id_fk" FOREIGN KEY ("layer_id") REFERENCES "public"."layers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "layer_links" ADD CONSTRAINT "layer_links_operation_id_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "layer_links_operation_id_idx" ON "layer_links" USING btree ("operation_id");