CREATE TYPE "public"."android_notification_suppression_mode" AS ENUM('BLOCKED_APPS', 'ALL_NON_EXEMPT');--> statement-breakpoint
DELETE FROM "android_app_rules";--> statement-breakpoint
ALTER TABLE "android_app_rules" ADD COLUMN "block_during_focus" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "android_app_rules" ADD COLUMN "block_before_daily_goal" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "enforcement_settings" ADD COLUMN "notification_suppression_mode" "android_notification_suppression_mode" DEFAULT 'BLOCKED_APPS' NOT NULL;--> statement-breakpoint
ALTER TABLE "android_app_rules" DROP COLUMN "allow_during_focus";--> statement-breakpoint
ALTER TABLE "android_app_rules" DROP COLUMN "allow_before_daily_goal";