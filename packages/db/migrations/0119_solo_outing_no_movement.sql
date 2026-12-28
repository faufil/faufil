CREATE TABLE "solo_outing_motion_signals" (
	"solo_outing_id" uuid NOT NULL,
	"client_id" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "operations" ADD COLUMN "solo_no_movement_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "operations" ADD COLUMN "solo_no_movement_minutes" integer DEFAULT 15 NOT NULL;--> statement-breakpoint
ALTER TABLE "solo_outings" ADD COLUMN "no_movement_minutes" integer;--> statement-breakpoint
ALTER TABLE "solo_outings" ADD COLUMN "still_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "solo_outings" ADD COLUMN "last_motion_signal_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "solo_outing_motion_signals" ADD CONSTRAINT "solo_outing_motion_signals_solo_outing_id_solo_outings_id_fk" FOREIGN KEY ("solo_outing_id") REFERENCES "public"."solo_outings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "solo_outing_motion_signals_uidx" ON "solo_outing_motion_signals" USING btree ("solo_outing_id","client_id");