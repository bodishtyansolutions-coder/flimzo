ALTER TABLE "user_prefs" ALTER COLUMN "subtitles" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "user_prefs" ALTER COLUMN "subtitles" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "episode" ADD COLUMN "subtitles" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
UPDATE "user_prefs" SET "subtitles" = NULL WHERE "subtitles" = false;--> statement-breakpoint
UPDATE "episode" SET "subtitles" = jsonb_build_array(jsonb_build_object('lang', 'en', 'url', "subtitle_url")) WHERE "subtitle_url" IS NOT NULL;
