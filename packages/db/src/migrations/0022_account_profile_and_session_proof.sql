ALTER TABLE "auth_sessions" ADD COLUMN "verified_firebase_method" text;--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD COLUMN "legacy_password_verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD COLUMN "legacy_password_proof_version" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "profile_status" jsonb;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "profile_avatar_id" uuid;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_profile_avatar_id_stored_objects_id_fk" FOREIGN KEY ("profile_avatar_id") REFERENCES "public"."stored_objects"("id") ON DELETE set null ON UPDATE no action;