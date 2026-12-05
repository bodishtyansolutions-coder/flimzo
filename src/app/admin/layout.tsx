import Link from "next/link";
import { requireStaff } from "@/lib/session";
import { Wordmark } from "@/components/logo";
import { AdminNav } from "@/components/admin/nav";

export const metadata = { title: "Admin", robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const v = await requireStaff();
  return (
    <div className="min-h-dvh bg-ink-2 lg:grid lg:grid-cols-[232px_1fr]">
      <aside className="sticky top-0 z-30 flex flex-col border-b border-white/6 bg-black lg:h-dvh lg:border-b-0 lg:border-r">
        <div className="flex h-[66px] items-center gap-2 px-5">
          <Link href="/" aria-label="Back to Flimza"><Wordmark className="text-[1.5rem]" /></Link>
          <span className="rounded-md bg-white/8 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-white/60">Admin</span>
        </div>
        <AdminNav admin={v.role === "admin"} />
        <div className="mt-auto hidden border-t border-white/6 p-5 text-xs text-white/45 lg:block">
          Signed in as <span className="text-white/80">{v.name}</span>
          <br />
          <span className="capitalize">{v.role}</span> · <Link href="/" className="hover:text-white">Open site</Link>
        </div>
      </aside>
      <main className="min-w-0 px-5 py-6 lg:px-10 lg:py-8">{children}</main>
    </div>
  );
}
