ALTER TABLE "users" ADD COLUMN "sign_in_token_hash" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "sign_in_token_firebase_authenticated_at" timestamp with time zone;