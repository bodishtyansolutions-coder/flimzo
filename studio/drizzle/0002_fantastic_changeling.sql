CREATE TABLE "studio"."cut" (
	"episode_id" text PRIMARY KEY NOT NULL,
	"edit" jsonb NOT NULL,
	"state" text DEFAULT 'idle' NOT NULL,
	"progress" integer DEFAULT 0 NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"finished" jsonb,
	"beat_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "studio"."cut" ADD CONSTRAINT "cut_episode_id_episode_id_fk" FOREIGN KEY ("episode_id") REFERENCES "studio"."episode"("id") ON DELETE cascade ON UPDATE no action;