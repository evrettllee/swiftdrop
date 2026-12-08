ALTER TABLE "reviews" ADD COLUMN "courier_id" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "client_id" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_courier_id_courier_profiles_courier_profile_id_fk" FOREIGN KEY ("courier_id") REFERENCES "public"."courier_profiles"("courier_profile_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_client_id_users_user_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."users"("user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reviews_courier_created_idx" ON "reviews" USING btree ("courier_id","created_at","review_id");--> statement-breakpoint
CREATE INDEX "reviews_client_id_idx" ON "reviews" USING btree ("client_id");--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_comment_length_chk" CHECK ("reviews"."comment" IS NULL OR char_length("reviews"."comment") <= 500);