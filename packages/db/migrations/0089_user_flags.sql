CREATE TABLE "user_flags" (
	"user_id" text PRIMARY KEY NOT NULL,
	"experimental" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_flags" ADD CONSTRAINT "user_flags_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;