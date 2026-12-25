CREATE TABLE "studio"."picture" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"source" text NOT NULL,
	"file_key" text NOT NULL,
	"face_score" double precision,
	"liked" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio"."preset" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"value" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "studio"."scene" ADD COLUMN "direction" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "studio"."series" ADD COLUMN "direction" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "studio"."shot" ADD COLUMN "series_id" text;--> statement-breakpoint
ALTER TABLE "studio"."shot" ADD COLUMN "direction" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "studio"."shot" ADD COLUMN "pictures" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "studio"."take" ADD COLUMN "liked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "picture_created_idx" ON "studio"."picture" USING btree ("created_at");