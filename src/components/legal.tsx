import { PageHero } from "@/components/page-hero";
import Link from "next/link";
import { COMPANY } from "@/lib/env";

export const LEGAL_UPDATED = "December 4, 2026";

export function Legal({ title, children, eyebrow }: { title: string; children: React.ReactNode; eyebrow?: string }) {
  return (
    <div className="px-page mx-auto max-w-[1200px]">
      <PageHero eyebrow={eyebrow ?? `Legal · Updated ${LEGAL_UPDATED}`} title={title} />
      <div className="grid gap-12 lg:grid-cols-[220px_1fr]">
      <aside className="hidden lg:block">
        <div className="sticky top-24 space-y-1 border-l border-white/8 text-sm">
          {[["/terms", "Terms of Service"], ["/privacy", "Privacy Policy"], ["/refunds", "Refund Policy"], ["/cookies", "Cookie Policy"], ["/guidelines", "Community Guidelines"], ["/copyright", "Copyright and DMCA"], ["/accessibility", "Accessibility"]].map(([h, l]) => (
            <Link key={h} href={h} className="-ml-px block border-l border-transparent px-4 py-2 text-white/55 transition-colors hover:border-white/40 hover:text-white">{l}</Link>
          ))}
        </div>
      </aside>
      <article className="prose-legal max-w-2xl">
        {children}
        <h2>Contact</h2>
        <p>
          {COMPANY.legalName}
          <br />
          {COMPANY.address.map((l) => (<span key={l}>{l}<br /></span>))}
          <a href={`mailto:${COMPANY.legalEmail}`}>{COMPANY.legalEmail}</a>
        </p>
      </article>
      </div>
    </div>
  );
}
