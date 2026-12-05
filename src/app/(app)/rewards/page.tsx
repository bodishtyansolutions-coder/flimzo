import { and, desc, eq } from "drizzle-orm";
import { Rewards } from "@/components/app/rewards";
import { requireViewer } from "@/lib/session";
import { getDb, schema as s } from "@/lib/db";
import { missionProgress } from "@/lib/actions";
import { CHECKIN_LADDER, REFERRAL_BONUS } from "@/lib/products";
import { today } from "@/lib/utils";
import { getWallet } from "@/lib/wallet";
import { env } from "@/lib/env";

const daysFromNow = (n: number) => new Date(Date.now() + n * 86400000);

export const metadata = { title: "Rewards" };

export default async function RewardsPage() {
  const v = await requireViewer("/rewards");
  const db = await getDb();
  const [last] = await db.select().from(s.checkin).where(eq(s.checkin.userId, v.id)).orderBy(desc(s.checkin.day)).limit(1);
  const [todayRow] = await db.select().from(s.checkin).where(and(eq(s.checkin.userId, v.id), eq(s.checkin.day, today())));
  const yesterday = today(daysFromNow(-1));
  const streak = todayRow ? todayRow.streak : last?.day === yesterday ? last.streak % 7 : 0;
  const missions = await missionProgress(v.id);
  const w = await getWallet(v.id);
  const invites = await db.select({ id: s.user.id }).from(s.user).where(eq(s.user.referredBy, v.id));
  return (
    <Rewards
      name={v.name.split(" ")[0]}
      ladder={CHECKIN_LADDER}
      streak={streak}
      checkedToday={!!todayRow}
      missions={missions.map((m) => ({ id: m.id, title: m.title, coins: m.coins, goal: m.goal, value: m.value, claimed: m.claimed }))}
      coins={w.total}
      referralCode={v.referralCode ?? ""}
      referralBonus={REFERRAL_BONUS}
      invites={invites.length}
      appUrl={env.appUrl}
    />
  );
}
