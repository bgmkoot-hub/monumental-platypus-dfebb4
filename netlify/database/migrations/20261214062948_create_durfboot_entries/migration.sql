CREATE TABLE "durfboot_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"category" text NOT NULL,
	"tags" text[] NOT NULL,
	"source" text NOT NULL,
	"notes" text NOT NULL,
	"visible" boolean DEFAULT false NOT NULL,
	"in_gallery" boolean DEFAULT false NOT NULL,
	"photos" jsonb DEFAULT '[]' NOT NULL,
	"entry_date" timestamp with time zone NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL
);
