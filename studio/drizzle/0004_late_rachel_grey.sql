CREATE TABLE "studio"."review" (
	"episode_id" text PRIMARY KEY NOT NULL,
	"state" text NOT NULL,
	"mode" text NOT NULL,
	"step" text NOT NULL,
	"round" integer DEFAULT 1 NOT NULL,
	"draft" jsonb,
	"readings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"first" jsonb,
	"best" jsonb,
	"using" text DEFAULT 'first' NOT NULL,
	"before" jsonb,
	"swapped_at" timestamp with time zone,
	"tries" integer DEFAULT 0 NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"queued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"next_at" timestamp with time zone DEFAULT now() NOT NULL,
	"locked_until" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "studio"."season" ADD COLUMN "reading" jsonb;--> statement-breakpoint
ALTER TABLE "studio"."review" ADD CONSTRAINT "review_episode_id_episode_id_fk" FOREIGN KEY ("episode_id") REFERENCES "studio"."episode"("id") ON DELETE cascade ON UPDATE no action;