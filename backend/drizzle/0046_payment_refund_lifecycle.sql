CREATE TYPE "public"."payment_refund_status" AS ENUM('pending', 'requires_action', 'succeeded', 'failed', 'canceled');--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "stripe_refund_id" varchar(255);--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "refund_status" "payment_refund_status";--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "refund_initiated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "refund_last_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "refund_next_retry_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "refund_attempt_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "refund_failure_code" varchar(64);--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "refund_failure_message" varchar(255);--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "refund_requires_review" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "refund_event_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "payments_reconcile_refund_idx" ON "payments" USING btree ("refund_next_retry_at","payment_id") WHERE "payments"."status" = 'paid' AND NOT "payments"."refund_requires_review";--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_stripeRefundId_unique" UNIQUE("stripe_refund_id");--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_refund_succeeded_check" CHECK ("payments"."refund_status" IS NULL OR "payments"."refund_status" <> 'succeeded' OR "payments"."status" = 'refunded');--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_active_refund_paid_check" CHECK ("payments"."refund_status" IS NULL OR "payments"."refund_status" = 'succeeded' OR "payments"."status" = 'paid');--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_refund_attempt_count_check" CHECK ("payments"."refund_attempt_count" >= 0);