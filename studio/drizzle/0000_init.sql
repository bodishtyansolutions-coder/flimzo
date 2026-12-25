CREATE SCHEMA "studio";
--> statement-breakpoint
CREATE TABLE "studio"."asset" (
	"id" text PRIMARY KEY NOT NULL,
	"series_id" text NOT NULL,
	"type" text NOT NULL,
	"name" text NOT NULL,
	"role" text DEFAULT '' NOT NULL,
	"look" text DEFAULT '' NOT NULL,
	"lighting" text DEFAULT '' NOT NULL,
	"voice" text DEFAULT '' NOT NULL,
	"voice_key" text,
	"locked_at" timestamp with time zone,
	"face" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio"."asset_image" (
	"id" text PRIMARY KEY NOT NULL,
	"asset_id" text NOT NULL,
	"kind" text NOT NULL,
	"file_key" text NOT NULL,
	"face" jsonb,
	"match" double precision,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio"."attempt" (
	"key" text PRIMARY KEY NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"reset_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio"."batch" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"scene_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio"."connection" (
	"provider" text PRIMARY KEY NOT NULL,
	"cipher" text NOT NULL,
	"hint" text NOT NULL,
	"status" text DEFAULT 'untested' NOT NULL,
	"message" text DEFAULT '' NOT NULL,
	"checked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "studio"."episode" (
	"id" text PRIMARY KEY NOT NULL,
	"season_id" text NOT NULL,
	"number" integer NOT NULL,
	"title" text NOT NULL,
	"hook" text DEFAULT '' NOT NULL,
	"outline" text DEFAULT '' NOT NULL,
	"cliffhanger" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio"."episode_cast" (
	"episode_id" text NOT NULL,
	"asset_id" text NOT NULL,
	CONSTRAINT "episode_cast_episode_id_asset_id_pk" PRIMARY KEY("episode_id","asset_id")
);
--> statement-breakpoint
CREATE TABLE "studio"."gpu_sample" (
	"id" text PRIMARY KEY NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"server" text NOT NULL,
	"gpu" text NOT NULL,
	"util" double precision NOT NULL,
	"memory" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio"."owner" (
	"id" text PRIMARY KEY NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio"."scene" (
	"id" text PRIMARY KEY NOT NULL,
	"episode_id" text NOT NULL,
	"number" integer NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"location_id" text,
	"time" text DEFAULT 'Night' NOT NULL,
	"lines" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio"."season" (
	"id" text PRIMARY KEY NOT NULL,
	"series_id" text NOT NULL,
	"number" integer NOT NULL,
	"title" text NOT NULL,
	"tagline" text DEFAULT '' NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"twist" text DEFAULT '' NOT NULL,
	"planned" integer DEFAULT 60 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio"."series" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"motto" text DEFAULT '' NOT NULL,
	"logline" text DEFAULT '' NOT NULL,
	"story" text DEFAULT '' NOT NULL,
	"style" text DEFAULT '' NOT NULL,
	"rules" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio"."session" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio"."setting" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio"."shot" (
	"id" text PRIMARY KEY NOT NULL,
	"batch_id" text NOT NULL,
	"number" integer NOT NULL,
	"prompt" text NOT NULL,
	"model" text NOT NULL,
	"seconds" integer NOT NULL,
	"ratio" text DEFAULT '9:16' NOT NULL,
	"asset_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"paused" boolean DEFAULT false NOT NULL,
	"tries" integer DEFAULT 0 NOT NULL,
	"max_tries" integer DEFAULT 3 NOT NULL,
	"take_id" text,
	"next_at" timestamp with time zone DEFAULT now() NOT NULL,
	"locked_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "studio"."spend" (
	"id" text PRIMARY KEY NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"provider" text NOT NULL,
	"kind" text NOT NULL,
	"take_id" text,
	"usd" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio"."take" (
	"id" text PRIMARY KEY NOT NULL,
	"shot_id" text NOT NULL,
	"number" integer NOT NULL,
	"model" text NOT NULL,
	"job_id" text,
	"status" text DEFAULT 'sending' NOT NULL,
	"progress" integer,
	"usd" double precision DEFAULT 0 NOT NULL,
	"video_key" text,
	"poster_key" text,
	"face_score" double precision,
	"faces" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"error" text DEFAULT '' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "studio"."asset" ADD CONSTRAINT "asset_series_id_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "studio"."series"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio"."asset_image" ADD CONSTRAINT "asset_image_asset_id_asset_id_fk" FOREIGN KEY ("asset_id") REFERENCES "studio"."asset"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio"."batch" ADD CONSTRAINT "batch_scene_id_scene_id_fk" FOREIGN KEY ("scene_id") REFERENCES "studio"."scene"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio"."episode" ADD CONSTRAINT "episode_season_id_season_id_fk" FOREIGN KEY ("season_id") REFERENCES "studio"."season"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio"."episode_cast" ADD CONSTRAINT "episode_cast_episode_id_episode_id_fk" FOREIGN KEY ("episode_id") REFERENCES "studio"."episode"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio"."episode_cast" ADD CONSTRAINT "episode_cast_asset_id_asset_id_fk" FOREIGN KEY ("asset_id") REFERENCES "studio"."asset"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio"."scene" ADD CONSTRAINT "scene_episode_id_episode_id_fk" FOREIGN KEY ("episode_id") REFERENCES "studio"."episode"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio"."scene" ADD CONSTRAINT "scene_location_id_asset_id_fk" FOREIGN KEY ("location_id") REFERENCES "studio"."asset"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio"."season" ADD CONSTRAINT "season_series_id_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "studio"."series"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio"."shot" ADD CONSTRAINT "shot_batch_id_batch_id_fk" FOREIGN KEY ("batch_id") REFERENCES "studio"."batch"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio"."take" ADD CONSTRAINT "take_shot_id_shot_id_fk" FOREIGN KEY ("shot_id") REFERENCES "studio"."shot"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "asset_series_idx" ON "studio"."asset" USING btree ("series_id","type");--> statement-breakpoint
CREATE INDEX "asset_image_idx" ON "studio"."asset_image" USING btree ("asset_id");--> statement-breakpoint
CREATE UNIQUE INDEX "episode_number_idx" ON "studio"."episode" USING btree ("season_id","number");--> statement-breakpoint
CREATE INDEX "gpu_sample_idx" ON "studio"."gpu_sample" USING btree ("gpu","at");--> statement-breakpoint
CREATE INDEX "scene_episode_idx" ON "studio"."scene" USING btree ("episode_id","number");--> statement-breakpoint
CREATE UNIQUE INDEX "season_number_idx" ON "studio"."season" USING btree ("series_id","number");--> statement-breakpoint
CREATE INDEX "shot_queue_idx" ON "studio"."shot" USING btree ("status","next_at");--> statement-breakpoint
CREATE INDEX "shot_batch_idx" ON "studio"."shot" USING btree ("batch_id","number");--> statement-breakpoint
CREATE INDEX "spend_at_idx" ON "studio"."spend" USING btree ("at");--> statement-breakpoint
CREATE INDEX "take_shot_idx" ON "studio"."take" USING btree ("shot_id");--> statement-breakpoint
CREATE INDEX "take_started_idx" ON "studio"."take" USING btree ("started_at");