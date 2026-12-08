ALTER TABLE "addresses" ADD COLUMN "is_default" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "addresses" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "addresses" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "addresses_one_default_per_user_uidx" ON "addresses" USING btree ("user_id") WHERE "addresses"."user_id" IS NOT NULL AND "addresses"."is_default" IS TRUE;--> statement-breakpoint
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_default_requires_owner_check" CHECK ("addresses"."user_id" IS NOT NULL OR "addresses"."is_default" IS FALSE);