CREATE TYPE "public"."ai_feature" AS ENUM('SCREEN_CHECK', 'LARGE_TASK_ANALYSIS');--> statement-breakpoint
CREATE TYPE "public"."alert_type" AS ENUM('SOUND', 'OVERLAY');--> statement-breakpoint
CREATE TYPE "public"."auth_client_type" AS ENUM('WEB', 'EXTENSION', 'ANDROID', 'CAMERA_COMPANION');--> statement-breakpoint
CREATE TYPE "public"."data_export_status" AS ENUM('QUEUED', 'READY', 'EXPIRED', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."device_capability" AS ENUM('WEB_BLOCKING', 'APP_BLOCKING', 'NOTIFICATION_SUPPRESSION');--> statement-breakpoint
CREATE TYPE "public"."device_platform" AS ENUM('CHROME', 'FIREFOX', 'ANDROID');--> statement-breakpoint
CREATE TYPE "public"."device_type" AS ENUM('BROWSER_EXTENSION', 'ANDROID');--> statement-breakpoint
CREATE TYPE "public"."distraction_category" AS ENUM('SOCIAL_MEDIA', 'VIDEO_STREAMING', 'GAMING', 'MESSAGING', 'NEWS', 'SHOPPING', 'ENTERTAINMENT', 'ADULT', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."distraction_kind" AS ENUM('VIOLATION', 'INTERCEPT');--> statement-breakpoint
CREATE TYPE "public"."distraction_source" AS ENUM('FACE_ABSENT', 'HEAD_OUT_OF_RANGE', 'GAZE_OUT_OF_RANGE', 'HAND_IDLE', 'PHONE_IN_HAND', 'SCREEN_IRRELEVANT', 'DISTRACTING_SITE', 'MOBILE_DISCONNECTED', 'BLOCKED_SITE', 'BLOCKED_APP');--> statement-breakpoint
CREATE TYPE "public"."distraction_target_type" AS ENUM('DOMAIN', 'APP_NAME');--> statement-breakpoint
CREATE TYPE "public"."enforcement_override_kind" AS ENUM('TEMPORARY_UNLOCK', 'EMERGENCY_UNLOCK');--> statement-breakpoint
CREATE TYPE "public"."fixed_block_category" AS ENUM('CLASS', 'SLEEP', 'WORK', 'MEAL', 'COMMUTE', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."flexible_block_category" AS ENUM('ENTERTAINMENT', 'EXERCISE', 'SOCIAL', 'REST', 'HOBBY', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."flexible_placement_source" AS ENUM('USER', 'AUTO');--> statement-breakpoint
CREATE TYPE "public"."focus_session_event_type" AS ENUM('STARTED', 'PAUSED', 'RESUMED', 'AUTO_PAUSED', 'AUTO_RESUMED', 'PHASE_STARTED', 'PHASE_EXTENDED', 'BREAK_SKIPPED', 'HOST_CHANGED', 'TASKS_CHANGED', 'CURRENT_TASK_CHANGED', 'ENDED');--> statement-breakpoint
CREATE TYPE "public"."goal_period" AS ENUM('DAILY', 'WEEKLY', 'MONTHLY');--> statement-breakpoint
CREATE TYPE "public"."habit_frequency" AS ENUM('DAILY', 'WEEKLY');--> statement-breakpoint
CREATE TYPE "public"."hand_source" AS ENUM('WEBCAM', 'PHONE_CAMERA');--> statement-breakpoint
CREATE TYPE "public"."locale" AS ENUM('en', 'ms', 'zh-CN');--> statement-breakpoint
CREATE TYPE "public"."media_kind" AS ENUM('MUSIC', 'BACKGROUND_IMAGE', 'BACKGROUND_VIDEO');--> statement-breakpoint
CREATE TYPE "public"."media_source" AS ENUM('STATIC', 'YOUTUBE');--> statement-breakpoint
CREATE TYPE "public"."monitoring_component" AS ENUM('FACE', 'GAZE', 'HAND', 'SCREEN', 'MOBILE_PRESENCE');--> statement-breakpoint
CREATE TYPE "public"."notification_channel" AS ENUM('IN_APP', 'WEB_PUSH', 'ANDROID_PUSH', 'EMAIL', 'LOCAL');--> statement-breakpoint
CREATE TYPE "public"."notification_type" AS ENUM('EMAIL_VERIFICATION', 'PASSWORD_RESET', 'PASSWORD_CHANGED', 'ACCOUNT_DELETION_SCHEDULED', 'ACCOUNT_DELETION_CANCELLED', 'GOAL_ACHIEVED', 'SESSION_HOST_LOST', 'SESSION_ABANDONED', 'AI_QUOTA_EXCEEDED', 'DATA_EXPORT_READY', 'DEVICE_PAIRED', 'LOCKDOWN_FAILED', 'TASK_BLOCK_STARTING', 'LARGE_TASK_ANALYZED', 'LARGE_TASK_ANALYSIS_FAILED', 'SCHEDULE_UPDATED', 'DEADLINE_APPROACHING', 'ACHIEVEMENT_UNLOCKED', 'STREAK_AT_RISK', 'STREAK_FREEZE_USED', 'ROOM_HOST_TRANSFERRED');--> statement-breakpoint
CREATE TYPE "public"."pairing_purpose" AS ENUM('CAMERA_COMPANION', 'ANDROID_PAIRING', 'ANDROID_LOCKDOWN');--> statement-breakpoint
CREATE TYPE "public"."pause_reason" AS ENUM('USER', 'PHASE_BOUNDARY', 'HOST_LOST', 'EXTENSION_DISCONNECTED');--> statement-breakpoint
CREATE TYPE "public"."platform" AS ENUM('WEB', 'ANDROID');--> statement-breakpoint
CREATE TYPE "public"."preset_kind" AS ENUM('DISTRACTION_SITES', 'ALLOWLIST_SITES', 'DISTRACTING_APPS', 'ANDROID_ALLOWED_APPS', 'ANDROID_SYSTEM_CRITICAL');--> statement-breakpoint
CREATE TYPE "public"."run_state" AS ENUM('RUNNING', 'PAUSED', 'AUTO_PAUSED');--> statement-breakpoint
CREATE TYPE "public"."screen_reason_code" AS ENUM('MATCHES_ACTIVITY', 'DISTRACTION_TARGET_VISIBLE', 'ENTERTAINMENT_CONTENT', 'SOCIAL_FEED', 'UNRELATED_DOCUMENT', 'BLANK_OR_LOCKED', 'AMBIGUOUS');--> statement-breakpoint
CREATE TYPE "public"."screen_relevance" AS ENUM('RELEVANT', 'IRRELEVANT', 'UNCERTAIN');--> statement-breakpoint
CREATE TYPE "public"."session_category" AS ENUM('STUDY', 'WORK', 'PERSONAL_PROJECT');--> statement-breakpoint
CREATE TYPE "public"."session_end_reason" AS ENUM('USER_STOPPED', 'PLANNED_CYCLES_DONE', 'ABANDONED', 'ACCOUNT_DELETED');--> statement-breakpoint
CREATE TYPE "public"."session_phase" AS ENUM('FOCUS', 'SHORT_BREAK', 'LONG_BREAK');--> statement-breakpoint
CREATE TYPE "public"."session_status" AS ENUM('ACTIVE', 'COMPLETED', 'ABORTED');--> statement-breakpoint
CREATE TYPE "public"."stored_object_purpose" AS ENUM('LARGE_TASK_DOCUMENT', 'EXTRACTED_TEXT', 'DATA_EXPORT');--> statement-breakpoint
CREATE TYPE "public"."task_block_source" AS ENUM('USER', 'AUTO');--> statement-breakpoint
CREATE TYPE "public"."task_block_status" AS ENUM('PLANNED', 'DONE', 'MISSED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."task_priority" AS ENUM('LOW', 'MEDIUM', 'HIGH');--> statement-breakpoint
CREATE TYPE "public"."task_source" AS ENUM('USER', 'AI');--> statement-breakpoint
CREATE TYPE "public"."task_status" AS ENUM('DRAFT', 'TODO', 'IN_PROGRESS', 'DONE');--> statement-breakpoint
CREATE TYPE "public"."theme" AS ENUM('LIGHT', 'DARK', 'SYSTEM');--> statement-breakpoint
CREATE TYPE "public"."timer_preset" AS ENUM('CLASSIC', 'EXTENDED');--> statement-breakpoint
CREATE TYPE "public"."user_action_token_purpose" AS ENUM('EMAIL_VERIFICATION', 'PASSWORD_RESET');--> statement-breakpoint
CREATE TYPE "public"."user_category" AS ENUM('STUDENT', 'PROFESSIONAL', 'WORKER');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('USER', 'ADMIN');--> statement-breakpoint
CREATE TYPE "public"."user_status" AS ENUM('PENDING_VERIFICATION', 'ACTIVE', 'PENDING_DELETION');--> statement-breakpoint
CREATE TYPE "public"."violation_end_reason" AS ENUM('RECOVERED', 'ACKNOWLEDGED', 'SESSION_PAUSED', 'PHASE_ENDED', 'SESSION_ENDED');--> statement-breakpoint
CREATE TYPE "public"."web_strategy" AS ENUM('BLOCKLIST', 'ALLOWLIST');--> statement-breakpoint
CREATE TYPE "public"."weekday" AS ENUM('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY');--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"actor_role" text NOT NULL,
	"action" text NOT NULL,
	"entity" text NOT NULL,
	"entity_id" uuid,
	"details" jsonb,
	"ip_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_session_rotations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auth_session_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"client_type" "auth_client_type" NOT NULL,
	"device_label" text,
	"family_id" uuid NOT NULL,
	"refresh_token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"last_used_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_reason" text,
	"ip_hash" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_action_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"purpose" "user_action_token_purpose" NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "goal_achievements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"period" "goal_period" NOT NULL,
	"period_start" date NOT NULL,
	"target_minutes" integer NOT NULL,
	"achieved_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "productivity_goals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"period" "goal_period" NOT NULL,
	"target_minutes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_preferences" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"locale" "locale" DEFAULT 'en' NOT NULL,
	"timezone" text NOT NULL,
	"week_starts_on" "weekday" DEFAULT 'MONDAY' NOT NULL,
	"theme" "theme" DEFAULT 'SYSTEM' NOT NULL,
	"notification_settings" jsonb NOT NULL,
	"focus_defaults" jsonb NOT NULL,
	"monitoring_defaults" jsonb NOT NULL,
	"hydration" jsonb NOT NULL,
	"ambience" jsonb NOT NULL,
	"monitoring_consent_at" timestamp with time zone,
	"screen_consent_at" timestamp with time zone,
	"monitoring_consent_version" text,
	"screen_consent_version" text,
	"browser_enrichment_consent_at" timestamp with time zone,
	"browser_enrichment_consent_version" text,
	"browser_nudges_enabled" boolean DEFAULT false NOT NULL,
	"leaderboard_opt_in" boolean DEFAULT false NOT NULL,
	"public_display_name" text,
	"share_focus_status_in_rooms" boolean DEFAULT false NOT NULL,
	"planning" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"display_name" text NOT NULL,
	"role" "user_role" DEFAULT 'USER' NOT NULL,
	"status" "user_status" DEFAULT 'PENDING_VERIFICATION' NOT NULL,
	"email_verified_at" timestamp with time zone,
	"user_category" "user_category",
	"onboarding_completed_at" timestamp with time zone,
	"terms_version" text NOT NULL,
	"terms_accepted_at" timestamp with time zone NOT NULL,
	"deletion_requested_at" timestamp with time zone,
	"last_active_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "distraction_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" "distraction_kind" NOT NULL,
	"source" "distraction_source" NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"end_reason" "violation_end_reason",
	"category" "distraction_category",
	"target" text,
	"platform" "platform",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "distraction_events_time_chk" CHECK ("distraction_events"."ended_at" >= "distraction_events"."started_at"),
	CONSTRAINT "distraction_events_intercept_chk" CHECK ("distraction_events"."kind" <> 'INTERCEPT' OR ("distraction_events"."ended_at" IS NOT NULL AND "distraction_events"."ended_at" = "distraction_events"."started_at"))
);
--> statement-breakpoint
CREATE TABLE "focus_session_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"type" "focus_session_event_type" NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "focus_session_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"task_id" uuid,
	"task_title_snapshot" varchar(200) NOT NULL,
	"added_at" timestamp with time zone NOT NULL,
	"removed_at" timestamp with time zone,
	"focus_seconds" integer DEFAULT 0 NOT NULL,
	"productive_seconds" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "focus_session_tasks_time_chk" CHECK ("focus_session_tasks"."removed_at" >= "focus_session_tasks"."added_at"),
	CONSTRAINT "focus_session_tasks_seconds_chk" CHECK ("focus_session_tasks"."productive_seconds" BETWEEN 0 AND "focus_session_tasks"."focus_seconds")
);
--> statement-breakpoint
CREATE TABLE "focus_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"category" "session_category" NOT NULL,
	"intended_activity" varchar(500),
	"timer_config" jsonb NOT NULL,
	"monitoring_config" jsonb NOT NULL,
	"is_monitored" boolean NOT NULL,
	"calibration_profile_id" uuid,
	"current_task_id" uuid,
	"task_block_id" uuid,
	"status" "session_status" NOT NULL,
	"current_phase" "session_phase" NOT NULL,
	"current_cycle" integer NOT NULL,
	"run_state" "run_state" NOT NULL,
	"pause_reason" "pause_reason",
	"phase_started_at" timestamp with time zone NOT NULL,
	"phase_planned_seconds" integer NOT NULL,
	"phase_elapsed_seconds" integer NOT NULL,
	"run_state_changed_at" timestamp with time zone NOT NULL,
	"host_connection_id" text,
	"last_heartbeat_at" timestamp with time zone,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"end_reason" "session_end_reason",
	"abort_reason_text" varchar(280),
	"metrics" jsonb,
	"local_date" date NOT NULL,
	"had_override" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "focus_sessions_id_user_id_uq" UNIQUE("id","user_id"),
	CONSTRAINT "focus_sessions_name_chk" CHECK (length(trim("focus_sessions"."name")) > 0),
	CONSTRAINT "focus_sessions_phase_time_chk" CHECK ("focus_sessions"."phase_planned_seconds" > 0 AND "focus_sessions"."phase_elapsed_seconds" >= 0 AND "focus_sessions"."current_cycle" >= 1),
	CONSTRAINT "focus_sessions_end_time_chk" CHECK ("focus_sessions"."ended_at" >= "focus_sessions"."started_at"),
	CONSTRAINT "focus_sessions_pause_reason_chk" CHECK (("focus_sessions"."run_state" = 'PAUSED') = ("focus_sessions"."pause_reason" IS NOT NULL)),
	CONSTRAINT "focus_sessions_intended_activity_chk" CHECK (NOT (("focus_sessions"."monitoring_config" -> 'components') ? 'SCREEN') OR length(trim(coalesce("focus_sessions"."intended_activity",''))) > 0)
);
--> statement-breakpoint
CREATE TABLE "screen_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	"relevance" "screen_relevance" NOT NULL,
	"category" "distraction_category",
	"confidence" real NOT NULL,
	"reason_code" "screen_reason_code" NOT NULL,
	"latency_ms" integer NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "screen_checks_confidence_chk" CHECK ("screen_checks"."confidence" BETWEEN 0 AND 1),
	CONSTRAINT "screen_checks_latency_chk" CHECK ("screen_checks"."latency_ms" >= 0)
);
--> statement-breakpoint
CREATE TABLE "calibration_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" varchar(50) NOT NULL,
	"device_label" text,
	"algorithm_version" integer NOT NULL,
	"components" "monitoring_component"[] NOT NULL,
	"head_bounds" jsonb,
	"gaze_bounds" jsonb,
	"hand_samples" jsonb,
	"is_default" boolean DEFAULT false NOT NULL,
	"last_validated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "calibration_profiles_name_chk" CHECK (length(trim("calibration_profiles"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "distraction_targets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "distraction_target_type" NOT NULL,
	"value" text NOT NULL,
	"category" "distraction_category" NOT NULL,
	"preset_id" uuid,
	"block_in_focus_mode" boolean DEFAULT true NOT NULL,
	"block_until_daily_goal" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "distraction_targets_value_chk" CHECK (length(trim("distraction_targets"."value")) > 0 AND ("distraction_targets"."type" <> 'APP_NAME' OR length("distraction_targets"."value") <= 60))
);
--> statement-breakpoint
CREATE TABLE "daily_stats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"local_date" date NOT NULL,
	"focus_seconds" integer DEFAULT 0 NOT NULL,
	"productive_seconds" integer DEFAULT 0 NOT NULL,
	"violation_seconds" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sessions_completed" integer DEFAULT 0 NOT NULL,
	"sessions_aborted" integer DEFAULT 0 NOT NULL,
	"violation_count" integer DEFAULT 0 NOT NULL,
	"monitored_productive_seconds" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "daily_stats_values_chk" CHECK (
 "daily_stats"."productive_seconds" >= 0 AND "daily_stats"."violation_seconds" >= 0 AND "daily_stats"."focus_seconds" = "daily_stats"."productive_seconds" + "daily_stats"."violation_seconds" AND
 "daily_stats"."sessions_completed" >= 0 AND "daily_stats"."sessions_aborted" >= 0 AND "daily_stats"."violation_count" >= 0 AND "daily_stats"."monitored_productive_seconds" BETWEEN 0 AND "daily_stats"."productive_seconds")
);
--> statement-breakpoint
CREATE TABLE "hourly_stats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"local_date" date NOT NULL,
	"focus_seconds" integer DEFAULT 0 NOT NULL,
	"productive_seconds" integer DEFAULT 0 NOT NULL,
	"violation_seconds" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"hour" integer NOT NULL,
	CONSTRAINT "hourly_stats_hour_chk" CHECK ("hourly_stats"."hour" BETWEEN 0 AND 23),
	CONSTRAINT "hourly_stats_seconds_chk" CHECK ("hourly_stats"."productive_seconds" >= 0 AND "hourly_stats"."violation_seconds" >= 0 AND "hourly_stats"."focus_seconds" = "hourly_stats"."productive_seconds" + "hourly_stats"."violation_seconds")
);
--> statement-breakpoint
CREATE TABLE "devices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "device_type" NOT NULL,
	"platform" "device_platform" NOT NULL,
	"installation_id" uuid NOT NULL,
	"name" varchar(60) NOT NULL,
	"app_version" text NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"auth_session_id" uuid,
	"capabilities" "device_capability"[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "devices_name_chk" CHECK (length(trim("devices"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "pairing_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"purpose" "pairing_purpose" NOT NULL,
	"code_hash" text NOT NULL,
	"focus_session_id" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"consumed_by_device_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pairing_codes_expiry_chk" CHECK ("pairing_codes"."expires_at" > "pairing_codes"."created_at")
);
--> statement-breakpoint
CREATE TABLE "enforcement_overrides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" "enforcement_override_kind" NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"focus_session_id" uuid,
	"device_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "enforcement_overrides_interval_chk" CHECK ("enforcement_overrides"."ends_at" > "enforcement_overrides"."started_at")
);
--> statement-breakpoint
CREATE TABLE "enforcement_settings" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"focus_mode_enabled" boolean DEFAULT false NOT NULL,
	"web_strategy" "web_strategy" DEFAULT 'BLOCKLIST' NOT NULL,
	"daily_accountability_enabled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "web_allowlist_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"domain" text NOT NULL,
	"preset_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "habit_check_ins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"habit_id" uuid NOT NULL,
	"local_date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "habits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" varchar(60) NOT NULL,
	"icon" text NOT NULL,
	"frequency" "habit_frequency" NOT NULL,
	"times_per_week" integer,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "habits_name_chk" CHECK (length(trim("habits"."name")) > 0),
	CONSTRAINT "habits_icon_chk" CHECK ("habits"."icon" in ('check', 'flame', 'target', 'coffee', 'music', 'eye', 'clock', 'calendar', 'home', 'folder', 'list-check', 'sparkles')),
	CONSTRAINT "habits_times_per_week_chk" CHECK (("habits"."frequency" = 'DAILY' AND "habits"."times_per_week" IS NULL) OR ("habits"."frequency" = 'WEEKLY' AND "habits"."times_per_week" IS NOT NULL AND "habits"."times_per_week" BETWEEN 1 AND 7))
);
--> statement-breakpoint
CREATE TABLE "hydration_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"logged_at" timestamp with time zone NOT NULL,
	"local_date" date NOT NULL,
	"amount_ml" integer DEFAULT 250 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hydration_logs_amount_ml_chk" CHECK ("hydration_logs"."amount_ml" BETWEEN 50 AND 2000)
);
--> statement-breakpoint
CREATE TABLE "media_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "media_kind" NOT NULL,
	"source" "media_source" NOT NULL,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"license" text NOT NULL,
	"attribution" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_assets_source_url_chk" CHECK (("media_assets"."source" = 'STATIC' AND "media_assets"."url" LIKE '/media/%') OR ("media_assets"."source" = 'YOUTUBE' AND "media_assets"."url" ~ '^[a-zA-Z0-9_-]{11}$'))
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" varchar(200) NOT NULL,
	"notes" varchar(5000),
	"status" "task_status" DEFAULT 'TODO' NOT NULL,
	"priority" "task_priority" DEFAULT 'MEDIUM' NOT NULL,
	"due_date" date,
	"sort_order" integer NOT NULL,
	"completed_at" timestamp with time zone,
	"source" "task_source" DEFAULT 'USER' NOT NULL,
	"estimated_minutes" integer,
	"created_in_session_id" uuid,
	"productive_seconds_total" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tasks_id_user_id_uq" UNIQUE("id","user_id"),
	CONSTRAINT "tasks_title_chk" CHECK (length(trim("tasks"."title")) > 0),
	CONSTRAINT "tasks_estimated_minutes_chk" CHECK ("tasks"."estimated_minutes" BETWEEN 5 AND 600),
	CONSTRAINT "tasks_productive_seconds_total_chk" CHECK ("tasks"."productive_seconds_total" >= 0),
	CONSTRAINT "tasks_status_completed_at_chk" CHECK (("tasks"."status" = 'DONE') = ("tasks"."completed_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "availability_windows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"weekday" "weekday" NOT NULL,
	"start_time" time NOT NULL,
	"end_time" time NOT NULL,
	"is_preferred" boolean DEFAULT false NOT NULL,
	"effective_from" date,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "availability_windows_effective_dates_chk" CHECK ("availability_windows"."effective_from" <= "availability_windows"."effective_to"),
	CONSTRAINT "availability_windows_time_grid_chk" CHECK (mod(extract(epoch from "availability_windows"."start_time"), 900) = 0 AND mod(extract(epoch from "availability_windows"."end_time"), 900) = 0)
);
--> statement-breakpoint
CREATE TABLE "calendar_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" varchar(120) NOT NULL,
	"description" varchar(2000),
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone,
	"all_day" boolean NOT NULL,
	"is_countdown" boolean NOT NULL,
	"is_busy" boolean NOT NULL,
	"color" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "calendar_events_title_chk" CHECK (length(trim("calendar_events"."title")) > 0),
	CONSTRAINT "calendar_events_time_chk" CHECK ("calendar_events"."ends_at" >= "calendar_events"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "fixed_blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" varchar(60) NOT NULL,
	"category" "fixed_block_category" NOT NULL,
	"weekdays" "weekday"[] NOT NULL,
	"start_time" time NOT NULL,
	"end_time" time NOT NULL,
	"effective_from" date,
	"effective_to" date,
	"color" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fixed_blocks_title_chk" CHECK (length(trim("fixed_blocks"."title")) > 0),
	CONSTRAINT "fixed_blocks_weekdays_chk" CHECK (cardinality("fixed_blocks"."weekdays") >= 1 AND array_position("fixed_blocks"."weekdays", NULL) IS NULL),
	CONSTRAINT "fixed_blocks_effective_dates_chk" CHECK ("fixed_blocks"."effective_from" <= "fixed_blocks"."effective_to")
);
--> statement-breakpoint
CREATE TABLE "flexible_blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" varchar(60) NOT NULL,
	"category" "flexible_block_category" NOT NULL,
	"duration_minutes" integer NOT NULL,
	"times_per_week" integer NOT NULL,
	"allowed_weekdays" "weekday"[] DEFAULT '{"MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY","SATURDAY","SUNDAY"}' NOT NULL,
	"window_start" time DEFAULT '08:00' NOT NULL,
	"window_end" time DEFAULT '23:00' NOT NULL,
	"color" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "flexible_blocks_id_user_id_uq" UNIQUE("id","user_id"),
	CONSTRAINT "flexible_blocks_title_chk" CHECK (length(trim("flexible_blocks"."title")) > 0),
	CONSTRAINT "flexible_blocks_duration_minutes_chk" CHECK ("flexible_blocks"."duration_minutes" BETWEEN 15 AND 480 AND mod("flexible_blocks"."duration_minutes", 15) = 0),
	CONSTRAINT "flexible_blocks_times_per_week_chk" CHECK ("flexible_blocks"."times_per_week" BETWEEN 1 AND 14),
	CONSTRAINT "flexible_blocks_weekdays_chk" CHECK (array_position("flexible_blocks"."allowed_weekdays", NULL) IS NULL)
);
--> statement-breakpoint
CREATE TABLE "flexible_placements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"flexible_block_id" uuid NOT NULL,
	"week_start" date NOT NULL,
	"occurrence" integer NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"placed_by" "flexible_placement_source" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "flexible_placements_occurrence_chk" CHECK ("flexible_placements"."occurrence" BETWEEN 1 AND 14),
	CONSTRAINT "flexible_placements_time_chk" CHECK (("flexible_placements"."starts_at" IS NULL) = ("flexible_placements"."ends_at" IS NULL) AND ("flexible_placements"."starts_at" IS NULL OR "flexible_placements"."ends_at" > "flexible_placements"."starts_at"))
);
--> statement-breakpoint
CREATE TABLE "task_blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"status" "task_block_status" DEFAULT 'PLANNED' NOT NULL,
	"source" "task_block_source" DEFAULT 'USER' NOT NULL,
	"is_locked" boolean DEFAULT true NOT NULL,
	"outside_availability" boolean NOT NULL,
	"focus_session_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_blocks_duration_chk" CHECK (extract(epoch from ("task_blocks"."ends_at" - "task_blocks"."starts_at")) BETWEEN 900 AND 14400 AND mod(extract(epoch from ("task_blocks"."ends_at" - "task_blocks"."starts_at")), 900) = 0),
	CONSTRAINT "task_blocks_source_chk" CHECK (("task_blocks"."source" <> 'USER' OR "task_blocks"."is_locked") AND ("task_blocks"."source" <> 'AUTO' OR NOT "task_blocks"."outside_availability"))
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "notification_type" NOT NULL,
	"title_key" text NOT NULL,
	"body_key" text NOT NULL,
	"params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"read_at" timestamp with time zone,
	"delivered_channels" "notification_channel"[] DEFAULT '{}' NOT NULL,
	"dedupe_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"user_agent" text NOT NULL,
	"last_success_at" timestamp with time zone,
	"failure_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_subscriptions_failures_chk" CHECK ("push_subscriptions"."failure_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "presets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"kind" "preset_kind" NOT NULL,
	"name_key" text NOT NULL,
	"category" "distraction_category",
	"items" text[] NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "presets_key_chk" CHECK ("presets"."key" ~ '^[a-z0-9-]{3,50}$'),
	CONSTRAINT "presets_items_limit_chk" CHECK (cardinality("presets"."items") <= 500)
);
--> statement-breakpoint
CREATE TABLE "data_exports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"status" "data_export_status" DEFAULT 'QUEUED' NOT NULL,
	"stored_object_id" uuid,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stored_objects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"purpose" "stored_object_purpose" NOT NULL,
	"size_bytes" bigint NOT NULL,
	"mime_type" text NOT NULL,
	"sha256" text NOT NULL,
	"key_version" integer NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stored_objects_size_chk" CHECK ("stored_objects"."size_bytes" >= 0),
	CONSTRAINT "stored_objects_key_version_chk" CHECK ("stored_objects"."key_version" between 0 and 255),
	CONSTRAINT "stored_objects_sha256_chk" CHECK ("stored_objects"."sha256" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "ai_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"local_date" date NOT NULL,
	"feature" "ai_feature" NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_usage_counters_chk" CHECK ("ai_usage"."count" >= 0 and "ai_usage"."input_tokens" >= 0 and "ai_usage"."output_tokens" >= 0)
);
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_session_rotations" ADD CONSTRAINT "auth_session_rotations_auth_session_id_auth_sessions_id_fk" FOREIGN KEY ("auth_session_id") REFERENCES "public"."auth_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_action_tokens" ADD CONSTRAINT "user_action_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_achievements" ADD CONSTRAINT "goal_achievements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "productivity_goals" ADD CONSTRAINT "productivity_goals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distraction_events" ADD CONSTRAINT "distraction_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distraction_events" ADD CONSTRAINT "distraction_events_session_owner_fk" FOREIGN KEY ("session_id","user_id") REFERENCES "public"."focus_sessions"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "focus_session_events" ADD CONSTRAINT "focus_session_events_session_id_focus_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."focus_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "focus_session_tasks" ADD CONSTRAINT "focus_session_tasks_session_id_focus_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."focus_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "focus_session_tasks" ADD CONSTRAINT "focus_session_tasks_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "focus_sessions" ADD CONSTRAINT "focus_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "focus_sessions" ADD CONSTRAINT "focus_sessions_calibration_profile_id_calibration_profiles_id_fk" FOREIGN KEY ("calibration_profile_id") REFERENCES "public"."calibration_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "focus_sessions" ADD CONSTRAINT "focus_sessions_current_task_id_tasks_id_fk" FOREIGN KEY ("current_task_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "focus_sessions" ADD CONSTRAINT "focus_sessions_task_block_id_task_blocks_id_fk" FOREIGN KEY ("task_block_id") REFERENCES "public"."task_blocks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "screen_checks" ADD CONSTRAINT "screen_checks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "screen_checks" ADD CONSTRAINT "screen_checks_session_owner_fk" FOREIGN KEY ("session_id","user_id") REFERENCES "public"."focus_sessions"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calibration_profiles" ADD CONSTRAINT "calibration_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distraction_targets" ADD CONSTRAINT "distraction_targets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distraction_targets" ADD CONSTRAINT "distraction_targets_preset_id_presets_id_fk" FOREIGN KEY ("preset_id") REFERENCES "public"."presets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_stats" ADD CONSTRAINT "daily_stats_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hourly_stats" ADD CONSTRAINT "hourly_stats_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_auth_session_id_auth_sessions_id_fk" FOREIGN KEY ("auth_session_id") REFERENCES "public"."auth_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pairing_codes" ADD CONSTRAINT "pairing_codes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pairing_codes" ADD CONSTRAINT "pairing_codes_focus_session_id_focus_sessions_id_fk" FOREIGN KEY ("focus_session_id") REFERENCES "public"."focus_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pairing_codes" ADD CONSTRAINT "pairing_codes_consumed_by_device_id_devices_id_fk" FOREIGN KEY ("consumed_by_device_id") REFERENCES "public"."devices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enforcement_overrides" ADD CONSTRAINT "enforcement_overrides_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enforcement_overrides" ADD CONSTRAINT "enforcement_overrides_focus_session_id_focus_sessions_id_fk" FOREIGN KEY ("focus_session_id") REFERENCES "public"."focus_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enforcement_overrides" ADD CONSTRAINT "enforcement_overrides_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enforcement_settings" ADD CONSTRAINT "enforcement_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "web_allowlist_entries" ADD CONSTRAINT "web_allowlist_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "web_allowlist_entries" ADD CONSTRAINT "web_allowlist_entries_preset_id_presets_id_fk" FOREIGN KEY ("preset_id") REFERENCES "public"."presets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "habit_check_ins" ADD CONSTRAINT "habit_check_ins_habit_id_habits_id_fk" FOREIGN KEY ("habit_id") REFERENCES "public"."habits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "habits" ADD CONSTRAINT "habits_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hydration_logs" ADD CONSTRAINT "hydration_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_created_in_session_id_focus_sessions_id_fk" FOREIGN KEY ("created_in_session_id") REFERENCES "public"."focus_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "availability_windows" ADD CONSTRAINT "availability_windows_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixed_blocks" ADD CONSTRAINT "fixed_blocks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flexible_blocks" ADD CONSTRAINT "flexible_blocks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flexible_placements" ADD CONSTRAINT "flexible_placements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flexible_placements" ADD CONSTRAINT "flexible_placements_block_owner_fk" FOREIGN KEY ("flexible_block_id","user_id") REFERENCES "public"."flexible_blocks"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_blocks" ADD CONSTRAINT "task_blocks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_blocks" ADD CONSTRAINT "task_blocks_focus_session_id_focus_sessions_id_fk" FOREIGN KEY ("focus_session_id") REFERENCES "public"."focus_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_blocks" ADD CONSTRAINT "task_blocks_task_owner_fk" FOREIGN KEY ("task_id","user_id") REFERENCES "public"."tasks"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "data_exports" ADD CONSTRAINT "data_exports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "data_exports" ADD CONSTRAINT "data_exports_stored_object_id_stored_objects_id_fk" FOREIGN KEY ("stored_object_id") REFERENCES "public"."stored_objects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stored_objects" ADD CONSTRAINT "stored_objects_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_logs_user_id_created_at_idx" ON "audit_logs" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_logs_action_created_at_idx" ON "audit_logs" USING btree ("action","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_session_rotations_token_hash_uq" ON "auth_session_rotations" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "auth_session_rotations_created_at_idx" ON "auth_session_rotations" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_sessions_refresh_token_hash_uq" ON "auth_sessions" USING btree ("refresh_token_hash");--> statement-breakpoint
CREATE INDEX "auth_sessions_user_id_idx" ON "auth_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_sessions_family_id_idx" ON "auth_sessions" USING btree ("family_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_action_tokens_token_hash_uq" ON "user_action_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "user_action_tokens_user_id_purpose_idx" ON "user_action_tokens" USING btree ("user_id","purpose");--> statement-breakpoint
CREATE UNIQUE INDEX "goal_achievements_user_id_period_period_start_uq" ON "goal_achievements" USING btree ("user_id","period","period_start");--> statement-breakpoint
CREATE INDEX "goal_achievements_user_id_idx" ON "goal_achievements" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "productivity_goals_user_id_period_uq" ON "productivity_goals" USING btree ("user_id","period");--> statement-breakpoint
CREATE INDEX "productivity_goals_user_id_idx" ON "productivity_goals" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_preferences_public_display_name_uq" ON "user_preferences" USING btree (lower("public_display_name")) WHERE "user_preferences"."leaderboard_opt_in" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_uq" ON "users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "users_status_deletion_requested_idx" ON "users" USING btree ("status","deletion_requested_at");--> statement-breakpoint
CREATE INDEX "distraction_events_session_id_started_at_idx" ON "distraction_events" USING btree ("session_id","started_at");--> statement-breakpoint
CREATE INDEX "distraction_events_user_id_started_at_idx" ON "distraction_events" USING btree ("user_id","started_at");--> statement-breakpoint
CREATE INDEX "focus_session_events_session_id_occurred_at_idx" ON "focus_session_events" USING btree ("session_id","occurred_at");--> statement-breakpoint
CREATE INDEX "focus_session_events_occurred_at_idx" ON "focus_session_events" USING btree ("occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "focus_session_tasks_session_id_task_id_uq" ON "focus_session_tasks" USING btree ("session_id","task_id");--> statement-breakpoint
CREATE INDEX "focus_session_tasks_task_id_idx" ON "focus_session_tasks" USING btree ("task_id");--> statement-breakpoint
CREATE UNIQUE INDEX "focus_sessions_active_user_uq" ON "focus_sessions" USING btree ("user_id") WHERE "focus_sessions"."status" = 'ACTIVE';--> statement-breakpoint
CREATE INDEX "focus_sessions_user_id_local_date_idx" ON "focus_sessions" USING btree ("user_id","local_date");--> statement-breakpoint
CREATE INDEX "focus_sessions_status_last_heartbeat_at_idx" ON "focus_sessions" USING btree ("status","last_heartbeat_at");--> statement-breakpoint
CREATE INDEX "focus_sessions_task_block_id_idx" ON "focus_sessions" USING btree ("task_block_id");--> statement-breakpoint
CREATE INDEX "focus_sessions_current_task_id_idx" ON "focus_sessions" USING btree ("current_task_id");--> statement-breakpoint
CREATE INDEX "focus_sessions_calibration_profile_id_idx" ON "focus_sessions" USING btree ("calibration_profile_id");--> statement-breakpoint
CREATE INDEX "screen_checks_session_id_checked_at_idx" ON "screen_checks" USING btree ("session_id","checked_at");--> statement-breakpoint
CREATE INDEX "screen_checks_user_id_idx" ON "screen_checks" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "calibration_profiles_user_id_name_uq" ON "calibration_profiles" USING btree ("user_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "calibration_profiles_default_user_uq" ON "calibration_profiles" USING btree ("user_id") WHERE "calibration_profiles"."is_default";--> statement-breakpoint
CREATE UNIQUE INDEX "distraction_targets_user_id_type_value_uq" ON "distraction_targets" USING btree ("user_id","type","value");--> statement-breakpoint
CREATE INDEX "distraction_targets_preset_id_idx" ON "distraction_targets" USING btree ("preset_id");--> statement-breakpoint
CREATE UNIQUE INDEX "daily_stats_user_id_local_date_uq" ON "daily_stats" USING btree ("user_id","local_date");--> statement-breakpoint
CREATE UNIQUE INDEX "hourly_stats_user_id_local_date_hour_uq" ON "hourly_stats" USING btree ("user_id","local_date","hour");--> statement-breakpoint
CREATE UNIQUE INDEX "devices_user_id_installation_id_uq" ON "devices" USING btree ("user_id","installation_id");--> statement-breakpoint
CREATE INDEX "devices_auth_session_id_idx" ON "devices" USING btree ("auth_session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "pairing_codes_code_hash_uq" ON "pairing_codes" USING btree ("code_hash");--> statement-breakpoint
CREATE INDEX "pairing_codes_expires_at_idx" ON "pairing_codes" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "pairing_codes_user_id_idx" ON "pairing_codes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "pairing_codes_focus_session_id_idx" ON "pairing_codes" USING btree ("focus_session_id");--> statement-breakpoint
CREATE INDEX "pairing_codes_consumed_by_device_id_idx" ON "pairing_codes" USING btree ("consumed_by_device_id");--> statement-breakpoint
CREATE INDEX "enforcement_overrides_user_id_started_at_idx" ON "enforcement_overrides" USING btree ("user_id","started_at");--> statement-breakpoint
CREATE INDEX "enforcement_overrides_focus_session_id_idx" ON "enforcement_overrides" USING btree ("focus_session_id");--> statement-breakpoint
CREATE INDEX "enforcement_overrides_device_id_idx" ON "enforcement_overrides" USING btree ("device_id");--> statement-breakpoint
CREATE UNIQUE INDEX "web_allowlist_entries_user_id_domain_uq" ON "web_allowlist_entries" USING btree ("user_id","domain");--> statement-breakpoint
CREATE INDEX "web_allowlist_entries_preset_id_idx" ON "web_allowlist_entries" USING btree ("preset_id");--> statement-breakpoint
CREATE UNIQUE INDEX "habit_check_ins_habit_id_local_date_uq" ON "habit_check_ins" USING btree ("habit_id","local_date");--> statement-breakpoint
CREATE INDEX "habits_user_id_idx" ON "habits" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "hydration_logs_user_id_local_date_idx" ON "hydration_logs" USING btree ("user_id","local_date");--> statement-breakpoint
CREATE INDEX "media_assets_kind_is_active_sort_order_idx" ON "media_assets" USING btree ("kind","is_active","sort_order");--> statement-breakpoint
CREATE INDEX "tasks_user_id_status_sort_order_idx" ON "tasks" USING btree ("user_id","status","sort_order");--> statement-breakpoint
CREATE INDEX "tasks_user_id_due_date_idx" ON "tasks" USING btree ("user_id","due_date");--> statement-breakpoint
CREATE INDEX "tasks_created_in_session_id_idx" ON "tasks" USING btree ("created_in_session_id");--> statement-breakpoint
CREATE INDEX "availability_windows_user_id_weekday_idx" ON "availability_windows" USING btree ("user_id","weekday");--> statement-breakpoint
CREATE INDEX "calendar_events_user_id_starts_at_idx" ON "calendar_events" USING btree ("user_id","starts_at");--> statement-breakpoint
CREATE INDEX "fixed_blocks_user_id_idx" ON "fixed_blocks" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "flexible_blocks_user_id_is_active_idx" ON "flexible_blocks" USING btree ("user_id","is_active");--> statement-breakpoint
CREATE INDEX "flexible_placements_user_id_starts_at_idx" ON "flexible_placements" USING btree ("user_id","starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "flexible_placements_block_week_occurrence_uq" ON "flexible_placements" USING btree ("flexible_block_id","week_start","occurrence");--> statement-breakpoint
CREATE INDEX "task_blocks_user_id_starts_at_idx" ON "task_blocks" USING btree ("user_id","starts_at");--> statement-breakpoint
CREATE INDEX "task_blocks_task_id_status_idx" ON "task_blocks" USING btree ("task_id","status");--> statement-breakpoint
CREATE INDEX "task_blocks_focus_session_id_idx" ON "task_blocks" USING btree ("focus_session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_user_dedupe_uq" ON "notifications" USING btree ("user_id","dedupe_key") WHERE "notifications"."dedupe_key" is not null;--> statement-breakpoint
CREATE INDEX "notifications_user_read_created_idx" ON "notifications" USING btree ("user_id","read_at","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "push_subscriptions_endpoint_uq" ON "push_subscriptions" USING btree ("endpoint");--> statement-breakpoint
CREATE INDEX "push_subscriptions_user_idx" ON "push_subscriptions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "presets_key_uq" ON "presets" USING btree ("key");--> statement-breakpoint
CREATE INDEX "presets_kind_active_idx" ON "presets" USING btree ("kind","is_active");--> statement-breakpoint
CREATE INDEX "data_exports_user_created_idx" ON "data_exports" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "data_exports_object_uq" ON "data_exports" USING btree ("stored_object_id");--> statement-breakpoint
CREATE INDEX "stored_objects_user_idx" ON "stored_objects" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "stored_objects_deleted_idx" ON "stored_objects" USING btree ("deleted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_usage_user_day_feature_uq" ON "ai_usage" USING btree ("user_id","local_date","feature");