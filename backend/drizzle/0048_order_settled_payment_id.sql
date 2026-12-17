ALTER TABLE "payments" ADD CONSTRAINT "payments_payment_id_order_id_uniq" UNIQUE("payment_id","order_id");--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "settled_payment_id" integer;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_settled_payment_fk" FOREIGN KEY ("settled_payment_id","order_id") REFERENCES "public"."payments"("payment_id","order_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "orders_settled_payment_id_idx" ON "orders" USING btree ("settled_payment_id") WHERE "orders"."settled_payment_id" IS NOT NULL;--> statement-breakpoint
UPDATE "orders" AS o
SET "settled_payment_id" = matched."payment_id"
FROM (
  SELECT
    o_inner."order_id",
    CASE
      WHEN count(*) FILTER (WHERE p."status" IN ('paid', 'refunded')) = 1
        THEN min(p."payment_id") FILTER (WHERE p."status" IN ('paid', 'refunded'))
      WHEN o_inner."paid_at" IS NOT NULL
        AND count(*) FILTER (
          WHERE p."status" IN ('paid', 'refunded') AND p."paid_at" = o_inner."paid_at"
        ) = 1
        THEN min(p."payment_id") FILTER (
          WHERE p."status" IN ('paid', 'refunded') AND p."paid_at" = o_inner."paid_at"
        )
      ELSE NULL
    END AS "payment_id"
  FROM "orders" AS o_inner
  INNER JOIN "payments" AS p ON p."order_id" = o_inner."order_id"
  WHERE o_inner."settled_payment_id" IS NULL
    AND p."status" IN ('paid', 'refunded')
  GROUP BY o_inner."order_id", o_inner."paid_at"
) AS matched
WHERE o."order_id" = matched."order_id"
  AND o."settled_payment_id" IS NULL
  AND matched."payment_id" IS NOT NULL;