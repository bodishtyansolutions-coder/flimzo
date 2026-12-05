import { PageHero } from "@/components/page-hero";
import Link from "next/link";
import { BookOpen, Activity, Mail } from "@/components/icons";
import { SupportChat } from "@/components/support/chat";
import { ContactForm } from "@/components/support/contact-form";
import { COMPANY } from "@/lib/env";
import { getViewer } from "@/lib/session";

export const metadata = { title: "Support", description: "Get help with Flimzo. Chat with Flimzo Help, talk to our team, or send us a message." };

export default async function Support() {
  const v = await getViewer();
  return (
    <div className="px-page">
      <PageHero eyebrow="Support" title={<>How can we <span className="text-white/40">help?</span></>} sub="Instant answers any time, and a real person whenever you need one." />
      <div className="grid gap-3 lg:grid-cols-[1.25fr_1fr]">
        <div className="card overflow-hidden">
          <SupportChat />
        </div>
        <div className="space-y-4">
          {[
            { href: "/faq", icon: BookOpen, t: "Browse the FAQ", d: "Coins, Flimzo Pass, your account and playback." },
            { href: "/status", icon: Activity, t: "Platform status", d: "Check if streaming, payments or login have issues." },
          ].map(({ href, icon: Icon, t, d }) => (
            <Link key={href} href={href} className="card card-hover flex items-start gap-4 p-5">
              <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-accent/12 text-accent"><Icon size={18} /></span>
              <span>
                <span className="block font-medium">{t}</span>
                <span className="mt-0.5 block text-sm text-white/50">{d}</span>
              </span>
            </Link>
          ))}
          <div id="contact" className="rounded-[20px] border border-white/8 bg-ink-2 p-6">
            <p className="flex items-center gap-2 font-medium"><Mail size={18} /> Send us a message</p>
            <p className="mt-1 text-sm text-white/50">We reply by email, usually within one business day.</p>
            <ContactForm name={v?.name} email={v?.email} />
          </div>
          <p className="px-1 text-xs leading-relaxed text-white/40">
            {COMPANY.legalName} · {COMPANY.address.join(", ")} · <a className="underline" href={`mailto:${COMPANY.supportEmail}`}>{COMPANY.supportEmail}</a>
          </p>
        </div>
      </div>
    </div>
  );
}
