import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  jsonb,
  primaryKey,
  index,
  serial,
  real,
} from "drizzle-orm/pg-core";
import type { SubtitleTrack } from "../languages";

/* ───────────── Auth (Better Auth) ───────────── */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role").notNull().default("viewer"), // viewer | support | admin
  banned: boolean("banned").notNull().default(false),
  country: text("country"),
  referralCode: text("referral_code").unique(),
  referredBy: text("referred_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/* ───────────── Catalog ───────────── */

export type CastMember = { name: string; role: string };

export const series = pgTable("series", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  tagline: text("tagline").notNull().default(""),
  synopsis: text("synopsis").notNull().default(""),
  genres: jsonb("genres").$type<string[]>().notNull().default([]),
  poster: text("poster").notNull(),
  backdrop: text("backdrop").notNull(),
  accent: text("accent").notNull().default("#ff5a5f"),
  trailerUrl: text("trailer_url"),
  freeEpisodes: integer("free_episodes").notNull().default(6),
  coinPrice: integer("coin_price").notNull().default(25),
  status: text("status").notNull().default("published"), // draft | scheduled | coming_soon | published | archived
  featured: boolean("featured").notNull().default(false), // kept in sync with heroOrder != null
  logo: text("logo"), // title treatment, transparent PNG/SVG
  tags: jsonb("tags").$type<string[]>().notNull().default([]),
  heroOrder: integer("hero_order"), // slot in the home/landing hero carousel, null = not in hero
  top10Pin: integer("top10_pin"), // force a rank in Top 10
  boost: integer("boost").notNull().default(0), // 0-100 push in personalised rows
  seoTitle: text("seo_title"),
  seoDescription: text("seo_description"),
  maturity: text("maturity").notNull().default("13+"),
  language: text("language").notNull().default("English"),
  cast: jsonb("cast").$type<CastMember[]>().notNull().default([]),
  releaseAt: timestamp("release_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const episode = pgTable(
  "episode",
  {
    id: text("id").primaryKey(),
    seriesId: text("series_id")
      .notNull()
      .references(() => series.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    title: text("title").notNull(),
    durationSec: integer("duration_sec").notNull().default(90),
    videoUrl: text("video_url").notNull(),
    thumbnail: text("thumbnail"),
    synopsis: text("synopsis").notNull().default(""),
    subtitleUrl: text("subtitle_url"), // replaced by `subtitles` (migration 0011 copied it over)
    subtitles: jsonb("subtitles").$type<SubtitleTrack[]>().notNull().default([]), // one file per language
    status: text("status").notNull().default("published"), // draft | published
    releaseAt: timestamp("release_at"), // hidden from viewers until then
    notified: boolean("notified").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("episode_series_idx").on(t.seriesId, t.number)],
);

/** Curated rows on the home page ("Staff picks", "Billionaire romances"...). */
export const collection = pgTable("collection", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  placement: text("placement").notNull().default("both"), // both | guests | members
  position: integer("position").notNull().default(0),
  visible: boolean("visible").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const collectionItem = pgTable(
  "collection_item",
  {
    collectionId: text("collection_id")
      .notNull()
      .references(() => collection.id, { onDelete: "cascade" }),
    seriesId: text("series_id")
      .notNull()
      .references(() => series.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.collectionId, t.seriesId] })],
);

/** Who changed what in the Theater Suite. */
export const contentLog = pgTable(
  "content_log",
  {
    id: serial("id").primaryKey(),
    seriesId: text("series_id"),
    userId: text("user_id"),
    userName: text("user_name"),
    action: text("action").notNull(),
    detail: text("detail").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("content_log_series_idx").on(t.seriesId, t.createdAt)],
);

/* ───────────── Wallet & commerce ───────────── */

export const wallet = pgTable("wallet", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  paidCoins: integer("paid_coins").notNull().default(0),
  bonusCoins: integer("bonus_coins").notNull().default(0),
  passPlan: text("pass_plan"),
  passUntil: timestamp("pass_until"),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  autoRenew: boolean("auto_renew").notNull().default(true),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const coinTx = pgTable(
  "coin_tx",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    amount: integer("amount").notNull(),
    bucket: text("bucket").notNull(), // paid | bonus
    kind: text("kind").notNull(), // purchase | unlock | checkin | mission | admin | welcome
    note: text("note").notNull().default(""),
    ref: text("ref"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("coin_tx_user_idx").on(t.userId)],
);

export const purchase = pgTable("purchase", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  productId: text("product_id").notNull(),
  amountCents: integer("amount_cents").notNull(),
  currency: text("currency").notNull().default("usd"),
  status: text("status").notNull().default("paid"), // pending | paid | refunded
  provider: text("provider").notNull().default("stripe"), // stripe | test | revenuecat
  providerRef: text("provider_ref"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const unlock = pgTable(
  "unlock",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    episodeId: text("episode_id")
      .notNull()
      .references(() => episode.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.episodeId] })],
);

/* ───────────── Engagement ───────────── */

export const progress = pgTable(
  "progress",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    episodeId: text("episode_id")
      .notNull()
      .references(() => episode.id, { onDelete: "cascade" }),
    seriesId: text("series_id").notNull(),
    positionSec: integer("position_sec").notNull().default(0),
    completed: boolean("completed").notNull().default(false),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.episodeId] })],
);

export const myList = pgTable(
  "my_list",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    seriesId: text("series_id")
      .notNull()
      .references(() => series.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.seriesId] })],
);

export const like = pgTable(
  "episode_like",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    episodeId: text("episode_id")
      .notNull()
      .references(() => episode.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.episodeId] })],
);

export const reminder = pgTable(
  "reminder",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    seriesId: text("series_id")
      .notNull()
      .references(() => series.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.seriesId] })],
);

export const checkin = pgTable(
  "checkin",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    day: text("day").notNull(), // YYYY-MM-DD (UTC)
    streak: integer("streak").notNull(),
    coins: integer("coins").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

export const missionClaim = pgTable(
  "mission_claim",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    missionId: text("mission_id").notNull(),
    day: text("day").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.missionId, t.day] })],
);

/* ───────────── Analytics ───────────── */

export const event = pgTable(
  "event",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id"),
    anonId: text("anon_id"),
    name: text("name").notNull(),
    props: jsonb("props").$type<Record<string, unknown>>().notNull().default({}),
    path: text("path"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("event_name_time_idx").on(t.name, t.createdAt)],
);

/* ───────────── Support ───────────── */

export const conversation = pgTable("support_conversation", {
  id: text("id").primaryKey(),
  userId: text("user_id"),
  guestId: text("guest_id"),
  name: text("name"),
  email: text("email"),
  subject: text("subject").notNull().default("Help chat"),
  channel: text("channel").notNull().default("chat"), // chat | form
  status: text("status").notNull().default("bot"), // bot | waiting | open | resolved
  assignedTo: text("assigned_to"),
  agentUnread: boolean("agent_unread").notNull().default(false),
  lastMessageAt: timestamp("last_message_at").notNull().defaultNow(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const message = pgTable(
  "support_message",
  {
    id: serial("id").primaryKey(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    sender: text("sender").notNull(), // user | bot | agent | system
    authorName: text("author_name"),
    body: text("body").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("support_message_conv_idx").on(t.conversationId, t.id)],
);

/* ───────────── Status page ───────────── */

export const statusComponent = pgTable("status_component", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  status: text("status").notNull().default("operational"), // operational | degraded | partial | major | maintenance
  sortOrder: integer("sort_order").notNull().default(0),
});

export type IncidentUpdate = { at: string; status: string; body: string };

export const incident = pgTable("incident", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  status: text("status").notNull().default("investigating"), // investigating | identified | monitoring | resolved
  impact: text("impact").notNull().default("minor"), // minor | major | critical | maintenance
  componentIds: jsonb("component_ids").$type<string[]>().notNull().default([]),
  updates: jsonb("updates").$type<IncidentUpdate[]>().notNull().default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at"),
});

export const newsletter = pgTable("newsletter", {
  email: text("email").primaryKey(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const rating = pgTable(
  "rating",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    seriesId: text("series_id")
      .notNull()
      .references(() => series.id, { onDelete: "cascade" }),
    value: integer("value").notNull(), // -1 not for me | 1 like | 2 love
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.seriesId] })],
);

export const comment = pgTable(
  "episode_comment",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    episodeId: text("episode_id")
      .notNull()
      .references(() => episode.id, { onDelete: "cascade" }),
    parentId: integer("parent_id"),
    body: text("body").notNull(),
    hidden: boolean("hidden").notNull().default(false),
    reports: integer("reports").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("comment_episode_idx").on(t.episodeId, t.createdAt), index("comment_parent_idx").on(t.parentId)],
);

export const commentLike = pgTable(
  "comment_like",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    commentId: integer("comment_id")
      .notNull()
      .references(() => comment.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.commentId] })],
);

export const commentReport = pgTable(
  "comment_report",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    commentId: integer("comment_id")
      .notNull()
      .references(() => comment.id, { onDelete: "cascade" }),
    reason: text("reason").notNull().default("other"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.commentId] })],
);

/** In-app inbox: new episodes, releases, replies, rewards. */
export const notification = pgTable(
  "notification",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // new_episode | release | reply | coins | system
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    href: text("href"),
    image: text("image"),
    read: boolean("read").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("notification_user_idx").on(t.userId, t.createdAt)],
);

/** Viewer preferences (one row per user). */
export const prefs = pgTable("user_prefs", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  autoplayNext: boolean("autoplay_next").notNull().default(true),
  autoplayPreviews: boolean("autoplay_previews").notNull().default(true),
  subtitles: boolean("subtitles"), // null = never chosen, the browser language decides
  dataSaver: boolean("data_saver").notNull().default(false),
  emailNewEpisodes: boolean("email_new_episodes").notNull().default(true),
  emailOffers: boolean("email_offers").notNull().default(false),
  // the founder's email series (welcome tips, offers, stories, partner invites); one-click unsubscribe turns it off
  emailFounder: boolean("email_founder").notNull().default(true),
  avatar: text("avatar").notNull().default("blue"),
  language: text("language").notNull().default("en"),
  subtitleLanguage: text("subtitle_language").notNull().default("en"),
  maturityLimit: text("maturity_limit").notNull().default("18+"), // 7+ | 13+ | 16+ | 18+
  pinHash: text("pin_hash"),
});

export const searchLog = pgTable(
  "search_log",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id"),
    q: text("q").notNull(),
    results: integer("results").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("search_log_time_idx").on(t.createdAt)],
);

/* ───────────── Affiliate program ───────────── */

export type AffiliateSocials = { tiktok?: string; instagram?: string; youtube?: string; x?: string; facebook?: string; website?: string; other?: string };

/** One partner per user. Created by the application form; the admin approves it in the Affiliate Suite. */
export const affiliate = pgTable(
  "affiliate",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    handle: text("handle").notNull().unique(), // flimza.com/<handle>
    status: text("status").notNull().default("pending"), // pending | approved | rejected | paused
    displayName: text("display_name").notNull(),
    email: text("email").notNull(),
    avatarUrl: text("avatar_url"),
    headline: text("headline").notNull().default(""), // personal note shown on their page
    country: text("country").notNull().default(""),
    phone: text("phone").notNull().default(""),
    whatsapp: text("whatsapp").notNull().default(""), // number, or "none"
    telegram: text("telegram").notNull().default(""), // @username, or "none"
    socials: jsonb("socials").$type<AffiliateSocials>().notNull().default({}),
    audience: text("audience").notNull().default(""), // follower range
    niche: text("niche").notNull().default(""),
    pitch: text("pitch").notNull().default(""), // how they plan to promote Flimza
    payoutMethod: text("payout_method").notNull().default("paypal"), // paypal | wise | other
    payoutEmail: text("payout_email").notNull().default(""),
    rate: integer("rate"), // percent; null = program default
    reviewNote: text("review_note").notNull().default(""),
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at"),
    approvedAt: timestamp("approved_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("affiliate_status_idx").on(t.status)],
);

export const affiliateClick = pgTable(
  "affiliate_click",
  {
    id: serial("id").primaryKey(),
    affiliateId: text("affiliate_id")
      .notNull()
      .references(() => affiliate.id, { onDelete: "cascade" }),
    path: text("path").notNull().default("/"),
    referrer: text("referrer").notNull().default(""),
    visitor: text("visitor").notNull().default(""), // daily hash, never the raw IP
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("affiliate_click_idx").on(t.affiliateId, t.createdAt)],
);

/** A viewer who signed up through a partner. Attribution is for life. */
export const affiliateReferral = pgTable(
  "affiliate_referral",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    affiliateId: text("affiliate_id")
      .notNull()
      .references(() => affiliate.id, { onDelete: "cascade" }),
    trialStartedAt: timestamp("trial_started_at"), // the free first month
    firstPaidAt: timestamp("first_paid_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("affiliate_referral_aff_idx").on(t.affiliateId)],
);

export const affiliatePayout = pgTable("affiliate_payout", {
  id: text("id").primaryKey(),
  affiliateId: text("affiliate_id")
    .notNull()
    .references(() => affiliate.id, { onDelete: "cascade" }),
  amountCents: integer("amount_cents").notNull(),
  method: text("method").notNull().default("paypal"),
  reference: text("reference").notNull().default(""),
  paidBy: text("paid_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/** 50% (or the partner's own rate) of every payment a referred viewer makes. */
export const affiliateCommission = pgTable(
  "affiliate_commission",
  {
    id: text("id").primaryKey(),
    affiliateId: text("affiliate_id")
      .notNull()
      .references(() => affiliate.id, { onDelete: "cascade" }),
    userId: text("user_id"),
    purchaseId: text("purchase_id").notNull().unique(),
    productId: text("product_id").notNull().default(""),
    saleCents: integer("sale_cents").notNull(),
    rate: integer("rate").notNull(),
    amountCents: integer("amount_cents").notNull(),
    status: text("status").notNull().default("pending"), // pending (refund window) | approved | paid | void
    availableAt: timestamp("available_at").notNull(),
    payoutId: text("payout_id"),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("affiliate_commission_aff_idx").on(t.affiliateId, t.status)],
);

/** Program settings, one row ("default"), edited in the Affiliate Suite. */
export const affiliateSettings = pgTable("affiliate_settings", {
  id: text("id").primaryKey().default("default"),
  open: boolean("open").notNull().default(true), // accepting applications
  rate: integer("rate").notNull().default(50),
  cookieDays: integer("cookie_days").notNull().default(60),
  holdDays: integer("hold_days").notNull().default(30),
  minPayoutCents: integer("min_payout_cents").notNull().default(5000),
  trialDays: integer("trial_days").notNull().default(30), // free first month for referred viewers
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/** Votes on the daily story polls. One vote per viewer (signed-in id or anonymous cookie) per poll. */
export const storyVote = pgTable(
  "story_vote",
  {
    pollId: text("poll_id").notNull(),
    voter: text("voter").notNull(),
    choice: integer("choice").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.pollId, t.voter] })],
);

/* ───────── Share Your Story ───────── */

/** Public profile for every account: flimza.com/u/<handle>. */
export const profile = pgTable("profile", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  handle: text("handle").notNull().unique(),
  bio: text("bio").notNull().default(""),
  payoutMethod: text("payout_method").notNull().default("paypal"),
  payoutEmail: text("payout_email").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/** A real-life story shared by a member. status: draft | review | changes | published | rejected | hidden | picked | production | released */
export const tale = pgTable(
  "tale",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull().default(""),
    hook: text("hook").notNull().default(""),
    body: text("body").notNull().default(""),
    themes: jsonb("themes").$type<string[]>().notNull().default([]),
    warnings: jsonb("warnings").$type<string[]>().notNull().default([]),
    anonymous: boolean("anonymous").notNull().default(false),
    penName: text("pen_name").notNull().default(""),
    status: text("status").notNull().default("draft"),
    hiddenFrom: text("hidden_from"),
    reviewNote: text("review_note").notNull().default(""),
    flags: jsonb("flags").$type<string[]>().notNull().default([]),
    featured: boolean("featured").notNull().default(false),
    agreementVersion: text("agreement_version"),
    agreedAt: timestamp("agreed_at"),
    seriesId: text("series_id").references(() => series.id, { onDelete: "set null" }),
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at"),
    publishedAt: timestamp("published_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("tale_status_idx").on(t.status, t.publishedAt), index("tale_user_idx").on(t.userId)],
);

export const taleUpvote = pgTable(
  "tale_upvote",
  {
    taleId: text("tale_id").notNull().references(() => tale.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.taleId, t.userId] })],
);

export const taleSave = pgTable(
  "tale_save",
  {
    taleId: text("tale_id").notNull().references(() => tale.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.taleId, t.userId] })],
);

export const taleComment = pgTable(
  "tale_comment",
  {
    id: serial("id").primaryKey(),
    taleId: text("tale_id").notNull().references(() => tale.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    parentId: integer("parent_id"),
    body: text("body").notNull(),
    hidden: boolean("hidden").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("tale_comment_idx").on(t.taleId, t.createdAt)],
);

/** Reports on a story or one of its comments. status: open | upheld | dismissed */
export const taleReport = pgTable("tale_report", {
  id: serial("id").primaryKey(),
  taleId: text("tale_id").notNull().references(() => tale.id, { onDelete: "cascade" }),
  commentId: integer("comment_id"),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  reason: text("reason").notNull(),
  note: text("note").notNull().default(""),
  status: text("status").notNull().default("open"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/** One row per reader per story per day, with how far they got (0–100). */
export const taleRead = pgTable(
  "tale_read",
  {
    taleId: text("tale_id").notNull().references(() => tale.id, { onDelete: "cascade" }),
    visitor: text("visitor").notNull(),
    day: text("day").notNull(),
    depth: integer("depth").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.taleId, t.visitor, t.day] })],
);

/** Adaptation deal offered to a storyteller. status: offered | signed | declined | withdrawn | expired */
export const taleDeal = pgTable("tale_deal", {
  id: text("id").primaryKey(),
  taleId: text("tale_id").notNull().references(() => tale.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("offered"),
  optionCents: integer("option_cents").notNull(),
  sharePct: real("share_pct").notNull(),
  optionMonths: integer("option_months").notNull(),
  reversionMonths: integer("reversion_months").notNull(),
  note: text("note").notNull().default(""),
  contractVersion: text("contract_version").notNull(),
  signedName: text("signed_name"),
  signedAt: timestamp("signed_at"),
  offeredBy: text("offered_by"),
  offeredAt: timestamp("offered_at").notNull().defaultNow(),
  respondBy: timestamp("respond_by").notNull(),
});

/** Money owed to a storyteller: the option fee, then a share of the series' revenue each month. status: pending | paid */
export const taleEarning = pgTable("tale_earning", {
  id: serial("id").primaryKey(),
  dealId: text("deal_id").notNull().references(() => taleDeal.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(), // option | share
  period: text("period").notNull().default(""), // YYYY-MM for shares
  revenueCents: integer("revenue_cents").notNull().default(0),
  amountCents: integer("amount_cents").notNull(),
  status: text("status").notNull().default("pending"),
  reference: text("reference"),
  paidAt: timestamp("paid_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const taleSettings = pgTable("tale_settings", {
  id: text("id").primaryKey().default("default"),
  open: boolean("open").notNull().default(true),
  autoPublishTrusted: boolean("auto_publish_trusted").notNull().default(false),
  reportThreshold: integer("report_threshold").notNull().default(3),
  optionCents: integer("option_cents").notNull().default(0),
  sharePct: real("share_pct").notNull().default(10),
  optionMonths: integer("option_months").notNull().default(12),
  reversionMonths: integer("reversion_months").notNull().default(18),
  respondDays: integer("respond_days").notNull().default(30),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/** Shared request counters for rate limits (used when the site runs on Supabase / Postgres). */
export const rateLimit = pgTable("rate_limit", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  resetAt: timestamp("reset_at").notNull(),
});

/** One row per campaign email a person received (key = track step), so each step goes out once. */
export const campaignSend = pgTable(
  "campaign_send",
  {
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    sentAt: timestamp("sent_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] }), index("campaign_send_time_idx").on(t.userId, t.sentAt)],
);
