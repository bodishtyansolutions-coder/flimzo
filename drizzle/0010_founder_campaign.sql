CREATE TABLE "campaign_send" (
	"user_id" text NOT NULL,
	"key" text NOT NULL,
	"sent_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "campaign_send_user_id_key_pk" PRIMARY KEY("user_id","key")
);
--> statement-breakpoint
ALTER TABLE "user_prefs" ADD COLUMN "email_founder" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "campaign_send" ADD CONSTRAINT "campaign_send_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaign_send_time_idx" ON "campaign_send" USING btree ("user_id","sent_at");--> statement-breakpoint
ALTER TABLE "campaign_send" ENABLE ROW LEVEL SECURITY;
