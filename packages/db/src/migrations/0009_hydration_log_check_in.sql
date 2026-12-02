ALTER TABLE "habits" DROP CONSTRAINT "habits_icon_chk";--> statement-breakpoint
ALTER TABLE "hydration_logs" ADD COLUMN "habit_check_in_id" uuid;--> statement-breakpoint
ALTER TABLE "hydration_logs" ADD CONSTRAINT "hydration_logs_habit_check_in_id_habit_check_ins_id_fk" FOREIGN KEY ("habit_check_in_id") REFERENCES "public"."habit_check_ins"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "hydration_logs_habit_check_in_id_uq" ON "hydration_logs" USING btree ("habit_check_in_id");--> statement-breakpoint
ALTER TABLE "habits" ADD CONSTRAINT "habits_icon_chk" CHECK ("habits"."icon" in ('check', 'flame', 'target', 'coffee', 'music', 'eye', 'clock', 'calendar', 'home', 'folder', 'list-check', 'sparkles', 'droplet'));--> statement-breakpoint
INSERT INTO "habits" ("user_id", "name", "icon", "frequency", "schedule_mode", "reminder_times", "interval_minutes", "active_from", "active_to", "daily_target", "reminders_enabled", "hydration_amount_ml")
SELECT "users"."id", 'Drink water', 'droplet', 'DAILY', 'INTERVAL', '{}', 45, '09:00', '22:00', 10, true, 250
FROM "users"
WHERE NOT EXISTS (
  SELECT 1 FROM "habits" WHERE "habits"."user_id" = "users"."id" AND "habits"."hydration_amount_ml" IS NOT NULL AND "habits"."archived_at" IS NULL
);