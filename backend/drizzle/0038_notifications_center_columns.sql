CREATE TYPE "public"."notification_category" AS ENUM('orders', 'payments', 'chat', 'support', 'reviews', 'operations', 'security');--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "category" "notification_category";--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "event_type" varchar(64);--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "title" varchar(120);--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "body" varchar(300);--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "payload" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "event_key" varchar(128);--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "read_at" timestamp with time zone;--> statement-breakpoint
UPDATE "notifications"
SET
  "category" = CASE "type"
    WHEN 'order' THEN 'orders'::"public"."notification_category"
    WHEN 'payment' THEN 'payments'::"public"."notification_category"
    ELSE 'chat'::"public"."notification_category"
  END,
  "event_type" = CASE "type"
    WHEN 'order' THEN 'legacy_order'
    WHEN 'payment' THEN 'legacy_payment'
    ELSE 'legacy_chat'
  END,
  "title" = CASE "type"
    WHEN 'order' THEN 'Уведомление по заказу'
    WHEN 'payment' THEN 'Уведомление об оплате'
    ELSE 'Новое сообщение'
  END,
  "body" = CASE
    WHEN char_length(trim("message")) = 0 THEN 'Уведомление'
    ELSE left("message", 300)
  END,
  "read_at" = CASE
    WHEN "is_read" THEN "created_at"
    ELSE NULL
  END;