"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle } from "@/components/icons";
import { Wordmark } from "../logo";
import { openCookieSettings } from "@/lib/consent";

const COLS = [
  { title: "Watch", links: [["Catalog", "/discover"], ["For You", "/for-you"], ["Flimza Pass", "/pricing"], ["Rewards", "/rewards"]] },
  { title: "Stories", links: [["Read stories", "/stories"], ["Share your story", "/stories/new"], ["Becoming series", "/stories?tab=picked"], ["Story Submission Agreement", "/stories/terms"]] },
  { title: "Company", links: [["About", "/about"], ["Partner program", "/partners"], ["Careers", "/careers"], ["Press", "/press"], ["Contact", "/contact"]] },
  { title: "Help", links: [["Help center", "/help"], ["FAQ", "/faq"], ["Platform status", "/status"], ["Accessibility", "/accessibility"]] },
  { title: "Legal", links: [["Terms of Service", "/terms"], ["Privacy Policy", "/privacy"], ["Refund Policy", "/refunds"], ["Cookie Policy", "/cookies"], ["Community Guidelines", "/guidelines"], ["Copyright and DMCA", "/copyright"]] },
];

export function openHelp() {
  window.dispatchEvent(new Event("flimza:help"));
}

export function Footer({ company }: { company: { legalName: string; address: string[]; supportEmail: string } }) {
  const path = usePathname();
  if (path.startsWith("/for-you")) return null;
  return (
    <footer className="mt-24 pb-20 md:pb-0">
      <div className="px-page">
        <div className="grid gap-10 border-t border-white/8 py-12 grid-cols-2 md:grid-cols-[1.2fr_repeat(5,1fr)]">
          <div className="col-span-2 md:col-span-1">
            <button onClick={openHelp} className="btn btn-glass btn-sm gap-2">
              <MessageCircle size={17} /> Need help?
            </button>
          </div>
          {COLS.map((c) => (
            <div key={c.title}>
              <p className="text-[15px] font-semibold">{c.title}</p>
              <ul className="mt-4 space-y-2.5">
                {c.links.map(([label, href]) => (
                  <li key={href}>
                    <Link href={href} className="text-sm text-white/56 transition-colors hover:text-white">{label}</Link>
                  </li>
                ))}
                {c.title === "Legal" && (
                  <li>
                    <button onClick={openCookieSettings} className="text-sm text-white/56 transition-colors hover:text-white">Cookie settings</button>
                  </li>
                )}
              </ul>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-5 py-8 sm:flex-row sm:items-end">
          <Wordmark className="text-[2rem]" />
          <div className="space-y-1 text-xs leading-relaxed text-white/45">
            <p>© 2026 {company.legalName}. Flimza is a trademark of {company.legalName}.</p>
            <p>{company.address.join(", ")}</p>
            <p>
              <a href={`mailto:${company.supportEmail}`} className="hover:text-white">{company.supportEmail}</a>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
