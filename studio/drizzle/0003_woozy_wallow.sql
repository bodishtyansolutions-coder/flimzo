ALTER TABLE "studio"."shot" ADD COLUMN "remember" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "studio"."shot" ADD COLUMN "earlier" jsonb DEFAULT '[]'::jsonb NOT NULL;