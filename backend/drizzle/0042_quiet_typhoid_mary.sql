CREATE TABLE "order_message_attachments" (
	"attachment_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "order_message_attachments_attachment_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"message_id" integer NOT NULL,
	"position" integer NOT NULL,
	"object_key" varchar(255) NOT NULL,
	"mime_type" varchar(32) NOT NULL,
	"size_bytes" integer,
	"width" integer,
	"height" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_message_attachments_objectKey_unique" UNIQUE("object_key"),
	CONSTRAINT "order_message_attachments_position_check" CHECK ("order_message_attachments"."position" BETWEEN 0 AND 4),
	CONSTRAINT "order_message_attachments_size_bytes_positive_check" CHECK ("order_message_attachments"."size_bytes" IS NULL OR "order_message_attachments"."size_bytes" > 0),
	CONSTRAINT "order_message_attachments_width_positive_check" CHECK ("order_message_attachments"."width" IS NULL OR "order_message_attachments"."width" > 0),
	CONSTRAINT "order_message_attachments_height_positive_check" CHECK ("order_message_attachments"."height" IS NULL OR "order_message_attachments"."height" > 0)
);
--> statement-breakpoint
ALTER TABLE "order_message_attachments" ADD CONSTRAINT "order_message_attachments_message_id_messages_message_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."messages"("message_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "order_message_attachments_message_id_position_uidx" ON "order_message_attachments" USING btree ("message_id","position");--> statement-breakpoint
INSERT INTO "order_message_attachments" (
	"message_id",
	"position",
	"object_key",
	"mime_type",
	"size_bytes",
	"width",
	"height",
	"created_at"
)
SELECT
	m."message_id",
	0,
	m."attachment_url",
	CASE
		WHEN lower(m."attachment_url") LIKE '%.png' THEN 'image/png'
		WHEN lower(m."attachment_url") LIKE '%.webp' THEN 'image/webp'
		ELSE 'image/jpeg'
	END,
	NULL,
	NULL,
	NULL,
	m."sent_at"
FROM "messages" m
WHERE m."order_id" IS NOT NULL
	AND m."attachment_url" IS NOT NULL
	AND m."attachment_url" <> ''
ON CONFLICT DO NOTHING;