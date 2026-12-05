CREATE TABLE "story_vote" (
	"poll_id" text NOT NULL,
	"voter" text NOT NULL,
	"choice" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "story_vote_poll_id_voter_pk" PRIMARY KEY("poll_id","voter")
);
