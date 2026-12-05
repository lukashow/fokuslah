ALTER TYPE "public"."user_category" ADD VALUE 'OTHER';--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "focus_aims" text[] DEFAULT ARRAY[]::text[] NOT NULL;