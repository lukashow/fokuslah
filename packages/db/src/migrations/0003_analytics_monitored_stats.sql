ALTER TABLE "daily_stats" DROP CONSTRAINT "daily_stats_values_chk";--> statement-breakpoint
ALTER TABLE "daily_stats" ADD COLUMN "monitored_focus_seconds" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "hourly_stats" ADD COLUMN "monitored_focus_seconds" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "hourly_stats" ADD COLUMN "monitored_productive_seconds" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE "daily_stats" SET "monitored_focus_seconds" = "focus_seconds" WHERE "monitored_productive_seconds" > 0;--> statement-breakpoint
ALTER TABLE "daily_stats" ADD CONSTRAINT "daily_stats_values_chk" CHECK (
 "daily_stats"."productive_seconds" >= 0 AND "daily_stats"."violation_seconds" >= 0 AND "daily_stats"."focus_seconds" = "daily_stats"."productive_seconds" + "daily_stats"."violation_seconds" AND
 "daily_stats"."sessions_completed" >= 0 AND "daily_stats"."sessions_aborted" >= 0 AND "daily_stats"."violation_count" >= 0 AND
 "daily_stats"."monitored_focus_seconds" BETWEEN 0 AND "daily_stats"."focus_seconds" AND
 "daily_stats"."monitored_productive_seconds" BETWEEN 0 AND "daily_stats"."monitored_focus_seconds");--> statement-breakpoint
ALTER TABLE "hourly_stats" ADD CONSTRAINT "hourly_stats_monitored_chk" CHECK ("hourly_stats"."monitored_focus_seconds" BETWEEN 0 AND "hourly_stats"."focus_seconds" AND "hourly_stats"."monitored_productive_seconds" BETWEEN 0 AND "hourly_stats"."monitored_focus_seconds");