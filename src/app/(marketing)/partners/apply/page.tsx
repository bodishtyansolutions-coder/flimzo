import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHero } from "@/components/page-hero";
import { ApplyForm } from "@/components/partners/apply-form";
import { requireViewer } from "@/lib/session";
import { getAffiliateForUser, getAffiliateSettings, suggestHandle } from "@/lib/affiliate";

export const metadata = { title: "Apply to the Partner Program" };

export default async function Apply() {
  const v = await requireViewer("/partners/apply");
  const [mine, settings] = await Promise.all([getAffiliateForUser(v.id), getAffiliateSettings()]);
  if (mine && mine.status !== "rejected") redirect("/partners/dashboard");
  if (!settings.open)
    return (
      <div className="px-page mx-auto max-w-3xl pb-20">
        <PageHero eyebrow="Partner Program" title="Applications are paused." sub="We're not taking new partners right now. Check back soon." />
        <Link href="/partners" className="btn btn-glass">Back</Link>
      </div>
    );
  return (
    <div className="px-page mx-auto max-w-3xl pb-24">
      <PageHero eyebrow="Partner Program · Application" title={<>Let&apos;s get you <span className="text-white/40">earning.</span></>} sub={`Earn ${settings.rate}% of every payment from the people you bring, for life. We reply within 2 business days.`} />
      <ApplyForm name={mine?.displayName ?? v.name} email={mine?.payoutEmail || v.email} contactEmail={mine?.email || v.email} suggested={mine?.handle ?? (await suggestHandle(v.name))} />
    </div>
  );
}
