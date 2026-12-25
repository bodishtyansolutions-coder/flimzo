import "server-only";
import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { getKey } from "./connections";
import { cues, EMPTY_CUT, tighten, type Cut } from "./cut";
import { getDb, schema } from "./db";
import type { PilotPlan, PilotStep } from "./db/schema";
import { deliver } from "./deliver";
import { ACTIVE } from "./engine";
import { assemble, claim, finish, getCut, saveCut } from "./finish";
import { sharpPrice } from "./prices";
import { mustBeLocked, planScene, sendScene } from "./produce";
import { makeMissing, soundOf } from "./sounds";
import { translateAll } from "./translate";
import { addWork } from "./work";

type Pilot = typeof schema.pilot.$inferSelect;
const later = (seconds: number) => new Date(Date.now() + seconds * 1000);
const money = (n: number) => `$${n.toFixed(2)}`;
/** Autopilot stops here and asks. It never decides to spend more, and never accepts a doubtful shot. */
class Ask extends Error {}

export async function startPilot(episodeIds: string[], plan: PilotPlan) {
  const db = await getDb();
  const fresh = { state: "waiting" as const, step: "film" as const, plan, spent: 0, note: "", startedAt: null, nextAt: new Date(), lockedUntil: null };
  for (const [i, episodeId] of episodeIds.entries()) {
    const queuedAt = new Date(Date.now() + i); // keeps the order of the episodes
    await db.insert(schema.pilot).values({ episodeId, ...fresh, queuedAt }).onConflictDoUpdate({ target: schema.pilot.episodeId, set: { ...fresh, queuedAt }, setWhere: sql`${schema.pilot.state} <> 'working'` });
  }
}
export async function stopPilot(episodeId?: string) {
  const db = await getDb();
  await db.update(schema.pilot).set({ state: "stopped", note: "Stopped by you" }).where(and(inArray(schema.pilot.state, ["waiting", "working", "needs_you"]), episodeId ? eq(schema.pilot.episodeId, episodeId) : undefined));
  // shots that were not sent yet wait as well; the ones already at a service finish there
  if (episodeId) for (const s of await shotsOf(episodeId)) if (s.status === "waiting") await db.update(schema.shot).set({ paused: true }).where(eq(schema.shot.id, s.id));
}
export async function resumePilot(episodeId: string, budget?: number) {
  const db = await getDb();
  const [p] = await db.select().from(schema.pilot).where(eq(schema.pilot.episodeId, episodeId));
  if (!p || p.state === "working") return;
  await db.update(schema.pilot).set({ state: "waiting", note: "", nextAt: new Date(), plan: { ...p.plan, ...(budget ? { budget } : {}) } }).where(eq(schema.pilot.episodeId, episodeId));
  for (const s of await shotsOf(episodeId)) if (s.paused) await db.update(schema.shot).set({ paused: false }).where(eq(schema.shot.id, s.id));
}

const scenesOf = async (episodeId: string) => (await getDb()).select().from(schema.scene).where(eq(schema.scene.episodeId, episodeId)).orderBy(asc(schema.scene.number));
/** The shots of the newest filming of every scene. */
async function shotsOf(episodeId: string) {
  const db = await getDb();
  const out: (typeof schema.shot.$inferSelect)[] = [];
  for (const s of await scenesOf(episodeId)) {
    const [b] = await db.select().from(schema.batch).where(eq(schema.batch.sceneId, s.id)).orderBy(desc(schema.batch.createdAt)).limit(1);
    if (b) out.push(...(await db.select().from(schema.shot).where(eq(schema.shot.batchId, b.id))));
  }
  return out;
}

/** What the episode has cost since Autopilot began: every try, and every sound or sharpening made meanwhile. */
async function spentOn(p: Pilot) {
  if (!p.startedAt) return 0;
  const db = await getDb();
  const [t] = await db.select({ usd: sql<number>`coalesce(sum(${schema.take.usd}), 0)::float8` }).from(schema.take).innerJoin(schema.shot, eq(schema.shot.id, schema.take.shotId)).innerJoin(schema.batch, eq(schema.batch.id, schema.shot.batchId)).innerJoin(schema.scene, eq(schema.scene.id, schema.batch.sceneId)).where(and(eq(schema.scene.episodeId, p.episodeId), gte(schema.take.startedAt, p.startedAt)));
  const [w] = await db.select({ usd: sql<number>`coalesce(sum(${schema.work.usd}), 0)::float8` }).from(schema.work).where(gte(schema.work.createdAt, p.startedAt));
  return Number(t.usd) + Number(w.usd);
}
function afford(p: Pilot, spent: number, next: number, what: string) {
  if (spent + next > p.plan.budget + 1e-9) throw new Ask(`${what} would cost about ${money(next)}. With ${money(spent)} spent, that is over the ${money(p.plan.budget)} for this episode.`);
}

type Next = { step: PilotStep | "done"; wait?: number; note?: string };
async function failedSince(p: Pilot, kind: "sound" | "sharpen") {
  return (await getDb()).select().from(schema.work).where(and(eq(schema.work.kind, kind), eq(schema.work.state, "failed"), gte(schema.work.createdAt, p.startedAt!)));
}

async function step(p: Pilot, spent: number): Promise<Next> {
  const db = await getDb();
  const cutNow = async (): Promise<Cut> => ({ ...EMPTY_CUT, ...(await getCut(p.episodeId))?.edit });
  switch (p.step) {
    case "film": {
      const scenes = await scenesOf(p.episodeId);
      if (!scenes.length) throw new Ask("The episode has no script yet");
      const o = { model: p.plan.model, remember: true, useBlender: true };
      const plans = [];
      for (const [i, s] of scenes.entries()) {
        const [b] = await db.select({ id: schema.batch.id }).from(schema.batch).where(eq(schema.batch.sceneId, s.id)).limit(1);
        // the hook must come first, so the first scene never opens with a view
        if (!b) plans.push({ id: s.id, o: { ...o, opening: p.plan.opening && i > 0 }, plan: await planScene(s.id, { ...o, opening: p.plan.opening && i > 0 }) });
      }
      await mustBeLocked([...new Set(plans.flatMap(({ plan }) => plan.shots.flatMap(plan.ids)))]).catch((e: Error) => { throw new Ask(e.message); });
      afford(p, spent, plans.reduce((n, x) => n + x.plan.usd, 0), "Filming every shot once");
      for (const x of plans) await sendScene(x.id, x.o);
      return { step: "wait" };
    }
    case "wait": {
      const shots = await shotsOf(p.episodeId);
      const done = shots.filter((s) => s.status === "done").length;
      const active = shots.filter((s) => ACTIVE.includes(s.status));
      if (spent > p.plan.budget) {
        for (const s of active) if (s.status === "waiting") await db.update(schema.shot).set({ paused: true }).where(eq(schema.shot.id, s.id));
        throw new Ask(`${money(spent)} is spent, more than the ${money(p.plan.budget)} for this episode. The remaining shots are paused.`);
      }
      const why = active.find((s) => /switched off|limit of|key in Connections/.test(s.note))?.note;
      if (active.length) return { step: "wait", wait: 8, note: `Filming, ${done} of ${shots.length} shots done${why ? `. ${why}` : ""}` };
      const open = shots.length - done;
      if (open) throw new Ask(`${open} ${open === 1 ? "shot needs" : "shots need"} your look on the Live page`);
      return { step: "cut" };
    }
    case "cut": {
      const before = await getCut(p.episodeId);
      if (!before?.edit.clips.length) {
        const { clips, ratio } = await assemble(p.episodeId);
        await saveCut(p.episodeId, { ...EMPTY_CUT, clips: tighten(clips), ratio });
      }
      return { step: "sound" };
    }
    case "sound": {
      if (!p.plan.sound) return { step: "sharpen" };
      const cut = await cutNow();
      const s = await soundOf(p.episodeId, cut);
      if (s.making) {
        const [held] = await db.select({ note: schema.work.note }).from(schema.work).where(and(eq(schema.work.kind, "sound"), eq(schema.work.state, "waiting"), sql`${schema.work.note} <> ''`)).limit(1);
        return { step: "sound", wait: 6, note: `Making sounds, ${s.ready} of ${s.total} ready${held ? `. ${held.note}` : ""}` };
      }
      const failed = await failedSince(p, "sound");
      if (s.open.length && !failed.length) {
        afford(p, spent, s.usd, "The sounds");
        await makeMissing(p.episodeId, cut);
        return { step: "sound", wait: 6, note: "Making sounds" };
      }
      await saveCut(p.episodeId, { ...cut, sounds: [...cut.sounds.filter((x) => !x.key.startsWith("auto-")), ...s.sounds] });
      return { step: "sharpen" };
    }
    case "sharpen": {
      if (!p.plan.sharpen) return { step: "make" };
      const { clips } = await cutNow();
      const takes = await db.select().from(schema.take).where(inArray(schema.take.id, clips.map((c) => c.takeId)));
      const open = takes.filter((t) => !t.sharpKey && t.model !== "blender" && t.model !== "practice");
      const busy = await db.select().from(schema.work).where(and(eq(schema.work.kind, "sharpen"), inArray(schema.work.state, ["waiting", "sending", "working"])));
      const mine = busy.filter((w) => w.input.kind === "sharpen" && takes.some((t) => t.id === (w.input as { takeId: string }).takeId));
      if (mine.length) return { step: "sharpen", wait: 8, note: `Sharpening, ${takes.length - open.length} of ${takes.length} clips${mine[0].note ? `. ${mine[0].note}` : ""}` };
      if (open.length && !(await failedSince(p, "sharpen")).length) {
        afford(p, spent, open.reduce((n, t) => n + sharpPrice(clips.find((c) => c.takeId === t.id)!.length), 0), "Sharpening");
        for (const t of open) await addWork(clips.find((c) => c.takeId === t.id)!.name, { kind: "sharpen", takeId: t.id });
        return { step: "sharpen", wait: 8 };
      }
      return { step: "make" };
    }
    case "make": {
      await finish(await claim(p.episodeId));
      const row = await getCut(p.episodeId);
      if (row?.state === "failed") throw new Ask(row.note);
      const fix = row?.finished?.findings.filter((f) => f.level === "fix") ?? [];
      if (fix.length) throw new Ask(`The episode is made, but look at this first: ${fix[0].text}`);
      return { step: "languages" };
    }
    case "languages": {
      if (!p.plan.languages || !cues(await cutNow()).length) return { step: "send" }; // a silent episode needs none
      if (!(await getKey("deepseek"))) throw new Ask("Connect DeepSeek to translate the subtitles");
      await translateAll(p.episodeId);
      return { step: "send" };
    }
    case "send":
      if (p.plan.send) await deliver(p.episodeId);
      return { step: "done" };
  }
}

/** Moves the first episode in line one step. One at a time, so the budget and the order stay clear. */
export async function tickPilot() {
  const db = await getDb();
  const due = db.select({ id: schema.pilot.episodeId }).from(schema.pilot)
    .where(sql`(${schema.pilot.state} = 'working' or (${schema.pilot.state} = 'waiting' and not exists (select 1 from ${schema.pilot} as other where other.state = 'working'))) and ${schema.pilot.nextAt} <= now() and (${schema.pilot.lockedUntil} is null or ${schema.pilot.lockedUntil} < now())`)
    .orderBy(asc(schema.pilot.queuedAt)).limit(1).for("update", { skipLocked: true });
  const [p] = await db.update(schema.pilot).set({ state: "working", lockedUntil: sql`now() + interval '40 minutes'`, startedAt: sql`coalesce(${schema.pilot.startedAt}, now())` }).where(inArray(schema.pilot.episodeId, due)).returning();
  if (!p) return 0;
  const mine = and(eq(schema.pilot.episodeId, p.episodeId), eq(schema.pilot.state, "working")); // "stopped" by you wins
  try {
    const spent = await spentOn(p);
    await db.update(schema.pilot).set({ spent }).where(mine);
    const next = await step(p, spent);
    await db.update(schema.pilot).set({ lockedUntil: null, nextAt: later(next.wait ?? 0), note: next.note ?? "", spent: await spentOn(p), ...(next.step === "done" ? { state: "done" as const } : { step: next.step }) }).where(mine);
  } catch (e) {
    if (!(e instanceof Ask)) console.error("autopilot", p.episodeId, e);
    await db.update(schema.pilot).set({ state: "needs_you", lockedUntil: null, note: e instanceof Error ? e.message : "Something went wrong" }).where(mine);
  }
  await db.update(schema.pilot).set({ lockedUntil: null }).where(eq(schema.pilot.episodeId, p.episodeId));
  return 1;
}
