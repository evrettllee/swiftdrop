CREATE TABLE "user_settings" (
	"user_id" integer PRIMARY KEY NOT NULL,
	"notification_categories" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"sound_enabled" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_settings_notification_categories_object_check" CHECK (jsonb_typeof("user_settings"."notification_categories") = 'object')
);
--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_users_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("user_id") ON DELETE cascade ON UPDATE no action;