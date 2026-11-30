ALTER TABLE "auth_sessions" ADD COLUMN "focus_session_id" uuid;--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_focus_session_owner_fk" FOREIGN KEY ("focus_session_id","user_id") REFERENCES "public"."focus_sessions"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auth_sessions_focus_session_owner_idx" ON "auth_sessions" USING btree ("focus_session_id","user_id");--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_companion_scope_chk" CHECK ("auth_sessions"."focus_session_id" IS NULL OR "auth_sessions"."client_type" = 'CAMERA_COMPANION');--> statement-breakpoint
ALTER TABLE "goal_achievements" ADD CONSTRAINT "goal_achievements_target_minutes_chk" CHECK (
  CASE "goal_achievements"."period"
    WHEN 'DAILY' THEN "goal_achievements"."target_minutes" BETWEEN 15 AND 960
    WHEN 'WEEKLY' THEN "goal_achievements"."target_minutes" BETWEEN 60 AND 6720
    WHEN 'MONTHLY' THEN "goal_achievements"."target_minutes" BETWEEN 60 AND 28800
    ELSE false END);--> statement-breakpoint
ALTER TABLE "productivity_goals" ADD CONSTRAINT "productivity_goals_target_minutes_chk" CHECK (
  CASE "productivity_goals"."period"
    WHEN 'DAILY' THEN "productivity_goals"."target_minutes" BETWEEN 15 AND 960
    WHEN 'WEEKLY' THEN "productivity_goals"."target_minutes" BETWEEN 60 AND 6720
    WHEN 'MONTHLY' THEN "productivity_goals"."target_minutes" BETWEEN 60 AND 28800
    ELSE false END);--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_draft_source_chk" CHECK ("tasks"."status" <> 'DRAFT' OR "tasks"."source" = 'AI');--> statement-breakpoint
ALTER TABLE "task_blocks" ADD CONSTRAINT "task_blocks_start_grid_chk" CHECK (mod(extract(epoch from "task_blocks"."starts_at"), 900) = 0);