CREATE TABLE "studio"."pilot" (
	"episode_id" text PRIMARY KEY NOT NULL,
	"state" text DEFAULT 'waiting' NOT NULL,
	"step" text DEFAULT 'film' NOT NULL,
	"plan" jsonb NOT NULL,
	"spent" double precision DEFAULT 0 NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"queued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"next_at" timestamp with time zone DEFAULT now() NOT NULL,
	"locked_until" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "studio"."sound" (
	"id" text PRIMARY KEY NOT NULL,
	"use" text NOT NULL,
	"series_id" text,
	"asset_id" text,
	"name" text NOT NULL,
	"prompt" text NOT NULL,
	"file_key" text NOT NULL,
	"length" double precision NOT NULL,
	"beats" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio"."translation" (
	"episode_id" text NOT NULL,
	"lang" text NOT NULL,
	"words" jsonb NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "translation_episode_id_lang_pk" PRIMARY KEY("episode_id","lang")
);
--> statement-breakpoint
CREATE TABLE "studio"."work" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"input" jsonb NOT NULL,
	"state" text DEFAULT 'waiting' NOT NULL,
	"job_id" text,
	"file_key" text,
	"usd" double precision DEFAULT 0 NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"next_at" timestamp with time zone DEFAULT now() NOT NULL,
	"locked_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "studio"."asset" ADD COLUMN "voice_model" text;--> statement-breakpoint
ALTER TABLE "studio"."cut" ADD COLUMN "sent" jsonb;--> statement-breakpoint
ALTER TABLE "studio"."season" ADD COLUMN "site" text;--> statement-breakpoint
ALTER TABLE "studio"."take" ADD COLUMN "sharp_key" text;--> statement-breakpoint
ALTER TABLE "studio"."pilot" ADD CONSTRAINT "pilot_episode_id_episode_id_fk" FOREIGN KEY ("episode_id") REFERENCES "studio"."episode"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio"."sound" ADD CONSTRAINT "sound_series_id_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "studio"."series"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio"."sound" ADD CONSTRAINT "sound_asset_id_asset_id_fk" FOREIGN KEY ("asset_id") REFERENCES "studio"."asset"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio"."translation" ADD CONSTRAINT "translation_episode_id_episode_id_fk" FOREIGN KEY ("episode_id") REFERENCES "studio"."episode"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sound_use_idx" ON "studio"."sound" USING btree ("use","created_at");--> statement-breakpoint
CREATE INDEX "work_state_idx" ON "studio"."work" USING btree ("state","next_at");