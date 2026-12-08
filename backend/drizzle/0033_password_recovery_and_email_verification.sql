CREATE TYPE "public"."email_verification_purpose" AS ENUM('verify_email', 'change_email');--> statement-breakpoint
ALTER TYPE "public"."token_kind" ADD VALUE 'recovery';--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD COLUMN "target_email" varchar(255);--> statement-breakpoint
ALTER TABLE "email_verification_tokens" ADD COLUMN "purpose" "email_verification_purpose" DEFAULT 'verify_email' NOT NULL;--> statement-breakpoint
ALTER TABLE "email_verification_tokens" ADD COLUMN "target_email" varchar(255);--> statement-breakpoint
ALTER TABLE "email_verification_tokens" ADD COLUMN "challenge_salt" varchar(32);--> statement-breakpoint
ALTER TABLE "email_verification_tokens" ADD COLUMN "failed_attempts" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "password_reset_tokens_expires_at_idx" ON "password_reset_tokens" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "email_verification_tokens_active_idx" ON "email_verification_tokens" USING btree ("user_id","purpose") WHERE "email_verification_tokens"."used_at" IS NULL;--> statement-breakpoint
CREATE INDEX "email_verification_tokens_expires_at_idx" ON "email_verification_tokens" USING btree ("expires_at");--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_recovery_email_check" CHECK ("password_reset_tokens"."kind"::text <> 'recovery' OR "password_reset_tokens"."target_email" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "email_verification_tokens" ADD CONSTRAINT "email_verification_tokens_change_email_target_check" CHECK ("email_verification_tokens"."purpose" <> 'change_email' OR "email_verification_tokens"."target_email" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "email_verification_tokens" ADD CONSTRAINT "email_verification_tokens_failed_attempts_check" CHECK ("email_verification_tokens"."failed_attempts" >= 0);