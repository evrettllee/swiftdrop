ALTER TYPE "public"."reauth_operation" ADD VALUE 'link_oauth';--> statement-breakpoint
ALTER TYPE "public"."reauth_operation" ADD VALUE 'unlink_oauth';--> statement-breakpoint
CREATE TABLE "oauth_link_requests" (
	"link_request_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "oauth_link_requests_link_request_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"token_hash" varchar(64) NOT NULL,
	"browser_binding_hash" varchar(64) NOT NULL,
	"user_id" integer NOT NULL,
	"provider" "oauth_provider" NOT NULL,
	"provider_user_id" varchar(255) NOT NULL,
	"source_email" varchar(255) NOT NULL,
	"otp_hash" varchar(64),
	"challenge_salt" varchar(32),
	"failed_attempts" smallint DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "oauth_link_requests_tokenHash_unique" UNIQUE("token_hash"),
	CONSTRAINT "oauth_link_requests_otpHash_unique" UNIQUE("otp_hash"),
	CONSTRAINT "oauth_link_requests_failed_attempts_check" CHECK ("oauth_link_requests"."failed_attempts" >= 0)
);
--> statement-breakpoint
ALTER TABLE "oauth_link_requests" ADD CONSTRAINT "oauth_link_requests_user_id_users_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "oauth_link_requests_active_user_idx" ON "oauth_link_requests" USING btree ("user_id") WHERE "oauth_link_requests"."consumed_at" IS NULL;--> statement-breakpoint
CREATE INDEX "oauth_link_requests_expires_at_idx" ON "oauth_link_requests" USING btree ("expires_at");--> statement-breakpoint
ALTER TABLE "user_oauth_accounts" ADD CONSTRAINT "user_oauth_accounts_user_provider_uq" UNIQUE("user_id","provider");