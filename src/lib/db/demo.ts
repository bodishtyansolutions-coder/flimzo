import "server-only";
import { eq, sql } from "drizzle-orm";
import type { DB } from "./index";
import * as s from "./schema";

/**
 * Development-only test series made from free Pexels footage (pexels.com/license), so the whole
 * path (home, series page, player, swipe, autoplay, paywall, Theater Suite) can be tried with real video.
 * Delete it any time from Admin → Theater Suite; it is not created again for the same DEMO_VERSION
 * while the server runs, and never once its contentLog marker exists.
 */
export const DEMO_VERSION = "pexels-1";

const SLUG = "afterglow";
const ID = "ser_afterglow_demo";

const CLIPS: { title: string; video: string; thumb: string; sec: number; author: string; page: string }[] = [
  { title: "Fog on Marlow Street", video: "https://videos.pexels.com/video-files/35502610/15040070_720_1280_30fps.mp4", thumb: "https://images.pexels.com/videos/35502610/aesthetic-cinematic-city-fog-dark-35502610.jpeg", sec: 16, author: "Nikett", page: "https://www.pexels.com/video/moody-night-walk-in-foggy-street-35502610/" },
  { title: "The Signal", video: "https://videos.pexels.com/video-files/30157094/12931975_720_1280_60fps.mp4", thumb: "https://images.pexels.com/videos/30157094/gym-30157094.jpeg", sec: 60, author: "JULLIAN PRODUCTION", page: "https://www.pexels.com/video/mysterious-sci-fi-scene-with-headphones-30157094/" },
  { title: "Neon Confession", video: "https://videos.pexels.com/video-files/32832185/13993803_720_1280_24fps.mp4", thumb: "https://images.pexels.com/videos/32832185/khezez-32832185.jpeg", sec: 24, author: "khezez", page: "https://www.pexels.com/video/moody-portrait-of-man-in-neon-light-ambiance-32832185/" },
  { title: "Ink in the Water", video: "https://videos.pexels.com/video-files/39903212/17025287_720_1280_30fps.mp4", thumb: "https://images.pexels.com/videos/39903212/pexels-photo-39903212.jpeg", sec: 81, author: "Nicola Narracci", page: "https://www.pexels.com/video/abstract-fluid-dynamics-animation-in-dark-theme-39903212/" },
  { title: "Behind the Light", video: "https://videos.pexels.com/video-files/36644497/15535630_720_1280_25fps.mp4", thumb: "https://images.pexels.com/videos/36644497/abstract-portrait-artistic-backlight-blue-light-36644497.jpeg", sec: 23, author: "Cemrecan Yurtman", page: "https://www.pexels.com/video/moody-silhouette-in-dramatic-lighting-36644497/" },
  { title: "Last Train", video: "https://videos.pexels.com/video-files/30275902/12978200_720_1366_60fps.mp4", thumb: "https://images.pexels.com/videos/30275902/atmosphere-cinematic-dark-dark-aesthetic-30275902.jpeg", sec: 10, author: "IsaaK Alexandre KaRslian", page: "https://www.pexels.com/video/mysterious-hooded-figure-in-urban-train-setting-30275902/" },
  { title: "Afterglow", video: "https://videos.pexels.com/video-files/30728861/13145919_720_1280_30fps.mp4", thumb: "https://images.pexels.com/videos/30728861/4k-video-artistic-shadow-backlight-chiaroscuro-30728861.jpeg", sec: 7, author: "Cemrecan Yurtman", page: "https://www.pexels.com/video/moody-silhouette-of-man-with-backlight-glow-30728861/" },
];

export async function seedDemo(db: DB) {
  if (process.env.NODE_ENV === "production") return;
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.contentLog).where(eq(s.contentLog.action, "demo_seeded"));
  if (Number(n) > 0) return;
  const taken = await db.select({ id: s.series.id }).from(s.series).where(eq(s.series.slug, SLUG));
  if (taken.length) return;

  const first = CLIPS[0].thumb;
  // first hero slide and Top 10 number one, so it is easy to find
  await db.update(s.series).set({ heroOrder: sql`${s.series.heroOrder} + 1` }).where(sql`${s.series.heroOrder} is not null`);
  await db.update(s.series).set({ top10Pin: null }).where(eq(s.series.top10Pin, 1));
  await db.insert(s.series).values({
    id: ID,
    slug: SLUG,
    title: "Afterglow",
    tagline: "One night. One city. Nobody walks away clean.",
    synopsis:
      "A sound engineer picks up a signal that should not exist, and follows it through a city that never fully wakes up. Every light he walks toward hides someone who has been waiting for him.",
    genres: ["Thriller", "Mystery", "Drama"],
    tags: ["noir", "night", "test series"],
    poster: `${first}?auto=compress&cs=tinysrgb&w=720&h=1280&fit=crop`,
    backdrop: `${CLIPS[4].thumb}?auto=compress&cs=tinysrgb&w=1920&h=1080&fit=crop`,
    accent: "#0057ff",
    trailerUrl: CLIPS[0].video,
    freeEpisodes: 5,
    coinPrice: 25,
    status: "published",
    featured: true,
    heroOrder: 1,
    top10Pin: 1,
    boost: 40,
    maturity: "13+",
    cast: [
      { name: "Nikett", role: "Footage" },
      { name: "Cemrecan Yurtman", role: "Footage" },
      { name: "JULLIAN PRODUCTION", role: "Footage" },
    ],
    releaseAt: new Date(),
  });
  await db.insert(s.episode).values(
    CLIPS.map((c, i) => ({
      id: `${ID}_e${i + 1}`,
      seriesId: ID,
      number: i + 1,
      title: c.title,
      durationSec: c.sec,
      videoUrl: c.video,
      thumbnail: `${c.thumb}?auto=compress&cs=tinysrgb&w=480`,
      synopsis: `Footage by ${c.author} on Pexels: ${c.page}`,
    })),
  );
  const [col] = await db.select({ id: s.collection.id }).from(s.collection).where(eq(s.collection.id, "col_staff_picks"));
  if (col) {
    await db.update(s.collectionItem).set({ position: sql`${s.collectionItem.position} + 1` }).where(eq(s.collectionItem.collectionId, col.id));
    await db.insert(s.collectionItem).values({ collectionId: col.id, seriesId: ID, position: 0 });
  }
  await db.insert(s.contentLog).values({ seriesId: ID, action: "demo_seeded", detail: "Test series Afterglow added from Pexels footage" });
}
