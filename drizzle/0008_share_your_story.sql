CREATE TABLE "profile" (
	"user_id" text PRIMARY KEY NOT NULL,
	"handle" text NOT NULL,
	"bio" text DEFAULT '' NOT NULL,
	"payout_method" text DEFAULT 'paypal' NOT NULL,
	"payout_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "profile_handle_unique" UNIQUE("handle")
);
--> statement-breakpoint
CREATE TABLE "tale" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"slug" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"hook" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"themes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"warnings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"anonymous" boolean DEFAULT false NOT NULL,
	"pen_name" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"hidden_from" text,
	"review_note" text DEFAULT '' NOT NULL,
	"flags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"agreement_version" text,
	"agreed_at" timestamp,
	"series_id" text,
	"reviewed_by" text,
	"reviewed_at" timestamp,
	"published_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "tale_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "tale_comment" (
	"id" serial PRIMARY KEY NOT NULL,
	"tale_id" text NOT NULL,
	"user_id" text NOT NULL,
	"parent_id" integer,
	"body" text NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tale_deal" (
	"id" text PRIMARY KEY NOT NULL,
	"tale_id" text NOT NULL,
	"user_id" text NOT NULL,
	"status" text DEFAULT 'offered' NOT NULL,
	"option_cents" integer NOT NULL,
	"share_pct" real NOT NULL,
	"option_months" integer NOT NULL,
	"reversion_months" integer NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"contract_version" text NOT NULL,
	"signed_name" text,
	"signed_at" timestamp,
	"offered_by" text,
	"offered_at" timestamp DEFAULT now() NOT NULL,
	"respond_by" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tale_earning" (
	"id" serial PRIMARY KEY NOT NULL,
	"deal_id" text NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"period" text DEFAULT '' NOT NULL,
	"revenue_cents" integer DEFAULT 0 NOT NULL,
	"amount_cents" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"reference" text,
	"paid_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tale_read" (
	"tale_id" text NOT NULL,
	"visitor" text NOT NULL,
	"day" text NOT NULL,
	"depth" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "tale_read_tale_id_visitor_day_pk" PRIMARY KEY("tale_id","visitor","day")
);
--> statement-breakpoint
CREATE TABLE "tale_report" (
	"id" serial PRIMARY KEY NOT NULL,
	"tale_id" text NOT NULL,
	"comment_id" integer,
	"user_id" text NOT NULL,
	"reason" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tale_save" (
	"tale_id" text NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "tale_save_tale_id_user_id_pk" PRIMARY KEY("tale_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "tale_settings" (
	"id" text PRIMARY KEY DEFAULT 'default' NOT NULL,
	"open" boolean DEFAULT true NOT NULL,
	"auto_publish_trusted" boolean DEFAULT false NOT NULL,
	"report_threshold" integer DEFAULT 3 NOT NULL,
	"option_cents" integer DEFAULT 0 NOT NULL,
	"share_pct" real DEFAULT 10 NOT NULL,
	"option_months" integer DEFAULT 12 NOT NULL,
	"reversion_months" integer DEFAULT 18 NOT NULL,
	"respond_days" integer DEFAULT 30 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tale_upvote" (
	"tale_id" text NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "tale_upvote_tale_id_user_id_pk" PRIMARY KEY("tale_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "profile" ADD CONSTRAINT "profile_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tale" ADD CONSTRAINT "tale_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tale" ADD CONSTRAINT "tale_series_id_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."series"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tale_comment" ADD CONSTRAINT "tale_comment_tale_id_tale_id_fk" FOREIGN KEY ("tale_id") REFERENCES "public"."tale"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tale_comment" ADD CONSTRAINT "tale_comment_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tale_deal" ADD CONSTRAINT "tale_deal_tale_id_tale_id_fk" FOREIGN KEY ("tale_id") REFERENCES "public"."tale"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tale_deal" ADD CONSTRAINT "tale_deal_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tale_earning" ADD CONSTRAINT "tale_earning_deal_id_tale_deal_id_fk" FOREIGN KEY ("deal_id") REFERENCES "public"."tale_deal"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tale_earning" ADD CONSTRAINT "tale_earning_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tale_read" ADD CONSTRAINT "tale_read_tale_id_tale_id_fk" FOREIGN KEY ("tale_id") REFERENCES "public"."tale"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tale_report" ADD CONSTRAINT "tale_report_tale_id_tale_id_fk" FOREIGN KEY ("tale_id") REFERENCES "public"."tale"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tale_report" ADD CONSTRAINT "tale_report_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tale_save" ADD CONSTRAINT "tale_save_tale_id_tale_id_fk" FOREIGN KEY ("tale_id") REFERENCES "public"."tale"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tale_save" ADD CONSTRAINT "tale_save_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tale_upvote" ADD CONSTRAINT "tale_upvote_tale_id_tale_id_fk" FOREIGN KEY ("tale_id") REFERENCES "public"."tale"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tale_upvote" ADD CONSTRAINT "tale_upvote_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tale_status_idx" ON "tale" USING btree ("status","published_at");--> statement-breakpoint
CREATE INDEX "tale_user_idx" ON "tale" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "tale_comment_idx" ON "tale_comment" USING btree ("tale_id","created_at");--> statement-breakpoint
INSERT INTO "tale_settings" ("id") VALUES ('default') ON CONFLICT DO NOTHING;
