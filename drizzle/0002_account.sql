ALTER TABLE "user_prefs" ADD COLUMN "language" text DEFAULT 'en' NOT NULL;--> statement-breakpoint
ALTER TABLE "user_prefs" ADD COLUMN "subtitle_language" text DEFAULT 'en' NOT NULL;--> statement-breakpoint
ALTER TABLE "user_prefs" ADD COLUMN "maturity_limit" text DEFAULT '18+' NOT NULL;--> statement-breakpoint
ALTER TABLE "user_prefs" ADD COLUMN "pin_hash" text;--> statement-breakpoint
ALTER TABLE "wallet" ADD COLUMN "auto_renew" boolean DEFAULT true NOT NULL;