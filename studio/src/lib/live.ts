import "server-only";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "./db";
import { ALL_KEYS, summary } from "./direction";
import { getGpus, type Gpus } from "./gpu";
import { getModel, MODELS } from "./models";
import { dayStart, getLimits, spentToday, type Limits } from "./settings";
import { mediaUrl } from "./storage";

export type LiveShot = {
  id: string;
  number: number;
  batchId: string;
  batch: string;
  status: string;
  paused: boolean;
  note: string;
  model: string;
  seconds: number;
  tries: number;
  maxTries: number;
  progress: number | null;
  runningFor: number | null; // seconds
  usd: number;
  video: string | null;
  poster: string | null;
  still: string | null; // reference picture while there is no clip yet
  faceScore: number | null;
  faces: { name: string; score: number | null }[];
  prompt: string;
  takeId: string | null; // the take shown
  liked: boolean;
  matches: number[]; // earlier shots of the scene it was matched to
  look: string[]; // every choice that is not on Auto
};
export type ModelStats = { model: string; tries: number; good: number; seconds: number | null; usd: number };
export type Live = {
  shots: LiveShot[];
  counts: Record<string, number>;
  today: { done: number; spent: number; seconds: number | null; perShot: number | null };
  models: ModelStats[];
  days: { day: string; usd: number }[];
  limits: Limits;
  gpus: Gpus;
};

export async function getShots(where?: { batchId?: string; kind?: "scene" | "test" | "free" }): Promise<LiveShot[]> {
  const db = await getDb();
  const rows = await db
    .select({ shot: schema.shot, batch: schema.batch })
    .from(schema.shot)
    .innerJoin(schema.batch, eq(schema.batch.id, schema.shot.batchId))
    .where(and(where?.batchId ? eq(schema.batch.id, where.batchId) : undefined, where?.kind ? eq(schema.batch.kind, where.kind) : undefined))
    .orderBy(desc(schema.batch.createdAt), schema.shot.number)
    .limit(120);
  if (!rows.length) return [];
  const takes = await db.select().from(schema.take).where(inArray(schema.take.shotId, rows.map((r) => r.shot.id)));
  const assetIds = [...new Set(rows.flatMap((r) => r.shot.assetIds))];
  const images = assetIds.length ? await db.select().from(schema.assetImage).where(inArray(schema.assetImage.assetId, assetIds)).orderBy(schema.assetImage.createdAt) : [];
  return rows.map(({ shot: s, batch }) => {
    const mine = takes.filter((t) => t.shotId === s.id);
    const t = mine.find((x) => x.id === s.takeId);
    const show = t?.videoKey ? t : undefined;
    const busy = ["sending", "rendering", "checking"].includes(s.status);
    return {
      id: s.id,
      number: s.number,
      batchId: batch.id,
      batch: batch.title,
      status: s.status,
      paused: s.paused,
      note: s.note,
      model: MODELS.find((m) => m.id === s.model)?.name ?? s.model,
      seconds: s.seconds,
      tries: s.tries,
      maxTries: s.maxTries,
      progress: busy ? (t?.progress || null) : null,
      runningFor: busy && t ? Math.max(0, Math.round((Date.now() - t.startedAt.getTime()) / 1000)) : null,
      usd: mine.reduce((n, x) => n + x.usd, 0),
      video: mediaUrl(show?.videoKey),
      poster: mediaUrl(show?.posterKey),
      still: mediaUrl(images.find((i) => i.assetId === s.assetIds[0])?.fileKey),
      faceScore: show?.faceScore ?? null,
      faces: (show?.faces ?? []).map((f) => ({ name: f.name, score: f.score })),
      prompt: s.prompt,
      takeId: show?.id ?? null,
      liked: show?.liked ?? false,
      matches: s.earlier.map((e) => e.shot),
      look: summary(s.direction, ALL_KEYS),
    };
  });
}

export async function getLive(): Promise<Live> {
  const db = await getDb();
  const from = dayStart();
  const week = new Date(from.getTime() - 6 * 864e5);
  const [shots, limits, gpus, spent] = await Promise.all([getShots(), getLimits(), getGpus(), spentToday(db)]);
  const counts = Object.fromEntries((await db.select({ s: schema.shot.status, n: sql<number>`count(*)::int` }).from(schema.shot).groupBy(schema.shot.status)).map((r) => [r.s, Number(r.n)]));
  // practice and Blender clips are left out of every average, because they say nothing about real quality or price
  const real = sql`${schema.take.model} not in ('practice', 'blender')`;
  const length = sql<number | null>`(avg(extract(epoch from ${schema.take.finishedAt} - ${schema.take.startedAt})) filter (where ${schema.take.videoKey} is not null))::float8`;
  const [done] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.shot).where(and(eq(schema.shot.status, "done"), gte(schema.shot.finishedAt, from), sql`${schema.shot.model} not in ('practice', 'blender')`));
  const [avg] = await db.select({ seconds: length, usd: sql<number>`coalesce(sum(${schema.take.usd}), 0)::float8` }).from(schema.take).where(and(gte(schema.take.startedAt, from), real));
  const models = await db
    .select({ model: schema.take.model, tries: sql<number>`count(*)::int`, good: sql<number>`(count(*) filter (where ${schema.take.status} = 'good'))::int`, seconds: length, usd: sql<number>`coalesce(sum(${schema.take.usd}), 0)::float8` })
    .from(schema.take)
    .where(and(gte(schema.take.startedAt, week), real, sql`${schema.take.finishedAt} is not null`))
    .groupBy(schema.take.model);
  const day = sql<string>`to_char(${schema.spend.at} at time zone 'UTC', 'YYYY-MM-DD')`;
  const perDay = await db.select({ day, usd: sql<number>`sum(${schema.spend.usd})::float8` }).from(schema.spend).where(gte(schema.spend.at, week)).groupBy(sql`1`);
  return {
    shots,
    counts,
    limits,
    gpus,
    today: { done: Number(done.n), spent, seconds: avg.seconds === null ? null : Number(avg.seconds), perShot: Number(done.n) ? Number(avg.usd) / Number(done.n) : null },
    models: models.map((m) => ({ model: getName(m.model), tries: Number(m.tries), good: Number(m.good), seconds: m.seconds === null ? null : Number(m.seconds), usd: Number(m.usd) })),
    days: Array.from({ length: 7 }, (_, i) => {
      const d = new Date(week.getTime() + i * 864e5).toISOString().slice(0, 10);
      return { day: d, usd: Number(perDay.find((p) => p.day === d)?.usd ?? 0) };
    }),
  };
}

const getName = (id: string) => {
  try {
    return getModel(id).name;
  } catch {
    return id;
  }
};
