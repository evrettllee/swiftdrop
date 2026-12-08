ALTER TABLE "courier_profiles" ADD COLUMN "available_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "courier_profiles" ADD COLUMN "auto_offline_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "courier_profiles_available_activity_idx" ON "courier_profiles" USING btree ("location_updated_at","available_since") WHERE "courier_profiles"."is_available";--> statement-breakpoint
UPDATE "courier_profiles" SET "available_since" = now() WHERE "is_available" AND "available_since" IS NULL;
