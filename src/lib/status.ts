import "server-only";
import { asc, desc, gte } from "drizzle-orm";
import { getDb, schema as s } from "./db";

export const STATUS_META: Record<string, { label: string; color: string }> = {
  operational: { label: "Operational", color: "#34d399" },
  degraded: { label: "Degraded performance", color: "#fbbf24" },
  partial: { label: "Partial outage", color: "#fb923c" },
  major: { label: "Major outage", color: "#f87171" },
  maintenance: { label: "Maintenance", color: "#60a5fa" },
};
const IMPACT_RANK: Record<string, number> = { maintenance: 1, minor: 2, major: 3, critical: 4 };
const IMPACT_COLOR: Record<string, string> = { maintenance: "#60a5fa", minor: "#fbbf24", major: "#fb923c", critical: "#f87171" };

export async function statusData(days = 90) {
  const db = await getDb();
  const components = await db.select().from(s.statusComponent).orderBy(asc(s.statusComponent.sortOrder));
  const since = new Date(Date.now() - days * 86400000);
  const incidents = await db.select().from(s.incident).where(gte(s.incident.createdAt, since)).orderBy(desc(s.incident.createdAt));
  const bars = Object.fromEntries(
    components.map((c) => {
      const row = Array.from({ length: days }, (_, k) => {
        const dayStart = new Date(Date.now() - (days - 1 - k) * 86400000);
        dayStart.setUTCHours(0, 0, 0, 0);
        const dayEnd = new Date(+dayStart + 86400000);
        const hits = incidents.filter(
          (i) => i.componentIds.includes(c.id) && i.createdAt < dayEnd && (i.resolvedAt ?? new Date()) >= dayStart,
        );
        const worst = hits.sort((a, b) => (IMPACT_RANK[b.impact] ?? 0) - (IMPACT_RANK[a.impact] ?? 0))[0];
        return { day: dayStart.toISOString().slice(0, 10), color: worst ? IMPACT_COLOR[worst.impact] : "#34d399", title: worst?.title };
      });
      const bad = row.filter((r) => r.title).length;
      return [c.id, { row, uptime: ((days - bad * 0.25) / days) * 100 }];
    }),
  );
  const overall = components.some((c) => c.status === "major")
    ? "major"
    : components.some((c) => c.status === "partial")
      ? "partial"
      : components.some((c) => c.status === "degraded")
        ? "degraded"
        : components.some((c) => c.status === "maintenance")
          ? "maintenance"
          : "operational";
  return { components, incidents, bars, overall };
}
