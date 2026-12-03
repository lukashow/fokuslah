CREATE TABLE "android_app_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"package_name" text NOT NULL,
	"label" text NOT NULL,
	"allow_during_focus" boolean DEFAULT false NOT NULL,
	"allow_before_daily_goal" boolean DEFAULT false NOT NULL,
	"preset_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "android_app_rules_package_name_chk" CHECK (length(trim("android_app_rules"."package_name")) > 0),
	CONSTRAINT "android_app_rules_label_chk" CHECK (length(trim("android_app_rules"."label")) > 0)
);
--> statement-breakpoint
ALTER TABLE "enforcement_settings" ADD COLUMN "android_focus_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "enforcement_settings" ADD COLUMN "android_daily_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "enforcement_settings" ADD COLUMN "suppress_notifications" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "android_app_rules" ADD CONSTRAINT "android_app_rules_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "android_app_rules" ADD CONSTRAINT "android_app_rules_preset_id_presets_id_fk" FOREIGN KEY ("preset_id") REFERENCES "public"."presets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "android_app_rules_user_id_package_name_uq" ON "android_app_rules" USING btree ("user_id","package_name");--> statement-breakpoint
CREATE INDEX "android_app_rules_preset_id_idx" ON "android_app_rules" USING btree ("preset_id");