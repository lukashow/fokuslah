CREATE TABLE "auth_mailbox_link_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"email" text NOT NULL,
	"firebase_uid" text NOT NULL,
	"method" text NOT NULL,
	"provider_subject" text,
	"confirmation_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"claimed_at" timestamp with time zone,
	"finalized_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_mailbox_link_attempts_subject_chk" CHECK (("auth_mailbox_link_attempts"."method" = 'password' AND "auth_mailbox_link_attempts"."provider_subject" IS NULL)
        OR ("auth_mailbox_link_attempts"."method" IN ('google.com', 'github.com') AND "auth_mailbox_link_attempts"."provider_subject" IS NOT NULL)),
	CONSTRAINT "auth_mailbox_link_attempts_state_chk" CHECK ("auth_mailbox_link_attempts"."finalized_at" IS NULL OR
        ("auth_mailbox_link_attempts"."claimed_at" IS NOT NULL AND "auth_mailbox_link_attempts"."finalized_at" >= "auth_mailbox_link_attempts"."claimed_at"))
);
--> statement-breakpoint
ALTER TABLE "auth_mailbox_link_attempts" ADD CONSTRAINT "auth_mailbox_link_attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "auth_mailbox_link_attempts_hash_uq" ON "auth_mailbox_link_attempts" USING btree ("confirmation_hash");--> statement-breakpoint
CREATE INDEX "auth_mailbox_link_attempts_owner_idx" ON "auth_mailbox_link_attempts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_mailbox_link_attempts_expiry_idx" ON "auth_mailbox_link_attempts" USING btree ("expires_at");