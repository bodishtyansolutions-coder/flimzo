"use client";
import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { Avatar } from "@/components/social/avatar";
import { Reply, Trash2 } from "@/components/icons";
import { deleteTaleComment, postTaleComment } from "@/lib/tale-actions";
import { cn, timeAgo } from "@/lib/utils";
import { ReportButton, useLoginAware } from "./interact";

export type TaleCommentRow = { id: number; parentId: number | null; body: string; createdAt: string; userId: string; name: string; handle: string | null; avatar: string; isAuthor: boolean };

function Composer({ id, parentId, onDone, placeholder, signedIn, autoFocus }: { id: string; parentId?: number; onDone?: () => void; placeholder: string; signedIn: boolean; autoFocus?: boolean }) {
  const [body, setBody] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const path = usePathname();
  const { handle, Toast } = useLoginAware();
  if (!signedIn)
    return (
      <Link href={`/login?next=${encodeURIComponent(path + "#comments")}`} className="flex h-12 items-center rounded-xl border border-white/10 px-4 text-sm text-white/50 hover:border-white/25">
        Log in to join the conversation
      </Link>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          if (handle(await postTaleComment(id, body, parentId))) {
            setBody("");
            onDone?.();
            router.refresh();
          }
        });
      }}
      className="flex items-end gap-2"
    >
      <textarea
        value={body}
        autoFocus={autoFocus}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) (e.currentTarget.form as HTMLFormElement).requestSubmit();
        }}
        maxLength={1000}
        rows={Math.min(5, Math.max(1, body.split("\n").length))}
        placeholder={placeholder}
        className="input min-h-12 flex-1 resize-none py-3"
      />
      <button disabled={!body.trim() || pending} className="btn btn-brand btn-sm h-12">Post</button>
      <Toast />
    </form>
  );
}

function One({ c, taleId, me, canModerate, signedIn, replies }: { c: TaleCommentRow; taleId: string; me: string | null; canModerate: boolean; signedIn: boolean; replies?: TaleCommentRow[] }) {
  const [replying, setReplying] = useState(false);
  const [, start] = useTransition();
  const router = useRouter();
  const [gone, setGone] = useState(false);
  if (gone) return null;
  return (
    <li className="flex gap-3">
      <Avatar name={c.name} color={c.avatar} size={c.parentId ? 28 : 34} />
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          {c.handle ? <Link href={`/u/${c.handle}`} className="font-semibold hover:underline">{c.name}</Link> : <span className="font-semibold">{c.name}</span>}
          {c.isAuthor && <span className="ml-2 rounded-full bg-accent/20 px-2 py-0.5 text-[11px] font-semibold text-[#8db2ff]">Storyteller</span>}
          <span className="ml-2 text-xs text-white/40">{timeAgo(c.createdAt)}</span>
        </p>
        <p className="mt-1 whitespace-pre-line break-words text-[15px] leading-relaxed text-white/80">{c.body}</p>
        <div className="mt-1.5 flex items-center gap-4">
          {!c.parentId && (
            <button onClick={() => setReplying((r) => !r)} className="flex items-center gap-1 text-xs text-white/40 hover:text-white"><Reply size={13} /> Reply</button>
          )}
          {me && me !== c.userId && <ReportButton id={taleId} commentId={c.id} small />}
          {(me === c.userId || canModerate) && (
            <button
              onClick={() =>
                start(async () => {
                  const r = await deleteTaleComment(c.id);
                  if (r.ok) {
                    setGone(true);
                    router.refresh();
                  }
                })
              }
              className="flex items-center gap-1 text-xs text-white/40 hover:text-bad"
            >
              <Trash2 size={13} /> Remove
            </button>
          )}
        </div>
        {replies && replies.length > 0 && (
          <ul className="mt-4 space-y-4 border-l border-white/8 pl-4">
            {replies.map((r) => <One key={r.id} c={r} taleId={taleId} me={me} canModerate={canModerate} signedIn={signedIn} />)}
          </ul>
        )}
        {replying && (
          <div className="mt-3">
            <Composer id={taleId} parentId={c.id} placeholder={`Reply to ${c.name}`} signedIn={signedIn} onDone={() => setReplying(false)} autoFocus />
          </div>
        )}
      </div>
    </li>
  );
}

export function TaleComments({ taleId, comments, me, canModerate }: { taleId: string; comments: TaleCommentRow[]; me: string | null; canModerate: boolean }) {
  const [sort, setSort] = useState<"new" | "old">("new");
  const top = comments.filter((c) => !c.parentId).sort((a, b) => (sort === "new" ? -1 : 1) * (Date.parse(a.createdAt) - Date.parse(b.createdAt)));
  const kids = (id: number) => comments.filter((c) => c.parentId === id).sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  return (
    <section id="comments" className="scroll-mt-24">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold tracking-tight">{comments.length} {comments.length === 1 ? "comment" : "comments"}</h2>
        <div className="flex gap-1 text-sm">
          {(["new", "old"] as const).map((k) => (
            <button key={k} onClick={() => setSort(k)} className={cn("rounded-full px-3 py-1 transition-colors", sort === k ? "bg-white/10 text-white" : "text-white/50 hover:text-white")}>{k === "new" ? "Newest" : "Oldest"}</button>
          ))}
        </div>
      </div>
      <div className="mt-5">
        <Composer id={taleId} placeholder="What did this story make you feel?" signedIn={!!me} />
      </div>
      {top.length ? (
        <ul className="mt-8 space-y-6">
          {top.map((c) => <One key={c.id} c={c} taleId={taleId} me={me} canModerate={canModerate} signedIn={!!me} replies={kids(c.id)} />)}
        </ul>
      ) : (
        <p className="mt-8 text-sm text-white/45">No comments yet. Be the first to say something kind.</p>
      )}
    </section>
  );
}
