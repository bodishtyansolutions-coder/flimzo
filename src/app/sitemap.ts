import type { MetadataRoute } from "next";
import { listSeries } from "@/lib/catalog";
import { env } from "@/lib/env";
import { listTales } from "@/lib/tales";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env.appUrl.replace(/\/$/, "");
  const pages = ["", "/discover", "/for-you", "/pricing", "/about", "/careers", "/press", "/contact", "/help", "/faq", "/support", "/status", "/terms", "/privacy", "/refunds", "/cookies", "/guidelines", "/copyright", "/accessibility", "/stories", "/stories/terms"];
  const series = await listSeries({ includeSoon: true });
  const tales = await listTales({ tab: "new", limit: 300 });
  return [
    ...pages.map((p) => ({ url: base + p, changeFrequency: p ? ("monthly" as const) : ("daily" as const), priority: p ? 0.5 : 1 })),
    ...series.map((x) => ({ url: `${base}/series/${x.slug}`, lastModified: x.createdAt, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...tales.map((t) => ({ url: `${base}/stories/${t.slug}`, lastModified: t.publishedAt ?? undefined, changeFrequency: "weekly" as const, priority: 0.6 })),
  ];
}
