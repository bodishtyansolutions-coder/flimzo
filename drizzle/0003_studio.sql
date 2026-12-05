CREATE TABLE "collection" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"placement" text DEFAULT 'both' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"visible" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "collection_item" (
	"collection_id" text NOT NULL,
	"series_id" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "collection_item_collection_id_series_id_pk" PRIMARY KEY("collection_id","series_id")
);
--> statement-breakpoint
CREATE TABLE "content_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"series_id" text,
	"user_id" text,
	"user_name" text,
	"action" text NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "episode" ADD COLUMN "synopsis" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "episode" ADD COLUMN "subtitle_url" text;--> statement-breakpoint
ALTER TABLE "episode" ADD COLUMN "status" text DEFAULT 'published' NOT NULL;--> statement-breakpoint
ALTER TABLE "episode" ADD COLUMN "release_at" timestamp;--> statement-breakpoint
ALTER TABLE "episode" ADD COLUMN "notified" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "series" ADD COLUMN "logo" text;--> statement-breakpoint
ALTER TABLE "series" ADD COLUMN "tags" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "series" ADD COLUMN "hero_order" integer;--> statement-breakpoint
ALTER TABLE "series" ADD COLUMN "top10_pin" integer;--> statement-breakpoint
ALTER TABLE "series" ADD COLUMN "boost" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "series" ADD COLUMN "seo_title" text;--> statement-breakpoint
ALTER TABLE "series" ADD COLUMN "seo_description" text;--> statement-breakpoint
ALTER TABLE "collection_item" ADD CONSTRAINT "collection_item_collection_id_collection_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."collection"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_item" ADD CONSTRAINT "collection_item_series_id_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."series"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "content_log_series_idx" ON "content_log" USING btree ("series_id","created_at");--> statement-breakpoint
UPDATE "series" SET "hero_order" = sub.rn FROM (SELECT "id", row_number() OVER (ORDER BY "created_at" DESC) AS rn FROM "series" WHERE "featured" = true) sub WHERE "series"."id" = sub."id";
