CREATE TYPE "public"."reauth_operation" AS ENUM('change_email', 'set_password', 'end_sessions');--> statement-breakpoint
CREATE TABLE "reauth_tokens" (
	"reauth_token_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "reauth_tokens_reauth_token_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"user_id" integer NOT NULL,
	"operation" "reauth_operation" NOT NULL,
	"source_email" varchar(255) NOT NULL,
	"target_email" varchar(255),
	"session_hash" varchar(64) NOT NULL,
	"challenge_salt" varchar(32) NOT NULL,
	"otp_hash" varchar(64) NOT NULL,
	"failed_attempts" smallint DEFAULT 0 NOT NULL,
	"grant_hash" varchar(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"verified_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	CONSTRAINT "reauth_tokens_otpHash_unique" UNIQUE("otp_hash"),
	CONSTRAINT "reauth_tokens_grantHash_unique" UNIQUE("grant_hash"),
	CONSTRAINT "reauth_tokens_change_email_target_check" CHECK (("reauth_tokens"."operation" <> 'change_email' AND "reauth_tokens"."target_email" IS NULL) OR ("reauth_tokens"."operation" = 'change_email' AND "reauth_tokens"."target_email" IS NOT NULL)),
	CONSTRAINT "reauth_tokens_failed_attempts_check" CHECK ("reauth_tokens"."failed_attempts" >= 0)
);
--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD COLUMN "session_id" varchar(64);--> statement-breakpoint
ALTER TABLE "reauth_tokens" ADD CONSTRAINT "reauth_tokens_user_id_users_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reauth_tokens_active_user_idx" ON "reauth_tokens" USING btree ("user_id") WHERE "reauth_tokens"."consumed_at" IS NULL;--> statement-breakpoint
CREATE INDEX "reauth_tokens_expires_at_idx" ON "reauth_tokens" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "user_oauth_accounts_user_id_idx" ON "user_oauth_accounts" USING btree ("user_id");