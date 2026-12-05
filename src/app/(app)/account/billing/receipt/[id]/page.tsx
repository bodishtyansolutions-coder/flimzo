import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { requireViewer } from "@/lib/session";
import { getDb, schema as s } from "@/lib/db";
import { getProduct } from "@/lib/products";
import { COMPANY } from "@/lib/env";
import { money } from "@/lib/utils";
import { PrintButton } from "@/components/account/print";

export const metadata = { title: "Receipt" };

export default async function Receipt({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await requireViewer(`/account/billing/receipt/${id}`);
  const db = await getDb();
  const [p] = await db.select().from(s.purchase).where(and(eq(s.purchase.id, id), eq(s.purchase.userId, v.id)));
  if (!p) notFound();
  const pr = getProduct(p.productId);
  return (
    <section className="card p-8 print:border-0 print:bg-white print:text-black sm:p-10">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div>
          <p className="text-[1.75rem] font-bold tracking-[-0.06em]">flimzo</p>
          <p className="mt-2 text-sm text-white/50 print:text-black/60">{COMPANY.legalName}<br />{COMPANY.address.join(", ")}</p>
        </div>
        <div className="text-right">
          <p className="eyebrow">Receipt</p>
          <p className="mt-2 font-mono text-sm">#{p.id.slice(-10).toUpperCase()}</p>
          <p className="text-sm text-white/50 print:text-black/60">{p.createdAt.toLocaleDateString("en-US", { dateStyle: "long" })}</p>
        </div>
      </div>
      <div className="mt-8 text-sm">
        <p className="text-white/50 print:text-black/60">Billed to</p>
        <p className="font-medium">{v.name} · {v.email}</p>
      </div>
      <div className="mt-8 border-y border-white/10 py-4 print:border-black/20">
        <div className="flex justify-between text-sm">
          <span>{pr?.kind === "pass" ? "Flimzo Pass" : "Flimzo coins"} · {pr?.name ?? p.productId}</span>
          <span className="tabular-nums">{money(p.amountCents, p.currency)}</span>
        </div>
      </div>
      <div className="mt-4 flex justify-between text-lg font-semibold">
        <span>Total {p.status === "refunded" ? "(refunded)" : "paid"}</span>
        <span className="tabular-nums">{money(p.amountCents, p.currency)}</span>
      </div>
      <p className="mt-2 text-xs text-white/40 print:text-black/50">Paid with {p.provider === "stripe" ? "card via Stripe" : p.provider === "revenuecat" ? "the app store" : "test checkout"}. Questions? {COMPANY.supportEmail}</p>
      <div className="mt-8 print:hidden"><PrintButton /></div>
    </section>
  );
}
