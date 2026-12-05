ALTER TABLE "users" ADD COLUMN "focus_aims" text[] DEFAULT ARRAY[]::text[] NOT NULL;--> statement-breakpoint
-- Add 'OTHER' to user_category by recreating the enum type. ALTER TYPE ... ADD
-- VALUE cannot be used reliably inside Drizzle's single migration transaction.
ALTER TYPE "public"."user_category" RENAME TO "user_category_old";--> statement-breakpoint
CREATE TYPE "public"."user_category" AS ENUM('STUDENT', 'PROFESSIONAL', 'WORKER', 'OTHER');--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "user_category" TYPE "public"."user_category" USING "user_category"::text::"public"."user_category";--> statement-breakpoint
DROP TYPE "public"."user_category_old";