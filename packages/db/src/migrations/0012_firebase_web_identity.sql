ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "firebase_uid" text;--> statement-breakpoint
CREATE UNIQUE INDEX "users_firebase_uid_uq" ON "users" USING btree ("firebase_uid");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_auth_identity_chk" CHECK (("users"."password_hash" IS NULL) <> ("users"."firebase_uid" IS NULL));