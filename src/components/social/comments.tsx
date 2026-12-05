"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Heart, Send, Reply, Trash2, Flag, MoreHorizontal, Loader2 } from "@/components/icons";
import { deleteComment, getComments, postComment, reportComment, toggleCommentLike, type CommentView } from "@/lib/actions";
import { cn, timeAgo } from "@/lib/utils";
import { Avatar } from "./avatar";
import { track } from "../analytics";

export function Comments({ episodeId, signedIn, loginHref, onCount }: { episodeId: string; signedIn: boolean; loginHref: string; onCount?: (n: number) => void }) {
  const [list, setList] = useState<CommentView[] | null>(null);
  const [sort, setSort] = useState<"top" | "new">("top");
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<{ id: number; name: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const load = useCallback(() => getComments(episodeId, sort).then((l) => {
    setList(l);
    onCount?.(l.reduce((a, c) => a + 1 + c.replies.length, 0));
  }), [episodeId, sort, onCount]);
  useEffect(() => {
    load();
  }, [load]);

  const patch = (id: number, f: (c: CommentView) => CommentView) =>
    setList((l) => l?.map((c) => (c.id === id ? f(c) : { ...c, replies: c.replies.map((r) => (r.id === id ? f(r) : r)) })) ?? null);

  const actions = {
    like: async (c: CommentView) => {
      if (!signedIn) return setErr("Log in to like comments");
      patch(c.id, (x) => ({ ...x, liked: !x.liked, likes: x.likes + (x.liked ? -1 : 1) }));
      await toggleCommentLike(c.id);
    },
    reply: (c: CommentView, root: CommentView) => {
      if (!signedIn) return setErr("Log in to reply");
      setReplyTo({ id: root.id, name: c.name });
      setText(c.id !== root.id ? `@${c.name.split(" ")[0]} ` : "");
      setTimeout(() => input.current?.focus(), 30);
    },
    remove: async (c: CommentView) => {
      setList((l) => l?.filter((x) => x.id !== c.id).map((x) => ({ ...x, replies: x.replies.filter((r) => r.id !== c.id) })) ?? null);
      await deleteComment(c.id);
      load();
    },
    report: async (c: CommentView) => {
      if (!signedIn) return setErr("Log in to report");
      await reportComment(c.id);
      setErr("Thanks. Our team will review it.");
    },
  };

  return (
    <div className="flex max-h-[72dvh] min-h-[40dvh] flex-col">
      <div className="flex items-center justify-between px-5 pt-5">
        <p className="text-lg font-semibold tracking-[-0.02em]">Comments{list && list.length > 0 && <span className="ml-1.5 text-white/40">{list.reduce((a, c) => a + 1 + c.replies.length, 0)}</span>}</p>
        <div className="flex rounded-full bg-white/[0.06] p-0.5 text-xs font-medium">
          {(["top", "new"] as const).map((k) => (
            <button key={k} onClick={() => setSort(k)} className={cn("rounded-full px-3 py-1 transition-colors", sort === k ? "bg-white text-black" : "text-white/60 hover:text-white")}>
              {k === "top" ? "Top" : "Newest"}
            </button>
          ))}
        </div>
      </div>
      <div className="no-scrollbar mt-4 flex-1 space-y-5 overflow-y-auto px-5 pb-4">
        {list === null && [0, 1, 2].map((i) => <div key={i} className="skeleton h-14 rounded-2xl" />)}
        {list?.length === 0 && <p className="py-10 text-center text-sm text-white/50">No comments yet. Be the first to say something.</p>}
        <AnimatePresence initial={false}>
          {list?.map((c) => (
            <motion.div key={c.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <Row c={c} root={c} a={actions} />
              {c.replies.length > 0 && <Replies c={c} a={actions} />}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <div className="border-t border-white/8 p-3">
        {err && (
          <p className="mb-2 px-2 text-xs text-white/60">
            {err} {!signedIn && <Link href={loginHref} className="font-semibold text-white underline">Log in</Link>}
          </p>
        )}
        {replyTo && (
          <p className="mb-2 flex items-center justify-between px-2 text-xs text-white/50">
            Replying to {replyTo.name}
            <button onClick={() => { setReplyTo(null); setText(""); }} className="text-white/70 hover:text-white">Cancel</button>
          </p>
        )}
        {signedIn ? (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await postComment(episodeId, text, replyTo?.id);
                if (r.ok) {
                  track("comment_posted", { episodeId, reply: !!replyTo });
                  setText("");
                  setReplyTo(null);
                  setErr(null);
                  await load();
                } else setErr(r.error);
              });
            }}
          >
            <input ref={input} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder={replyTo ? "Write a reply" : "Add a comment"} className="input h-11 rounded-full px-4" aria-label="Comment" />
            <button disabled={pending || !text.trim()} className="btn btn-brand btn-icon size-11 shrink-0 rounded-full" aria-label="Send">
              {pending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            </button>
          </form>
        ) : (
          <Link href={loginHref} className="btn btn-glass h-11 w-full">Log in to join the conversation</Link>
        )}
      </div>
    </div>
  );
}

type A = {
  like: (c: CommentView) => void;
  reply: (c: CommentView, root: CommentView) => void;
  remove: (c: CommentView) => void;
  report: (c: CommentView) => void;
};

function Replies({ c, a }: { c: CommentView; a: A }) {
  const [open, setOpen] = useState(c.replies.length <= 2);
  return (
    <div className="ml-11 mt-3 space-y-3">
      {open ? c.replies.map((r) => <Row key={r.id} c={r} root={c} a={a} small />) : (
        <button onClick={() => setOpen(true)} className="flex items-center gap-2 text-xs font-medium text-white/56 hover:text-white">
          <span className="h-px w-6 bg-white/20" /> View {c.replies.length} replies
        </button>
      )}
    </div>
  );
}

function Row({ c, root, a, small }: { c: CommentView; root: CommentView; a: A; small?: boolean }) {
  const [menu, setMenu] = useState(false);
  return (
    <div className="group flex gap-3">
      <Avatar name={c.name} color={c.avatar} size={small ? 26 : 32} />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-white/50">
          <span className="font-semibold text-white/90">{c.name}</span>
          {c.staff && <span className="ml-1.5 rounded bg-accent/20 px-1 py-px text-[10px] font-semibold text-[#8fb3ff]">Flimza</span>}
          <span className="ml-1.5">{timeAgo(c.createdAt)}</span>
        </p>
        <p className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-white/90">{c.body}</p>
        <div className="mt-1.5 flex items-center gap-4 text-xs text-white/50">
          <button onClick={() => a.reply(c, root)} className="flex items-center gap-1 font-medium hover:text-white"><Reply size={13} /> Reply</button>
          <div className="relative">
            <button onClick={() => setMenu((m) => !m)} className="opacity-60 hover:text-white group-hover:opacity-100" aria-label="More"><MoreHorizontal size={16} /></button>
            {menu && (
              <div className="absolute left-0 top-5 z-10 w-36 overflow-hidden rounded-xl border border-white/10 bg-[#111] py-1 shadow-xl" onMouseLeave={() => setMenu(false)}>
                {c.mine ? (
                  <button onClick={() => { setMenu(false); a.remove(c); }} className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-white/5"><Trash2 size={14} /> Delete</button>
                ) : (
                  <button onClick={() => { setMenu(false); a.report(c); }} className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-white/5"><Flag size={14} /> Report</button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      <button onClick={() => a.like(c)} className="flex w-8 shrink-0 flex-col items-center gap-0.5 pt-1 text-[11px] text-white/50" aria-label={c.liked ? "Unlike" : "Like"} aria-pressed={c.liked}>
        <motion.span whileTap={{ scale: 1.35 }}>
          <Heart size={16} fill={c.liked ? "currentColor" : "none"} className={c.liked ? "text-[#ff3b5c]" : ""} />
        </motion.span>
        {c.likes > 0 && c.likes}
      </button>
    </div>
  );
}
