ALTER TABLE "notifications" ALTER COLUMN "category" SET DATA TYPE text;--> statement-breakpoint
DELETE FROM "notifications" WHERE "category" = 'chat';--> statement-breakpoint
UPDATE "user_settings" SET "notification_categories" = "notification_categories" - 'chat' WHERE "notification_categories" ? 'chat';--> statement-breakpoint
DROP TYPE "public"."notification_category";--> statement-breakpoint
CREATE TYPE "public"."notification_category" AS ENUM('orders', 'payments', 'support', 'reviews', 'operations', 'security');--> statement-breakpoint
ALTER TABLE "notifications" ALTER COLUMN "category" SET DATA TYPE "public"."notification_category" USING "category"::"public"."notification_category";