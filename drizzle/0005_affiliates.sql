CREATE TABLE "affiliate" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"handle" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"display_name" text NOT NULL,
	"email" text NOT NULL,
	"avatar_url" text,
	"headline" text DEFAULT '' NOT NULL,
	"country" text DEFAULT '' NOT NULL,
	"socials" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"audience" text DEFAULT '' NOT NULL,
	"niche" text DEFAULT '' NOT NULL,
	"pitch" text DEFAULT '' NOT NULL,
	"payout_method" text DEFAULT 'paypal' NOT NULL,
	"payout_email" text DEFAULT '' NOT NULL,
	"rate" integer,
	"review_note" text DEFAULT '' NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp,
	"approved_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "affiliate_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "affiliate_handle_unique" UNIQUE("handle")
);
--> statement-breakpoint
CREATE TABLE "affiliate_click" (
	"id" serial PRIMARY KEY NOT NULL,
	"affiliate_id" text NOT NULL,
	"path" text DEFAULT '/' NOT NULL,
	"referrer" text DEFAULT '' NOT NULL,
	"visitor" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "affiliate_commission" (
	"id" text PRIMARY KEY NOT NULL,
	"affiliate_id" text NOT NULL,
	"user_id" text,
	"purchase_id" text NOT NULL,
	"product_id" text DEFAULT '' NOT NULL,
	"sale_cents" integer NOT NULL,
	"rate" integer NOT NULL,
	"amount_cents" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"available_at" timestamp NOT NULL,
	"payout_id" text,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "affiliate_commission_purchase_id_unique" UNIQUE("purchase_id")
);
--> statement-breakpoint
CREATE TABLE "affiliate_payout" (
	"id" text PRIMARY KEY NOT NULL,
	"affiliate_id" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"method" text DEFAULT 'paypal' NOT NULL,
	"reference" text DEFAULT '' NOT NULL,
	"paid_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "affiliate_referral" (
	"user_id" text PRIMARY KEY NOT NULL,
	"affiliate_id" text NOT NULL,
	"trial_started_at" timestamp,
	"first_paid_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "affiliate_settings" (
	"id" text PRIMARY KEY DEFAULT 'default' NOT NULL,
	"open" boolean DEFAULT true NOT NULL,
	"rate" integer DEFAULT 50 NOT NULL,
	"cookie_days" integer DEFAULT 60 NOT NULL,
	"hold_days" integer DEFAULT 30 NOT NULL,
	"min_payout_cents" integer DEFAULT 5000 NOT NULL,
	"trial_days" integer DEFAULT 30 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "affiliate" ADD CONSTRAINT "affiliate_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "affiliate_click" ADD CONSTRAINT "affiliate_click_affiliate_id_affiliate_id_fk" FOREIGN KEY ("affiliate_id") REFERENCES "public"."affiliate"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "affiliate_commission" ADD CONSTRAINT "affiliate_commission_affiliate_id_affiliate_id_fk" FOREIGN KEY ("affiliate_id") REFERENCES "public"."affiliate"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "affiliate_payout" ADD CONSTRAINT "affiliate_payout_affiliate_id_affiliate_id_fk" FOREIGN KEY ("affiliate_id") REFERENCES "public"."affiliate"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "affiliate_referral" ADD CONSTRAINT "affiliate_referral_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "affiliate_referral" ADD CONSTRAINT "affiliate_referral_affiliate_id_affiliate_id_fk" FOREIGN KEY ("affiliate_id") REFERENCES "public"."affiliate"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "affiliate_status_idx" ON "affiliate" USING btree ("status");--> statement-breakpoint
CREATE INDEX "affiliate_click_idx" ON "affiliate_click" USING btree ("affiliate_id","created_at");--> statement-breakpoint
CREATE INDEX "affiliate_commission_aff_idx" ON "affiliate_commission" USING btree ("affiliate_id","status");--> statement-breakpoint
CREATE INDEX "affiliate_referral_aff_idx" ON "affiliate_referral" USING btree ("affiliate_id");--> statement-breakpoint
INSERT INTO "affiliate_settings" ("id") VALUES ('default') ON CONFLICT DO NOTHING;
