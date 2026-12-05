import { AccountNav } from "@/components/account/nav";
import { requireViewer } from "@/lib/session";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  await requireViewer("/account");
  return (
    <div className="mx-auto max-w-5xl pb-10">
      <div className="pb-6 pt-6 sm:pt-10">
        <p className="eyebrow">Account</p>
        <h1 className="mt-3 text-[clamp(2.2rem,4.5vw,3.5rem)] font-semibold leading-none tracking-[-0.05em]">
          Your <span className="text-white/40">Flimzo.</span>
        </h1>
      </div>
      <div className="grid gap-6 lg:grid-cols-[200px_1fr] lg:gap-10">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <AccountNav />
        </aside>
        <div className="min-w-0 space-y-5">{children}</div>
      </div>
    </div>
  );
}
