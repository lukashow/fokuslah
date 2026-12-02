CREATE TYPE "public"."habit_schedule_mode" AS ENUM('TIME_OF_DAY', 'INTERVAL');--> statement-breakpoint
ALTER TABLE "habits" DROP CONSTRAINT "habits_times_per_week_chk";--> statement-breakpoint
DROP INDEX "habit_check_ins_habit_id_local_date_uq";--> statement-breakpoint
ALTER TABLE "habit_check_ins" ADD COLUMN "sequence" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "habit_check_ins" ADD COLUMN "logged_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "habit_check_ins" ADD COLUMN "client_request_id" varchar(100);--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "times_per_month" integer;--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "schedule_mode" "habit_schedule_mode" DEFAULT 'TIME_OF_DAY' NOT NULL;--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "reminder_times" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "interval_minutes" integer;--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "active_from" varchar(5);--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "active_to" varchar(5);--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "daily_target" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "reminders_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "hydration_amount_ml" integer;--> statement-breakpoint
CREATE UNIQUE INDEX "habit_check_ins_habit_id_local_date_sequence_uq" ON "habit_check_ins" USING btree ("habit_id","local_date","sequence");--> statement-breakpoint
CREATE UNIQUE INDEX "habit_check_ins_habit_client_request_uq" ON "habit_check_ins" USING btree ("habit_id","client_request_id") WHERE "habit_check_ins"."client_request_id" is not null;--> statement-breakpoint
ALTER TABLE "habits" ADD CONSTRAINT "habits_frequency_fields_chk" CHECK (("habits"."frequency" = 'DAILY' AND "habits"."times_per_week" IS NULL AND "habits"."times_per_month" IS NULL) OR ("habits"."frequency" = 'WEEKLY' AND "habits"."times_per_week" IS NOT NULL AND "habits"."times_per_week" BETWEEN 1 AND 7 AND "habits"."times_per_month" IS NULL) OR ("habits"."frequency"::text = 'MONTHLY' AND "habits"."times_per_month" IS NOT NULL AND "habits"."times_per_month" BETWEEN 1 AND 31 AND "habits"."times_per_week" IS NULL));--> statement-breakpoint
ALTER TABLE "habits" ADD CONSTRAINT "habits_schedule_chk" CHECK (("habits"."schedule_mode" = 'TIME_OF_DAY' AND "habits"."interval_minutes" IS NULL AND "habits"."active_from" IS NULL AND "habits"."active_to" IS NULL AND cardinality("habits"."reminder_times") <= 3 AND ("habits"."reminders_enabled" = false OR cardinality("habits"."reminder_times") >= 1)) OR ("habits"."schedule_mode" = 'INTERVAL' AND "habits"."frequency" = 'DAILY' AND "habits"."interval_minutes" IS NOT NULL AND "habits"."interval_minutes" BETWEEN 15 AND 180 AND "habits"."active_from" IS NOT NULL AND "habits"."active_to" IS NOT NULL AND "habits"."active_from" < "habits"."active_to" AND cardinality("habits"."reminder_times") = 0));--> statement-breakpoint
ALTER TABLE "habits" ADD CONSTRAINT "habits_non_daily_no_reminders_chk" CHECK ("habits"."frequency" = 'DAILY' OR ("habits"."reminders_enabled" = false AND cardinality("habits"."reminder_times") = 0 AND "habits"."schedule_mode" = 'TIME_OF_DAY'));--> statement-breakpoint
ALTER TABLE "habits" ADD CONSTRAINT "habits_daily_target_chk" CHECK ("habits"."daily_target" BETWEEN 1 AND 30);--> statement-breakpoint
ALTER TABLE "habits" ADD CONSTRAINT "habits_hydration_amount_chk" CHECK ("habits"."hydration_amount_ml" IS NULL OR "habits"."hydration_amount_ml" BETWEEN 50 AND 2000);