import { Header } from "./header";
import { Footer } from "./footer";
import { TabBar } from "./tabbar";
import { getViewer } from "@/lib/session";
import { getWallet } from "@/lib/wallet";
import { COMPANY } from "@/lib/env";
import { getDb, schema as s } from "@/lib/db";
import { and, eq, sql } from "drizzle-orm";

/** One header, footer and tab bar for every public and signed-in page. */
export async function Chrome({ children }: { children: React.ReactNode }) {
  const v = await getViewer();
  const w = v ? await getWallet(v.id) : null;
  let extra = { avatar: "blue", unread: 0 };
  if (v) {
    const db = await getDb();
    const [p] = await db.select({ avatar: s.prefs.avatar }).from(s.prefs).where(eq(s.prefs.userId, v.id));
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.notification).where(and(eq(s.notification.userId, v.id), eq(s.notification.read, false)));
    extra = { avatar: p?.avatar ?? "blue", unread: Number(n) };
  }
  return (
    <>
      <Header viewer={v ? { name: v.name, email: v.email, image: v.image, role: v.role, ...extra } : null} coins={w?.total ?? null} pass={!!w?.passActive} />
      <main className="relative min-h-[60vh]">{children}</main>
      <Footer company={{ legalName: COMPANY.legalName, address: COMPANY.address, supportEmail: COMPANY.supportEmail }} />
      <TabBar signedIn={!!v} />
    </>
  );
}
