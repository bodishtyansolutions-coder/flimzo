import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema as s } from "@/lib/db";
import { requireViewer } from "@/lib/session";
import { ensureProfile, getTaleSettings } from "@/lib/tales";
import { Writer } from "@/components/tales/writer";
import { PROMPTS } from "@/lib/tales-meta";

export const dynamic = "force-dynamic";
export const metadata = { title: "Share your story", robots: { index: false } };

export default async function NewStory({ searchParams }: { searchParams: Promise<{ id?: string; prompt?: string }> }) {
  const sp = await searchParams;
  const v = await requireViewer(`/stories/new${sp.id ? `?id=${encodeURIComponent(sp.id)}` : ""}`);
  await ensureProfile(v.id);
  const settings = await getTaleSettings();
  let initial = { title: "", hook: "", body: "", themes: [] as string[], warnings: [] as string[], anonymous: false, penName: "", id: undefined as string | undefined, reviewNote: "" };
  if (sp.id) {
    const db = await getDb();
    const [t] = await db.select().from(s.tale).where(eq(s.tale.id, sp.id));
    if (!t || t.userId !== v.id) notFound();
    if (!["draft", "changes", "review", "rejected"].includes(t.status))
      return (
        <div className="px-page mx-auto max-w-xl pt-24 text-center">
          <h1 className="text-2xl font-semibold">This story is already public</h1>
          <p className="mt-2 text-white/55">Published stories can&apos;t be edited, so what readers voted on stays the same.</p>
          <Link href={`/stories/${t.slug}`} className="btn btn-brand btn-sm mt-6">Open the story</Link>
        </div>
      );
    initial = { title: t.title, hook: t.hook, body: t.body, themes: t.themes, warnings: t.warnings, anonymous: t.anonymous, penName: t.penName, id: t.id, reviewNote: t.status === "changes" ? t.reviewNote : "" };
  } else if (!settings.open)
    return (
      <div className="px-page mx-auto max-w-xl pt-24 text-center">
        <h1 className="text-2xl font-semibold">Story sharing is paused</h1>
        <p className="mt-2 text-white/55">We&apos;re catching up on reading. You can still read and vote on stories, and sharing opens again soon.</p>
        <Link href="/stories" className="btn btn-brand btn-sm mt-6">Read stories</Link>
      </div>
    );
  const prompt = PROMPTS.includes(sp.prompt ?? "") ? sp.prompt : undefined;
  return (
    <div className="px-page pb-10 pt-10">
      <div className="mx-auto max-w-[760px]">
        <p className="eyebrow">Share Your Story</p>
        <h1 className="mt-3 text-[clamp(2rem,4.5vw,3rem)] font-semibold leading-[1] tracking-[-0.045em]">{initial.id ? "Keep writing." : <>Tell us what <span className="text-white/40">really happened.</span></>}</h1>
      </div>
      <div className="mt-10">
        <Writer initial={initial} name={v.name} prompt={prompt} />
      </div>
    </div>
  );
}
