import type { Cut, Finding } from "../cut";
import type { Direction, Lighting, Palette } from "../direction";
import type { Recipe } from "../recipe";
import { boolean, doublePrecision, index, integer, jsonb, pgSchema, primaryKey, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

/** Everything lives in its own Postgres schema, apart from the public Flimza site. */
export const studio = pgSchema("studio");
const at = (name: string) => timestamp(name, { withTimezone: true });

export const owner = studio.table("owner", {
  id: text("id").primaryKey(), // always "owner": the studio has one user
  passwordHash: text("password_hash").notNull(),
  createdAt: at("created_at").notNull().defaultNow(),
});

export const session = studio.table("session", {
  tokenHash: text("token_hash").primaryKey(),
  expiresAt: at("expires_at").notNull(),
});

export const attempt = studio.table("attempt", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  resetAt: at("reset_at").notNull(),
});

export const setting = studio.table("setting", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

export const connection = studio.table("connection", {
  provider: text("provider").primaryKey(),
  cipher: text("cipher").notNull(),
  hint: text("hint").notNull(),
  status: text("status").notNull().default("untested"), // untested | ok | failed
  message: text("message").notNull().default(""),
  checkedAt: at("checked_at"),
});

export const series = studio.table("series", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  motto: text("motto").notNull().default(""),
  logline: text("logline").notNull().default(""),
  story: text("story").notNull().default(""),
  style: text("style").notNull().default(""), // one fixed line added to every shot
  rules: text("rules").notNull().default(""),
  direction: jsonb("direction").$type<Direction>().notNull().default({}), // the look every scene starts from
  createdAt: at("created_at").notNull().defaultNow(),
});

export const season = studio.table(
  "season",
  {
    id: text("id").primaryKey(),
    seriesId: text("series_id").notNull().references(() => series.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    title: text("title").notNull(),
    tagline: text("tagline").notNull().default(""),
    summary: text("summary").notNull().default(""),
    twist: text("twist").notNull().default(""),
    planned: integer("planned").notNull().default(60),
    site: text("site"), // the series on Flimza its episodes are sent to
    reading: jsonb("reading").$type<Reading & { at: string }>(), // what the writing team says about the whole plan
  },
  (t) => [uniqueIndex("season_number_idx").on(t.seriesId, t.number)],
);

export const episode = studio.table(
  "episode",
  {
    id: text("id").primaryKey(),
    seasonId: text("season_id").notNull().references(() => season.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    title: text("title").notNull(),
    hook: text("hook").notNull().default(""),
    outline: text("outline").notNull().default(""),
    cliffhanger: text("cliffhanger").notNull().default(""),
  },
  (t) => [uniqueIndex("episode_number_idx").on(t.seasonId, t.number)],
);

/** A person or a place that must look the same in every shot. */
export const asset = studio.table(
  "asset",
  {
    id: text("id").primaryKey(),
    seriesId: text("series_id").notNull().references(() => series.id, { onDelete: "cascade" }),
    type: text("type").$type<"character" | "location">().notNull(),
    name: text("name").notNull(),
    role: text("role").notNull().default(""),
    look: text("look").notNull().default(""),
    lighting: text("lighting").notNull().default(""), // locations
    voice: text("voice").notNull().default(""), // characters
    voiceKey: text("voice_key"), // voice sample file
    voiceModel: text("voice_model"), // the same voice at Fish Audio, made from the sample
    recipe: jsonb("recipe").$type<Partial<Recipe>>(), // locations: what Blender builds for it
    lockedAt: at("locked_at"),
    face: jsonb("face").$type<number[]>(), // the locked face, as numbers
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [index("asset_series_idx").on(t.seriesId, t.type)],
);

export const assetImage = studio.table(
  "asset_image",
  {
    id: text("id").primaryKey(),
    assetId: text("asset_id").notNull().references(() => asset.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    fileKey: text("file_key").notNull(),
    face: jsonb("face").$type<number[]>(),
    match: doublePrecision("match"), // similarity to the front picture, null when not comparable
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [index("asset_image_idx").on(t.assetId)],
);

export const episodeCast = studio.table(
  "episode_cast",
  {
    episodeId: text("episode_id").notNull().references(() => episode.id, { onDelete: "cascade" }),
    assetId: text("asset_id").notNull().references(() => asset.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.episodeId, t.assetId] })],
);

export type LineKind = "action" | "dialogue" | "performance" | "lighting" | "camera";
export type ScriptLine = { kind: LineKind; text: string; characterId?: string };

export const scene = studio.table(
  "scene",
  {
    id: text("id").primaryKey(),
    episodeId: text("episode_id").notNull().references(() => episode.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    title: text("title").notNull().default(""),
    locationId: text("location_id").references(() => asset.id, { onDelete: "set null" }),
    time: text("time").notNull().default("Night"),
    lines: jsonb("lines").$type<ScriptLine[]>().notNull().default([]),
    direction: jsonb("direction").$type<Direction>().notNull().default({}),
  },
  (t) => [index("scene_episode_idx").on(t.episodeId, t.number)],
);

/** A group of shots sent to production together: a scene, a model test, or a free shot from Create. */
/** One reader's opinion. `scene` is the episode number when a whole season was read. */
export type ReadingNote = { scene: number | null; problem: string; fix: string; must: boolean };
export type Reading = { score: number; verdict: string; notes: ReadingNote[]; facts?: string[] };
export type Reader = "twist" | "continuity" | "critic";
export type Readings = Partial<Record<Reader, Reading>>;
/** Everything the writing team or an import can change in an episode. */
export type Version = { title: string; hook: string; outline: string; cliffhanger: string; scenes: { title: string; locationId: string | null; time: string; lines: ScriptLine[] }[] };

/** The writing team's work on one episode. */
export const review = studio.table("review", {
  episodeId: text("episode_id").primaryKey().references(() => episode.id, { onDelete: "cascade" }),
  state: text("state").$type<"working" | "done" | "failed" | "stopped">().notNull(),
  mode: text("mode").$type<"improve" | "read">().notNull(),
  step: text("step").$type<"write" | "read">().notNull(),
  round: integer("round").notNull().default(1), // how many versions exist
  draft: jsonb("draft").$type<Version>(), // the version being worked on
  readings: jsonb("readings").$type<Readings>().notNull().default({}), // what the readers said about it so far
  first: jsonb("first").$type<Readings>(), // about the script the team was given
  best: jsonb("best").$type<{ version: Version; readings: Readings; round: number }>(),
  using: text("using").$type<"first" | "best">().notNull().default("first"), // which of the two the episode has now
  before: jsonb("before").$type<Version>(), // the replaced version, to go back to
  swappedAt: at("swapped_at"),
  tries: integer("tries").notNull().default(0),
  note: text("note").notNull().default(""),
  queuedAt: at("queued_at").notNull().defaultNow(),
  nextAt: at("next_at").notNull().defaultNow(),
  lockedUntil: at("locked_until"),
});

export const batch = studio.table("batch", {
  id: text("id").primaryKey(),
  kind: text("kind").$type<"scene" | "test" | "free">().notNull(),
  title: text("title").notNull(),
  sceneId: text("scene_id").references(() => scene.id, { onDelete: "set null" }),
  createdAt: at("created_at").notNull().defaultNow(),
});

export type ShotStatus = "waiting" | "sending" | "rendering" | "checking" | "done" | "needs_you" | "failed" | "stopped";

/** A picture added to one shot, and what the model should take from it. */
export type ShotPicture = { fileKey: string; name: string; use: "start" | "look" | "object" | "place" | "pose" };

/** A picture of an earlier shot of the scene that went with this one. */
export type Earlier = { shot: number; fileKey: string; sameCamera: boolean };

export const shot = studio.table(
  "shot",
  {
    id: text("id").primaryKey(),
    batchId: text("batch_id").notNull().references(() => batch.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    prompt: text("prompt").notNull(),
    model: text("model").notNull(),
    seconds: integer("seconds").notNull(),
    ratio: text("ratio").notNull().default("9:16"),
    assetIds: jsonb("asset_ids").$type<string[]>().notNull().default([]),
    seriesId: text("series_id"), // whose picture style it follows, when it has no characters
    direction: jsonb("direction").$type<Direction>().notNull().default({}), // series, scene and shot choices together
    recipe: jsonb("recipe").$type<Recipe>(), // what Blender builds, for shots it makes
    pictures: jsonb("pictures").$type<ShotPicture[]>().notNull().default([]),
    remember: boolean("remember").notNull().default(false), // match the earlier shots of the scene
    earlier: jsonb("earlier").$type<Earlier[]>().notNull().default([]), // what the last try was matched to
    status: text("status").$type<ShotStatus>().notNull().default("waiting"),
    note: text("note").notNull().default(""), // why it waits, failed or needs a look
    paused: boolean("paused").notNull().default(false),
    tries: integer("tries").notNull().default(0),
    maxTries: integer("max_tries").notNull().default(3),
    takeId: text("take_id"), // the take in use
    nextAt: at("next_at").notNull().defaultNow(),
    lockedUntil: at("locked_until"),
    createdAt: at("created_at").notNull().defaultNow(),
    finishedAt: at("finished_at"),
  },
  (t) => [index("shot_queue_idx").on(t.status, t.nextAt), index("shot_batch_idx").on(t.batchId, t.number)],
);

/** One attempt at a shot. */
export const take = studio.table(
  "take",
  {
    id: text("id").primaryKey(),
    shotId: text("shot_id").notNull().references(() => shot.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    model: text("model").notNull(),
    jobId: text("job_id"),
    status: text("status").notNull().default("sending"), // sending | rendering | checking | good | face_mismatch | failed | unknown
    progress: integer("progress"),
    usd: doublePrecision("usd").notNull().default(0),
    videoKey: text("video_key"),
    sharpKey: text("sharp_key"), // the sharpened clip, used in finished episodes
    posterKey: text("poster_key"),
    faceScore: doublePrecision("face_score"),
    faces: jsonb("faces").$type<{ assetId: string; name: string; score: number | null }[]>().notNull().default([]),
    error: text("error").notNull().default(""),
    liked: boolean("liked").notNull().default(false),
    startedAt: at("started_at").notNull().defaultNow(),
    finishedAt: at("finished_at"),
  },
  (t) => [index("take_shot_idx").on(t.shotId), index("take_started_idx").on(t.startedAt)],
);

/** Pictures in the library that belong to no character: uploads, made pictures, and frames taken from clips. */
export const picture = studio.table(
  "picture",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    source: text("source").$type<"upload" | "made" | "frame">().notNull(),
    fileKey: text("file_key").notNull(),
    faceScore: doublePrecision("face_score"), // made pictures of locked characters
    liked: boolean("liked").notNull().default(false),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [index("picture_created_idx").on(t.createdAt)],
);

/** Your own colour palettes and light setups. */
export const preset = studio.table("preset", {
  id: text("id").primaryKey(),
  kind: text("kind").$type<"palette" | "lighting">().notNull(),
  value: jsonb("value").$type<Palette | Lighting>().notNull(),
  createdAt: at("created_at").notNull().defaultNow(),
});

export type FinishedEpisode = { fileKey: string; webKey?: string; posterKey?: string; at: string; seconds: number; loudness: number | null; findings: Finding[] };

/** The edit of an episode and its latest finished file. */
export const cut = studio.table("cut", {
  episodeId: text("episode_id").primaryKey().references(() => episode.id, { onDelete: "cascade" }),
  edit: jsonb("edit").$type<Cut>().notNull(),
  state: text("state").$type<"idle" | "working" | "failed">().notNull().default("idle"),
  progress: integer("progress").notNull().default(0),
  note: text("note").notNull().default(""),
  finished: jsonb("finished").$type<FinishedEpisode>(),
  beatAt: at("beat_at"), // last sign of life while a file is being made
  sent: jsonb("sent").$type<{ at: string; fileKey: string; review: string; languages: string[] }>(), // the draft in Theater Suite
});

/** Every amount the studio spends, at list price. */
export const spend = studio.table(
  "spend",
  {
    id: text("id").primaryKey(),
    at: at("at").notNull().defaultNow(),
    provider: text("provider").notNull(),
    kind: text("kind").notNull(), // video | picture | writing
    takeId: text("take_id"),
    usd: doublePrecision("usd").notNull(),
  },
  (t) => [index("spend_at_idx").on(t.at)],
);

export const gpuSample = studio.table(
  "gpu_sample",
  {
    id: text("id").primaryKey(),
    at: at("at").notNull().defaultNow(),
    server: text("server").notNull(),
    gpu: text("gpu").notNull(),
    util: doublePrecision("util").notNull(),
    memory: doublePrecision("memory").notNull(),
  },
  (t) => [index("gpu_sample_idx").on(t.gpu, t.at)],
);

export type SoundUse = "theme" | "place" | "effect" | "music";
/** Sounds that can be used again: a theme per character or place, the steady sound of a place, effects. */
export const sound = studio.table(
  "sound",
  {
    id: text("id").primaryKey(),
    use: text("use").$type<SoundUse>().notNull(),
    seriesId: text("series_id").references(() => series.id, { onDelete: "cascade" }),
    assetId: text("asset_id").references(() => asset.id, { onDelete: "cascade" }), // whose theme, or which place
    name: text("name").notNull(),
    prompt: text("prompt").notNull(),
    fileKey: text("file_key").notNull(),
    length: doublePrecision("length").notNull(),
    beats: jsonb("beats").$type<number[]>().notNull().default([]),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [index("sound_use_idx").on(t.use, t.createdAt)],
);

export type WorkInput =
  | { kind: "sound"; use: SoundUse; prompt: string; seconds: number; name: string; seriesId: string | null; assetId: string | null }
  | { kind: "voice"; takeId: string }
  | { kind: "sharpen"; takeId: string };
/** Sounds, voices and sharpening being made at a service. */
export const work = studio.table(
  "work",
  {
    id: text("id").primaryKey(),
    kind: text("kind").$type<WorkInput["kind"]>().notNull(),
    title: text("title").notNull(),
    input: jsonb("input").$type<WorkInput>().notNull(),
    state: text("state").$type<"waiting" | "sending" | "working" | "done" | "failed">().notNull().default("waiting"),
    jobId: text("job_id"),
    fileKey: text("file_key"), // a voice track on its way to the lip-sync
    usd: doublePrecision("usd").notNull().default(0),
    note: text("note").notNull().default(""),
    nextAt: at("next_at").notNull().defaultNow(),
    lockedUntil: at("locked_until"),
    createdAt: at("created_at").notNull().defaultNow(),
    finishedAt: at("finished_at"),
  },
  (t) => [index("work_state_idx").on(t.state, t.nextAt)],
);

/** Subtitles in another language. Kept by the original words, so moving a clip does not lose them. */
export const translation = studio.table(
  "translation",
  {
    episodeId: text("episode_id").notNull().references(() => episode.id, { onDelete: "cascade" }),
    lang: text("lang").notNull(),
    words: jsonb("words").$type<Record<string, string>>().notNull(),
    at: at("at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.episodeId, t.lang] })],
);

export type PilotStep = "film" | "wait" | "cut" | "sound" | "sharpen" | "make" | "languages" | "send";
export type PilotPlan = { model: string; budget: number; sound: boolean; sharpen: boolean; languages: boolean; send: boolean; opening: boolean };
/** Autopilot: takes an episode from its script to a finished file, inside a budget. */
export const pilot = studio.table("pilot", {
  episodeId: text("episode_id").primaryKey().references(() => episode.id, { onDelete: "cascade" }),
  state: text("state").$type<"waiting" | "working" | "needs_you" | "done" | "stopped">().notNull().default("waiting"),
  step: text("step").$type<PilotStep>().notNull().default("film"),
  plan: jsonb("plan").$type<PilotPlan>().notNull(),
  spent: doublePrecision("spent").notNull().default(0),
  note: text("note").notNull().default(""),
  queuedAt: at("queued_at").notNull().defaultNow(),
  startedAt: at("started_at"),
  nextAt: at("next_at").notNull().defaultNow(),
  lockedUntil: at("locked_until"),
});
