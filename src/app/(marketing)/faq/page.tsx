import { PageHero } from "@/components/page-hero";
import Link from "next/link";
import { FaqList } from "@/components/faq-list";
import { FAQ, FAQ_TOPICS } from "@/lib/faq";

export const metadata = { title: "FAQ", description: "Answers to common questions about Flimzo, coins, Flimzo Pass and your account." };

export default async function FaqPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const { topic } = await searchParams;
  return (
    <div className="px-page mx-auto max-w-4xl">
      <PageHero eyebrow="FAQ" title={<>Questions, <span className="text-white/40">answered.</span></>} sub={<>Can&apos;t find what you need? <Link href="/support" className="text-white underline underline-offset-4">Talk to us</Link>.</>} />
      <FaqList items={FAQ} topics={FAQ_TOPICS} initialTopic={topic} />
    </div>
  );
}
