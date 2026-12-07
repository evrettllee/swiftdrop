CREATE TABLE "support_message_attachments" (
	"attachment_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "support_message_attachments_attachment_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"message_id" integer NOT NULL,
	"position" integer NOT NULL,
	"object_key" varchar(255) NOT NULL,
	"mime_type" varchar(32) NOT NULL,
	"size_bytes" integer NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "support_message_attachments_objectKey_unique" UNIQUE("object_key"),
	CONSTRAINT "support_message_attachments_position_check" CHECK ("support_message_attachments"."position" BETWEEN 0 AND 2),
	CONSTRAINT "support_message_attachments_size_bytes_positive_check" CHECK ("support_message_attachments"."size_bytes" > 0),
	CONSTRAINT "support_message_attachments_width_positive_check" CHECK ("support_message_attachments"."width" > 0),
	CONSTRAINT "support_message_attachments_height_positive_check" CHECK ("support_message_attachments"."height" > 0)
);
--> statement-breakpoint
ALTER TABLE "support_message_attachments" ADD CONSTRAINT "support_message_attachments_message_id_messages_message_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."messages"("message_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "support_message_attachments_message_id_position_uidx" ON "support_message_attachments" USING btree ("message_id","position");