import Link from "next/link";
import { PageHero } from "@/components/page-hero";
import { ContactForm } from "@/components/support/contact-form";
import { getViewer } from "@/lib/session";
import { COMPANY } from "@/lib/env";

export const metadata = { title: "Contact" };

export default async function Contact() {
  const v = await getViewer();
  const d = COMPANY.domain;
  const rows: [string, string, string][] = [
    ["Help with your account", COMPANY.supportEmail, "Billing, coins, playback, anything not working."],
    ["Privacy requests", COMPANY.privacyEmail, "Access, correction or deletion of your data."],
    ["Legal and copyright", COMPANY.legalEmail, "Notices, DMCA, law enforcement."],
    ["Press", `press@${d}`, "Interviews, screeners, assets."],
    ["Partnerships and creators", `partners@${d}`, "Bring your series to Flimzo."],
  ];
  return (
    <div className="px-page mx-auto max-w-[1200px]">
      <PageHero eyebrow="Contact" title={<>Talk to <span className="text-white/40">a human.</span></>} sub={<>Fastest answers are in the <Link href="/help" className="text-white underline underline-offset-4">Help center</Link>. For anything else, pick the right inbox or send us a message.</>} />
      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <section className="card divide-y divide-white/[0.06] overflow-hidden">
          {rows.map(([t, mail, desc]) => (
            <a key={mail} href={`mailto:${mail}`} className="block px-6 py-4 transition-colors hover:bg-white/[0.03]">
              <p className="text-[15px] font-medium">{t}</p>
              <p className="mt-0.5 text-sm text-[#8fb3ff]">{mail}</p>
              <p className="mt-1 text-xs text-white/50">{desc}</p>
            </a>
          ))}
          <div className="px-6 py-4 text-sm text-white/56">
            {COMPANY.legalName}
            <br />
            {COMPANY.address.join(", ")}
          </div>
        </section>
        <section className="card p-6 sm:p-8">
          <p className="text-lg font-semibold">Send a message</p>
          <p className="mt-1 text-sm text-white/50">We reply within one business day.</p>
          <div className="mt-5"><ContactForm name={v?.name} email={v?.email} /></div>
        </section>
      </div>
    </div>
  );
}
