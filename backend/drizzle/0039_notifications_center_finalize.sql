DROP INDEX "notifications_user_id_idx";--> statement-breakpoint
ALTER TABLE "notifications" ALTER COLUMN "category" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ALTER COLUMN "event_type" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ALTER COLUMN "title" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ALTER COLUMN "body" SET NOT NULL;--> statement-breakpoint
CREATE INDEX "notifications_user_history_idx" ON "notifications" USING btree ("user_id","created_at" DESC NULLS LAST,"notification_id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "notifications_unread_user_idx" ON "notifications" USING btree ("user_id") WHERE "notifications"."read_at" IS NULL;--> statement-breakpoint
CREATE INDEX "notifications_read_cleanup_idx" ON "notifications" USING btree ("read_at") WHERE "notifications"."read_at" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_user_event_key_uidx" ON "notifications" USING btree ("user_id","event_key") WHERE "notifications"."event_key" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" DROP COLUMN "type";--> statement-breakpoint
ALTER TABLE "notifications" DROP COLUMN "message";--> statement-breakpoint
ALTER TABLE "notifications" DROP COLUMN "is_read";--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_payload_object_check" CHECK (jsonb_typeof("notifications"."payload") = 'object');--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_title_length_check" CHECK (char_length("notifications"."title") BETWEEN 1 AND 120);--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_body_length_check" CHECK (char_length("notifications"."body") BETWEEN 1 AND 300);--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_event_type_non_empty_check" CHECK (char_length("notifications"."event_type") >= 1);--> statement-breakpoint
DROP TYPE "public"."notification_type";