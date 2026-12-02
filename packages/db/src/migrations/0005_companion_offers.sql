CREATE TYPE "public"."companion_offer_close_reason" AS ENUM('ACCEPTED', 'CANCELLED', 'EXPIRED', 'SUPERSEDED');--> statement-breakpoint
CREATE TABLE "companion_offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"focus_session_id" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_by_device_id" uuid,
	"accepted_at" timestamp with time zone,
	"closed_reason" "companion_offer_close_reason",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "companion_offers_expiry_chk" CHECK ("companion_offers"."expires_at" > "companion_offers"."created_at"),
	CONSTRAINT "companion_offers_accept_chk" CHECK ("companion_offers"."accepted_at" IS NULL OR "companion_offers"."closed_reason" = 'ACCEPTED')
);
--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD COLUMN "device_id" uuid;--> statement-breakpoint
ALTER TABLE "companion_offers" ADD CONSTRAINT "companion_offers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "companion_offers" ADD CONSTRAINT "companion_offers_focus_session_id_focus_sessions_id_fk" FOREIGN KEY ("focus_session_id") REFERENCES "public"."focus_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "companion_offers" ADD CONSTRAINT "companion_offers_accepted_by_device_id_devices_id_fk" FOREIGN KEY ("accepted_by_device_id") REFERENCES "public"."devices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "companion_offers_user_id_idx" ON "companion_offers" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "companion_offers_focus_session_id_idx" ON "companion_offers" USING btree ("focus_session_id");--> statement-breakpoint
CREATE INDEX "companion_offers_accepted_by_device_id_idx" ON "companion_offers" USING btree ("accepted_by_device_id");--> statement-breakpoint
CREATE INDEX "companion_offers_expires_at_idx" ON "companion_offers" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "companion_offers_one_open_per_user_uq" ON "companion_offers" USING btree ("user_id") WHERE "companion_offers"."closed_reason" IS NULL;--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auth_sessions_device_id_idx" ON "auth_sessions" USING btree ("device_id");--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_device_scope_chk" CHECK ("auth_sessions"."device_id" IS NULL OR "auth_sessions"."client_type" = 'CAMERA_COMPANION');