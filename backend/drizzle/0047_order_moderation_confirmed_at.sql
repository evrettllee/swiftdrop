ALTER TYPE "public"."order_status" ADD VALUE 'awaiting_confirmation' BEFORE 'confirmed';--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "confirmed_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "orders_paid_expiration_idx" ON "orders" USING btree ("status","paid_at","order_id") WHERE "orders"."courier_id" IS NULL AND "orders"."paid_at" IS NOT NULL;--> statement-breakpoint
UPDATE "orders"
SET "confirmed_at" = coalesce(
  (
    SELECT min(h."changed_at")
    FROM "order_status_history" AS h
    WHERE h."order_id" = "orders"."order_id"
      AND h."status" = 'confirmed'
  ),
  "paid_at"
)
WHERE "confirmed_at" IS NULL
  AND (
    "status" IN ('confirmed', 'awaiting_manual_assignment', 'courier_assigned', 'picked_up', 'in_transit', 'delivered')
    OR EXISTS (
      SELECT 1
      FROM "order_status_history" AS h
      WHERE h."order_id" = "orders"."order_id"
        AND h."status" = 'confirmed'
    )
  );