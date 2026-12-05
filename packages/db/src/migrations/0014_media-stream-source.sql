-- Add 'STREAM' to media_source by recreating the enum type.
-- ALTER TYPE ... ADD VALUE cannot be used: Drizzle's migrator runs every
-- pending migration inside one transaction, and PostgreSQL forbids using
-- the new value in the same transaction that adds it ("unsafe use of new
-- value"). The subsequent migration (0015) references 'STREAM' in a CHECK
-- constraint, so the value must be usable immediately.
-- The CHECK constraint is dropped first: its stored expression holds
-- constants of the old enum type, which would otherwise make ALTER COLUMN
-- TYPE fail with 'operator does not exist: media_source = media_source_old'.
-- 0015 re-creates the constraint with the STREAM branch included.
ALTER TABLE "media_assets" DROP CONSTRAINT "media_assets_source_url_chk";--> statement-breakpoint
ALTER TYPE "public"."media_source" RENAME TO "media_source_old";--> statement-breakpoint
CREATE TYPE "public"."media_source" AS ENUM('STATIC', 'YOUTUBE', 'STREAM');--> statement-breakpoint
ALTER TABLE "media_assets" ALTER COLUMN "source" TYPE "public"."media_source" USING "source"::text::"public"."media_source";--> statement-breakpoint
DROP TYPE "public"."media_source_old";
