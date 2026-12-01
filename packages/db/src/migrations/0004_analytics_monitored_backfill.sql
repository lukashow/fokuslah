UPDATE "daily_stats" SET "monitored_focus_seconds" = "focus_seconds" WHERE "monitored_productive_seconds" > 0 AND "monitored_focus_seconds" < "monitored_productive_seconds";--> statement-breakpoint
UPDATE "hourly_stats" SET "monitored_focus_seconds" = "focus_seconds" WHERE "monitored_productive_seconds" > 0 AND "monitored_focus_seconds" < "monitored_productive_seconds";
