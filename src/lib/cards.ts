import type { SeriesCard } from "./catalog";
import type { CardItem } from "@/components/browse/types";

const DAY = 86400000;

export function tagsFor(x: SeriesCard): string[] {
  const t: string[] = [];
  if (Date.now() - +x.createdAt < 10 * DAY) t.push("Premiere");
  else if (x.featured || x.heroOrder != null) t.push("New episodes");
  for (const tag of x.tags ?? []) if (t.length < 2) t.push(tag);
  return t;
}

export function toCard(x: SeriesCard, extra: Partial<CardItem> = {}): CardItem {
  return {
    id: x.id,
    slug: x.slug,
    title: x.title,
    tagline: x.tagline,
    poster: x.poster,
    backdrop: x.backdrop,
    accent: x.accent,
    tags: tagsFor(x),
    match: x.match,
    year: x.createdAt.getFullYear(),
    genre: x.genres[0] ?? "",
    episodes: x.episodeCount,
    maturity: x.maturity,
    logo: x.logo,
    ...extra,
  };
}
