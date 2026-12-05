import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { getDb, schema as s } from "./db";
import { comingSoon, listSeries, releasedEp, topTen, type SeriesCard } from "./catalog";
import type { Story, StoryFrame } from "@/components/stories/types";

/**
 * Today's stories. A new edition is made every day at 00:00 UTC from the live catalog:
 * the newest series, the day's number one, a clip, a poll, a quiz, what's coming, a mood of the day...
 * The same day always gives the same edition (seeded by the date), so every visitor sees one set,
 * and tomorrow's set is different without anyone touching it.
 */
/** How many stories an edition holds. */
const MAX = 20;

export async function dailyStories(now = new Date()): Promise<Story[]> {
  const day = now.toISOString().slice(0, 10);
  const rand = rng(hash(day));
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const shuffle = <T,>(xs: T[]) => xs.map((x) => [rand(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

  const all = (await listSeries()).filter((x) => x.episodeCount > 0);
  if (!all.length) return [];
  const top = (await topTen()).filter((x) => x.episodeCount > 0);
  const soon = await comingSoon();
  const db = await getDb();

  // first episode of each series, for clips
  const firsts = await db
    .select({ seriesId: s.episode.seriesId, video: s.episode.videoUrl, title: s.episode.title, sec: s.episode.durationSec })
    .from(s.episode)
    .where(and(eq(s.episode.number, 1), releasedEp(), inArray(s.episode.seriesId, all.map((x) => x.id))));
  const clipOf = new Map(firsts.map((f) => [f.seriesId, f]));
  // the newest released episode overall
  const [latestEp] = await db
    .select({ seriesId: s.episode.seriesId, number: s.episode.number, title: s.episode.title })
    .from(s.episode)
    .where(releasedEp())
    .orderBy(desc(sql`coalesce(${s.episode.releaseAt}, ${s.episode.createdAt})`), desc(s.episode.number))
    .limit(1);

  const used = new Set<string>();
  // prefer a series not shown yet today, so the row has variety
  const fresh = (xs: SeriesCard[]) => {
    const pool = xs.filter((x) => !used.has(x.id));
    const x = pool.length ? pick(pool) : pick(xs);
    used.add(x.id);
    return x;
  };
  const take = (x: SeriesCard) => (used.add(x.id), x);
  const watch = (x: SeriesCard) => ({ label: `Watch episode 1 free`, href: `/watch/${x.slug}/1` });
  const clip = (x: SeriesCard, eyebrow: string): StoryFrame | null => {
    const c = clipOf.get(x.id);
    return c ? { kind: "clip", video: c.video, poster: x.poster, eyebrow, title: x.title, maxSec: Math.min(15, c.sec || 15) } : null;
  };
  const stories: Omit<Story, "postedAt">[] = [];
  const add = (st: Omit<Story, "postedAt" | "frames"> & { frames: (StoryFrame | null)[] }) => {
    const frames = st.frames.filter(Boolean) as StoryFrame[];
    if (frames.length) stories.push({ ...st, frames });
  };

  // 1. Just added
  const newest = take([...all].sort((a, b) => +b.createdAt - +a.createdAt)[0]);
  add({
    id: `${day}-new`, label: "Just added", cover: newest.poster, accent: newest.accent, cta: watch(newest),
    frames: [
      { kind: "art", image: newest.poster, eyebrow: "Just added", title: newest.title, text: newest.tagline },
      clip(newest, "First look"),
      { kind: "art", image: newest.backdrop || newest.poster, eyebrow: `${newest.freeEpisodes} free episodes`, title: "Start tonight", text: newest.synopsis.slice(0, 160) },
    ],
  });

  // 2. Number one today
  const one = top.find((x) => !used.has(x.id)) ?? top[0];
  if (one) {
    take(one);
    add({
      id: `${day}-top-${one.id}`, label: "No. 1 today", cover: one.poster, accent: one.accent, cta: watch(one),
      frames: [{ kind: "art", image: one.poster, eyebrow: "Most watched today", big: "No.1", title: one.title, text: one.tagline }, clip(one, "Why everyone's watching")],
    });
  }

  // 3. Poll
  const pollSeries = (n: number) => {
    const x = fresh(all);
    const q = POLLS[x.genres.find((g) => POLLS[g]) ?? "default"];
    const [question, options] = q[(hash(day) + n) % q.length];
    add({
      id: `${day}-poll${n}-${x.id}`, label: "You decide", cover: x.backdrop || x.poster, accent: x.accent, cta: watch(x),
      frames: [{ kind: "poll", pollId: `${day}-${n}-${x.id}`, image: x.poster, eyebrow: x.title, question, options, counts: [0, 0], mine: null }],
    });
  };
  pollSeries(1);

  // 4. Clip of the day
  const clipSeries = all.filter((x) => clipOf.has(x.id));
  if (clipSeries.length) {
    const x = fresh(clipSeries);
    add({ id: `${day}-clip-${x.id}`, label: "15 seconds", cover: x.poster, accent: x.accent, cta: watch(x), frames: [clip(x, "15 seconds of")] });
  }

  // 5. Guess the series
  if (all.length >= 3) {
    const x = fresh(all);
    const others = shuffle(all.filter((o) => o.id !== x.id)).slice(0, 2);
    const options = shuffle([x, ...others]);
    add({
      id: `${day}-quiz-${x.id}`, label: "Guess it", cover: x.backdrop || x.poster, accent: x.accent, cta: { label: `Watch ${x.title}`, href: `/watch/${x.slug}/1` },
      frames: [{ kind: "quiz", image: x.backdrop || x.poster, question: "Which series is this?", options: options.map((o) => o.title), answer: options.indexOf(x) }],
    });
  }

  // 6. Coming soon
  const next = soon.find((x) => x.releaseAt && +x.releaseAt > +now);
  if (next) {
    add({
      id: `${day}-soon-${next.id}`, label: "Coming soon", cover: next.poster, accent: next.accent, cta: { label: "See details", href: `/series/${next.slug}` },
      frames: [
        { kind: "countdown", image: next.poster, title: next.title, releaseAt: next.releaseAt!.toISOString(), seriesId: next.id },
        { kind: "art", image: next.backdrop || next.poster, eyebrow: "Coming soon", title: next.title, text: next.tagline },
      ],
    });
  }

  // 7. Mood of the day
  const genres = [...new Set(all.flatMap((x) => x.genres))].filter((g) => all.filter((x) => x.genres.includes(g)).length >= 3);
  if (genres.length) {
    const g = pick(genres);
    const list = shuffle(all.filter((x) => x.genres.includes(g))).slice(0, 5);
    add({
      id: `${day}-mood-${g}`, label: `${g} night`, cover: list[0].poster, accent: list[0].accent, cta: { label: `Browse ${g}`, href: `/discover?genre=${encodeURIComponent(g)}` },
      frames: [{ kind: "mood", genre: g, line: MOODS[g] ?? `Tonight is for ${g.toLowerCase()}.`, posters: list.map((x) => x.poster) }],
    });
  }

  // 8. New episode out
  const latestSeries = latestEp ? all.find((x) => x.id === latestEp.seriesId) : null;
  if (latestSeries && latestEp) {
    add({
      id: `${day}-ep-${latestSeries.id}-${latestEp.number}`, label: "New episode", cover: latestSeries.poster, accent: latestSeries.accent,
      cta: { label: `Watch episode ${latestEp.number}`, href: `/watch/${latestSeries.slug}/${latestEp.number}` },
      frames: [{ kind: "art", image: latestSeries.backdrop || latestSeries.poster, eyebrow: `Episode ${latestEp.number} is out`, title: latestSeries.title, text: latestEp.title }],
    });
  }

  // 9. Line of the day
  const withLine = all.filter((x) => x.tagline);
  if (withLine.length) {
    const x = fresh(withLine);
    add({ id: `${day}-quote-${x.id}`, label: "Line of the day", cover: x.poster, accent: x.accent, cta: watch(x), frames: [{ kind: "quote", image: x.backdrop || x.poster, quote: x.tagline, title: x.title }] });
  }

  // 10. Hidden gem
  const quiet = [...all].sort((a, b) => a.views - b.views).slice(0, Math.max(3, Math.ceil(all.length / 3)));
  const gem = fresh(quiet);
  add({
    id: `${day}-gem-${gem.id}`, label: "Hidden gem", cover: gem.poster, accent: gem.accent, cta: watch(gem),
    frames: [{ kind: "art", image: gem.poster, eyebrow: "Hidden gem", title: gem.title, text: gem.tagline || gem.synopsis.slice(0, 140) }, clip(gem, "Press play")],
  });

  // ── second round, so the row fills even very wide screens ──
  // 11. This week's top 3
  if (top.length >= 3) {
    const three = top.slice(0, 3);
    add({
      id: `${day}-top3`, label: "Top 3 this week", cover: three[1].poster, accent: three[0].accent, cta: { label: "See the Top 10", href: "/discover?sort=popular" },
      frames: three.map((x, k) => ({ kind: "art", image: x.poster, eyebrow: "This week's top 3", big: `#${k + 1}`, title: x.title, text: x.tagline }) as StoryFrame),
    });
  }
  // 12. Second poll
  pollSeries(2);
  // 13. Another clip
  if (clipSeries.length) {
    const x = fresh(clipSeries);
    add({ id: `${day}-clip2-${x.id}`, label: "Press play", cover: x.backdrop || x.poster, accent: x.accent, cta: watch(x), frames: [clip(x, "Don't blink")] });
  }
  // 14. Free tonight
  const generous = [...all].sort((a, b) => b.freeEpisodes - a.freeEpisodes);
  const free = fresh(generous.slice(0, Math.max(3, Math.ceil(all.length / 2))));
  add({
    id: `${day}-free-${free.id}`, label: "Free tonight", cover: free.poster, accent: free.accent, cta: watch(free),
    frames: [{ kind: "art", image: free.poster, eyebrow: "No card, no coins", big: String(free.freeEpisodes), title: `free episodes of ${free.title}`, text: free.tagline }],
  });
  // 15. Second quiz
  if (all.length >= 3) {
    const x = fresh(all);
    const others = shuffle(all.filter((o) => o.id !== x.id)).slice(0, 2);
    const options = shuffle([x, ...others]);
    add({
      id: `${day}-quiz2-${x.id}`, label: "Name that show", cover: x.poster, accent: x.accent, cta: { label: `Watch ${x.title}`, href: `/watch/${x.slug}/1` },
      frames: [{ kind: "quiz", image: x.poster, question: "One frame. Which series?", options: options.map((o) => o.title), answer: options.indexOf(x) }],
    });
  }
  // 16. Second mood
  const otherGenres = genres.filter((g) => !stories.some((st) => st.id === `${day}-mood-${g}`));
  if (otherGenres.length) {
    const g = pick(otherGenres);
    const list = shuffle(all.filter((x) => x.genres.includes(g))).slice(0, 5);
    add({
      id: `${day}-mood-${g}`, label: `${g} night`, cover: list[0].poster, accent: list[0].accent, cta: { label: `Browse ${g}`, href: `/discover?genre=${encodeURIComponent(g)}` },
      frames: [{ kind: "mood", genre: g, line: MOODS[g] ?? `Tonight is for ${g.toLowerCase()}.`, posters: list.map((x) => x.poster) }],
    });
  }
  // 17. Second line of the day
  if (withLine.length) {
    const x = fresh(withLine);
    add({ id: `${day}-quote2-${x.id}`, label: "They said it", cover: x.backdrop || x.poster, accent: x.accent, cta: watch(x), frames: [{ kind: "quote", image: x.poster, quote: x.tagline, title: x.title }] });
  }
  // 18. The story so far
  const plot = fresh(all.filter((x) => x.synopsis.length > 40).length ? all.filter((x) => x.synopsis.length > 40) : all);
  add({
    id: `${day}-plot-${plot.id}`, label: "The story", cover: plot.poster, accent: plot.accent, cta: watch(plot),
    frames: [
      { kind: "art", image: plot.backdrop || plot.poster, eyebrow: "The story so far", title: plot.title, text: plot.synopsis.slice(0, 200) },
      clip(plot, "Now see it"),
    ],
  });
  // 19-20. Another gem, then more polls if the catalog is small
  const gem2 = fresh(quiet);
  add({ id: `${day}-gem2-${gem2.id}`, label: "Underrated", cover: gem2.poster, accent: gem2.accent, cta: watch(gem2), frames: [{ kind: "art", image: gem2.poster, eyebrow: "Underrated", title: gem2.title, text: gem2.tagline || gem2.synopsis.slice(0, 140) }, clip(gem2, "Give it 15 seconds")] });
  for (let n = 3; stories.length < MAX && n < 9; n++) pollSeries(n);

  // keep each id unique (a tiny catalog can repeat a pick)
  const seenIds = new Set<string>();
  const list = stories.filter((st) => !seenIds.has(st.id) && seenIds.add(st.id)).slice(0, MAX);
  // spread the posting times over the hours of today that have passed
  const start = Date.parse(`${day}T00:00:00.000Z`);
  const span = Math.max(60_000, +now - start - 60_000);
  const times = list.map(() => start + rand() * span).sort((a, b) => b - a);
  return withPolls(list.map((st, i) => ({ ...st, postedAt: new Date(times[i]).toISOString() })));
}

/** Fills in live vote counts and the visitor's own vote. */
async function withPolls(stories: Story[]): Promise<Story[]> {
  const ids = stories.flatMap((st) => st.frames.flatMap((f) => (f.kind === "poll" ? [f.pollId] : [])));
  if (!ids.length) return stories;
  const db = await getDb();
  const rows = await db
    .select({ pollId: s.storyVote.pollId, choice: s.storyVote.choice, n: sql<number>`count(*)::int` })
    .from(s.storyVote)
    .where(inArray(s.storyVote.pollId, ids))
    .groupBy(s.storyVote.pollId, s.storyVote.choice);
  const me = await voterKey(false);
  const mine = me
    ? await db.select({ pollId: s.storyVote.pollId, choice: s.storyVote.choice }).from(s.storyVote).where(and(eq(s.storyVote.voter, me), inArray(s.storyVote.pollId, ids)))
    : [];
  const count = (id: string, c: number) => Number(rows.find((r) => r.pollId === id && r.choice === c)?.n ?? 0);
  return stories.map((st) => ({
    ...st,
    frames: st.frames.map((f) =>
      f.kind === "poll" ? { ...f, counts: [count(f.pollId, 0), count(f.pollId, 1)] as [number, number], mine: mine.find((m) => m.pollId === f.pollId)?.choice ?? null } : f,
    ),
  }));
}

/** Who is voting: the account, or an anonymous browser id kept in a cookie. */
export async function voterKey(create: boolean) {
  const { getViewer } = await import("./session");
  const v = await getViewer();
  if (v) return `u:${v.id}`;
  const jar = await cookies();
  let g = jar.get("flz_guest")?.value;
  if (!g && create) {
    g = crypto.randomUUID();
    jar.set("flz_guest", g, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 365, path: "/" });
  }
  return g ? `g:${g}` : null;
}

export async function pollCounts(pollId: string): Promise<[number, number]> {
  const db = await getDb();
  const rows = await db.select({ choice: s.storyVote.choice, n: sql<number>`count(*)::int` }).from(s.storyVote).where(eq(s.storyVote.pollId, pollId)).groupBy(s.storyVote.choice).orderBy(asc(s.storyVote.choice));
  return [Number(rows.find((r) => r.choice === 0)?.n ?? 0), Number(rows.find((r) => r.choice === 1)?.n ?? 0)];
}

const POLLS: Record<string, [string, [string, string]][]> = {
  Romance: [["Would you give him a second chance?", ["Yes, love wins", "Never"]], ["Rich and cold, or poor and loyal?", ["Rich and cold", "Poor and loyal"]], ["Should she tell him the truth tonight?", ["Tell him", "Keep the secret"]]],
  Thriller: [["Who's really behind it?", ["The best friend", "The family"]], ["Would you open the door?", ["Open it", "Stay hidden"]], ["Trust the stranger?", ["Trust", "Run"]]],
  Fantasy: [["Would you take the crown?", ["Take it", "Walk away"]], ["Fight the curse or use it?", ["Fight it", "Use it"]]],
  Revenge: [["Revenge or forgive?", ["Revenge", "Forgive"]], ["Is she going too far?", ["Not far enough", "Too far"]]],
  Mystery: [["Is she telling the truth?", ["Yes", "She's lying"]], ["Solve it or let it go?", ["Solve it", "Let it go"]]],
  Drama: [["Family first, or follow your heart?", ["Family first", "Heart"]], ["Would you forgive your sister?", ["Forgive", "Never"]]],
  default: [["Binge it tonight?", ["The whole thing", "Just one episode"]], ["Hero or villain?", ["Hero", "Villain"]]],
};

const MOODS: Record<string, string> = {
  Romance: "Hearts are breaking tonight. Pick one and fall.",
  Thriller: "Lights off. Phone close. Don't trust anyone.",
  Fantasy: "Crowns, curses and wolves. Tonight, anything goes.",
  Revenge: "They had it coming. Watch them pay.",
  Mystery: "Every answer opens a door you shouldn't walk through.",
  Drama: "Big feelings, bigger secrets.",
};

function hash(t: string) {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return h >>> 0;
}
function rng(seed: number) {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
