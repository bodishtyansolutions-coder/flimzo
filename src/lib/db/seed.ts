import { sql } from "drizzle-orm";
import type { DB } from "./index";
import * as s from "./schema";

const SAMPLE_VIDEOS = [1, 2, 3, 4, 5, 6].map((n) => `/samples/clip-${n}.mp4`);

type SeedSeries = {
  slug: string;
  title: string;
  tagline: string;
  synopsis: string;
  genres: string[];
  accent: string;
  episodes: number;
  featured?: boolean;
  status?: "published" | "coming_soon";
  maturity?: string;
  cast: s.CastMember[];
};

export const CATALOG: SeedSeries[] = [
  {
    slug: "the-last-heir-of-valmont",
    title: "The Last Heir of Valmont",
    tagline: "She was the maid. Now she owns the house.",
    synopsis:
      "When a quiet housekeeper learns she is the secret heir to the Valmont fortune, the family that mocked her will do anything to stop her from claiming it.",
    genres: ["Romance", "Revenge", "Billionaire"],
    accent: "#ff5a5f",
    episodes: 72,
    featured: true,
    cast: [
      { name: "Elena Marsh", role: "Clara Valmont" },
      { name: "Julian Reyes", role: "Adrian Cole" },
      { name: "Margot Lane", role: "Vivienne Valmont" },
    ],
  },
  {
    slug: "midnight-protocol",
    title: "Midnight Protocol",
    tagline: "One hacker. Twelve hours. No second chances.",
    synopsis:
      "A disgraced security analyst has until sunrise to stop a breach that will expose every secret in the city, including her own.",
    genres: ["Thriller", "Mystery"],
    accent: "#22d3ee",
    episodes: 60,
    featured: true,
    cast: [
      { name: "Nadia Okafor", role: "Iris Kane" },
      { name: "Tom Becker", role: "Agent Ruiz" },
    ],
  },
  {
    slug: "crowned-by-the-wolf",
    title: "Crowned by the Wolf",
    tagline: "The pack chose her. The kingdom didn't.",
    synopsis:
      "Rejected by her mate on the night of the full moon, Lyra discovers a bloodline that makes her the most dangerous wolf alive.",
    genres: ["Fantasy", "Werewolf", "Romance"],
    accent: "#a78bfa",
    episodes: 80,
    featured: true,
    maturity: "16+",
    cast: [
      { name: "Sasha Vale", role: "Lyra" },
      { name: "Damon Price", role: "Alpha Kael" },
    ],
  },
  {
    slug: "contract-wife",
    title: "Contract Wife",
    tagline: "A one-year marriage. A lifetime of secrets.",
    synopsis:
      "To save her father's company, Mia signs a marriage contract with the coldest CEO in Manhattan. Neither of them planned on falling.",
    genres: ["Romance", "Billionaire", "Drama"],
    accent: "#f472b6",
    episodes: 66,
    cast: [
      { name: "Mia Chen", role: "Mia Lin" },
      { name: "Ethan Ward", role: "Lucas Sterling" },
    ],
  },
  {
    slug: "second-chance-surgeon",
    title: "Second Chance Surgeon",
    tagline: "She died on his table. She woke up ten years earlier.",
    synopsis:
      "A brilliant surgeon is reborn into her younger self, with one chance to rewrite the night that ruined everything.",
    genres: ["Drama", "Rebirth", "Medical"],
    accent: "#34d399",
    episodes: 58,
    cast: [
      { name: "Grace Holloway", role: "Dr. Ava Stone" },
      { name: "Marcus Lee", role: "Dr. Noah Grant" },
    ],
  },
  {
    slug: "the-mafia-dons-daughter",
    title: "The Mafia Don's Daughter",
    tagline: "Love is the most dangerous family business.",
    synopsis:
      "An undercover detective falls for the one woman he was sent to bring down: the heir to the city's oldest crime family.",
    genres: ["Crime", "Romance", "Thriller"],
    accent: "#fb923c",
    episodes: 70,
    maturity: "16+",
    cast: [
      { name: "Sofia Romano", role: "Gianna Moretti" },
      { name: "Ryan Cross", role: "Det. Luca Hale" },
    ],
  },
  {
    slug: "academy-of-shadows",
    title: "Academy of Shadows",
    tagline: "Every student has a secret. One has a body count.",
    synopsis:
      "At an elite boarding school, a scholarship student starts receiving messages from a classmate who disappeared a year ago.",
    genres: ["Mystery", "Teen", "Thriller"],
    accent: "#60a5fa",
    episodes: 50,
    cast: [
      { name: "Ivy Brooks", role: "June Parker" },
      { name: "Leo Grant", role: "Theo Ashford" },
    ],
  },
  {
    slug: "divorced-and-dangerous",
    title: "Divorced and Dangerous",
    tagline: "He left her with nothing. She came back with everything.",
    synopsis:
      "Three years after a humiliating divorce, Sienna returns as the new owner of her ex-husband's biggest rival.",
    genres: ["Revenge", "Drama", "Romance"],
    accent: "#facc15",
    episodes: 64,
    cast: [
      { name: "Sienna Hart", role: "Sienna Blake" },
      { name: "Owen Pierce", role: "Grant Mercer" },
    ],
  },
  {
    slug: "neon-dynasty",
    title: "Neon Dynasty",
    tagline: "In 2089, love is the last thing you can't buy.",
    synopsis:
      "A courier in a neon megacity is hired to deliver a package that turns out to be the missing heir of a tech empire.",
    genres: ["Sci-Fi", "Action", "Romance"],
    accent: "#e879f9",
    episodes: 55,
    cast: [
      { name: "Kai Tanaka", role: "Ren" },
      { name: "Aria Novak", role: "Seraphine" },
    ],
  },
  {
    slug: "the-ranchers-secret",
    title: "The Rancher's Secret",
    tagline: "Big sky. Bigger lies.",
    synopsis:
      "A city lawyer inherits half a Montana ranch, and the brooding cowboy who owns the other half wants her gone by spring.",
    genres: ["Romance", "Western", "Drama"],
    accent: "#f59e0b",
    episodes: 48,
    cast: [
      { name: "Hannah Wells", role: "Kate Monroe" },
      { name: "Cole Bennett", role: "Wyatt Reed" },
    ],
  },
  {
    slug: "kiss-of-the-vampire-king",
    title: "Kiss of the Vampire King",
    tagline: "Immortal. Untouchable. Hers.",
    synopsis:
      "A night-shift nurse saves a stranger's life, unaware he rules every vampire in the city and has waited 400 years to find her.",
    genres: ["Fantasy", "Vampire", "Romance"],
    accent: "#ef4444",
    episodes: 75,
    maturity: "16+",
    cast: [
      { name: "Rose Calder", role: "Nora Quinn" },
      { name: "Sebastian Voss", role: "King Alaric" },
    ],
  },
  {
    slug: "hidden-genius",
    title: "Hidden Genius",
    tagline: "They called him the janitor. He built the company.",
    synopsis:
      "The overlooked night janitor at a tech giant is secretly its founder, and he is about to find out who is loyal.",
    genres: ["Drama", "Billionaire", "Comedy"],
    accent: "#2dd4bf",
    episodes: 52,
    cast: [
      { name: "Daniel Park", role: "Sam Reed" },
      { name: "Leah Moss", role: "Chloe Hart" },
    ],
  },
  {
    slug: "the-royal-bodyguard",
    title: "The Royal Bodyguard",
    tagline: "Her job is to protect the prince. Not to love him.",
    synopsis:
      "An ex-soldier becomes the bodyguard of Europe's most reckless prince weeks before his coronation.",
    genres: ["Romance", "Action", "Royal"],
    accent: "#818cf8",
    episodes: 60,
    status: "coming_soon",
    cast: [
      { name: "Alex Morgan", role: "Sgt. Jo Carter" },
      { name: "Henry Albright", role: "Prince Felix" },
    ],
  },
  {
    slug: "deadline-at-dawn",
    title: "Deadline at Dawn",
    tagline: "A reporter. A missing senator. One night.",
    synopsis:
      "A rookie journalist uncovers a conspiracy that reaches the White House, and every source she calls ends up dead.",
    genres: ["Thriller", "Political", "Mystery"],
    accent: "#94a3b8",
    episodes: 45,
    status: "coming_soon",
    cast: [
      { name: "Claire Dunn", role: "Maya Ellis" },
      { name: "Victor Hale", role: "Senator Brooks" },
    ],
  },
];

const EP_TITLES = [
  "The Night Everything Changed",
  "A Stranger at the Door",
  "Secrets in the Ballroom",
  "The Contract",
  "No Way Back",
  "The Truth Comes Out",
  "Under His Roof",
  "A Dangerous Game",
  "Breaking Point",
  "The Ring",
  "Betrayal",
  "One Last Chance",
];


export async function seed(db: DB) {
  await seedStatus(db);
  await seedStories(db).catch((e) => console.error("seed stories", e));
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(s.series);
  if (Number(count) > 0) return seedStudio(db);
  // a live database starts empty: the sample catalog only goes in locally, or when SEED_DEMO=1 asks for it
  if (process.env.NODE_ENV === "production" && process.env.SEED_DEMO !== "1") return;

  const now = Date.now();
  for (let i = 0; i < CATALOG.length; i++) {
    const c = CATALOG[i];
    const seriesId = `ser_${c.slug.replace(/-/g, "_").slice(0, 24)}`;
    await db.insert(s.series).values({
      id: seriesId,
      slug: c.slug,
      title: c.title,
      tagline: c.tagline,
      synopsis: c.synopsis,
      genres: c.genres,
      poster: `https://picsum.photos/seed/flimza-${c.slug}/720/1280`,
      backdrop: `https://picsum.photos/seed/flimza-${c.slug}-wide/1920/1080`,
      accent: c.accent,
      trailerUrl: SAMPLE_VIDEOS[i % SAMPLE_VIDEOS.length],
      featured: !!c.featured,
      heroOrder: c.featured ? CATALOG.filter((x, k) => x.featured && k <= i).length : null,
      status: c.status ?? "published",
      maturity: c.maturity ?? "13+",
      cast: c.cast,
      releaseAt:
        c.status === "coming_soon"
          ? new Date(now + (i - 8) * 6 * 86400000)
          : new Date(now - (CATALOG.length - i) * 3 * 86400000),
      createdAt: new Date(now - (CATALOG.length - i) * 3 * 86400000),
    });
    if (c.status === "coming_soon") continue;
    const eps = Array.from({ length: c.episodes }, (_, n) => ({
      id: `${seriesId}_e${n + 1}`,
      seriesId,
      number: n + 1,
      title: n === 0 ? "Pilot" : EP_TITLES[(n + i) % EP_TITLES.length],
      durationSec: 15,
      videoUrl: SAMPLE_VIDEOS[(n + i) % SAMPLE_VIDEOS.length],
    }));
    for (let k = 0; k < eps.length; k += 40) await db.insert(s.episode).values(eps.slice(k, k + 40));
  }

  await seedStudio(db);
}

/** The parts listed on the status page. Added once, on any database. */
async function seedStatus(db: DB) {
  await db
    .insert(s.statusComponent)
    .values([
      { id: "web", name: "Website and app", description: "flimza.com and the web player", sortOrder: 1 },
      { id: "streaming", name: "Video streaming", description: "Playback and video delivery", sortOrder: 2 },
      { id: "auth", name: "Sign in and accounts", description: "Login, sign up, password reset", sortOrder: 3 },
      { id: "payments", name: "Payments", description: "Coins, Flimza Pass, checkout", sortOrder: 4 },
      { id: "support", name: "Help center", description: "Support chat and email", sortOrder: 5 },
    ])
    .onConflictDoNothing();
}

/** First curated row for the Theater Suite, so the home page shows how collections work. */
async function seedStudio(db: DB) {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.contentLog).where(sql`${s.contentLog.action} = 'studio_seeded'`);
  if (Number(n) > 0) return;
  await db.insert(s.contentLog).values({ action: "studio_seeded", detail: "Starter collection created" });
  const picks = await db.select({ id: s.series.id }).from(s.series).where(sql`${s.series.status} = 'published'`).orderBy(sql`${s.series.title}`).limit(8);
  if (!picks.length) return;
  await db.insert(s.collection).values({ id: "col_staff_picks", title: "Staff picks", placement: "both", position: 1 });
  await db.insert(s.collectionItem).values(picks.map((p, i) => ({ collectionId: "col_staff_picks", seriesId: p.id, position: i })));
}

/**
 * 25 original stories from the house "Flimza Writers' Room" account, so the Stories page isn't empty at launch.
 * Added once (content_log 'seed_stories_added'); delete them in one go with: delete from tale where id like 'tale_seed_%'.
 */
async function seedStories(db: DB) {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.contentLog).where(sql`${s.contentLog.action} = 'seed_stories_added'`);
  if (Number(n) > 0) return;
  await db.insert(s.contentLog).values({ action: "seed_stories_added", detail: "25 Writers' Room stories (tale_seed_*)" });
  const stories = (await import("./seed-stories.json")).default as { title: string; hook: string; body: string; themes: string[] }[];
  const uid = "usr_seed_writers";
  await db.insert(s.user).values({ id: uid, name: "Flimza Writers' Room", email: "writers@flimza.com", emailVerified: true, role: "viewer" }).onConflictDoNothing();
  await db.insert(s.profile).values({ userId: uid, handle: "flimza", bio: "Original stories from the Flimza writers' room, inspired by the kind of moments our members share." }).onConflictDoNothing();
  const warn: Record<string, string[]> = { "The Interview Was a Trap": ["Crime"], "The Night Shift Nurse": ["Crime", "Addiction"], "My Landlord's Second Key": ["Crime"] };
  const start = Date.now() - 3 * 3600_000;
  await db
    .insert(s.tale)
    .values(
      stories.map((x, i) => {
        const at = new Date(start - i * 20 * 3600_000);
        return {
          id: `tale_seed_${String(i + 1).padStart(2, "0")}`,
          userId: uid,
          slug: x.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
          title: x.title,
          hook: x.hook,
          body: x.body,
          themes: x.themes,
          warnings: warn[x.title] ?? [],
          penName: "Flimza Writers' Room",
          status: "published",
          featured: [0, 5, 11].includes(i),
          agreementVersion: "seed",
          agreedAt: at,
          reviewedBy: "seed",
          reviewedAt: at,
          publishedAt: at,
          createdAt: at,
          updatedAt: at,
        };
      }),
    )
    .onConflictDoNothing();
}
