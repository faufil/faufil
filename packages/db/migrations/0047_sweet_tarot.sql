CREATE TYPE "public"."feedback_app" AS ENUM('command', 'field');--> statement-breakpoint
CREATE TYPE "public"."feedback_kind" AS ENUM('bug', 'idea', 'other');--> statement-breakpoint
CREATE TYPE "public"."feedback_platform" AS ENUM('web', 'android');--> statement-breakpoint
CREATE TYPE "public"."feedback_status" AS ENUM('new', 'archived');--> statement-breakpoint
CREATE TABLE "feedback" (
	"id" uuid PRIMARY KEY NOT NULL,
	"kind" "feedback_kind" NOT NULL,
	"body" text NOT NULL,
	"status" "feedback_status" DEFAULT 'new' NOT NULL,
	"github_issue_number" integer,
	"app" "feedback_app" NOT NULL,
	"platform" "feedback_platform" NOT NULL,
	"app_version" text NOT NULL,
	"os_version" text,
	"device" text,
	"route" text,
	"locale" text NOT NULL,
	"submitter_user_id" text NOT NULL,
	"submitter_label" text NOT NULL,
	"operation_id" text,
	"operation_label" text,
	"organization_id" text,
	"organization_label" text,
	"diagnostic_log" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
