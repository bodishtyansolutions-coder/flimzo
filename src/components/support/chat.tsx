"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Send, UserRound, Loader2, MessageCircleQuestion } from "@/components/icons";
import { cn } from "@/lib/utils";

type M = { id: number; sender: string; authorName: string | null; body: string; createdAt: string };

export function SupportChat({ className, compact }: { className?: string; compact?: boolean }) {
  const [id, setId] = useState<string | null>(null);
  const [status, setStatus] = useState("bot");
  const [msgs, setMsgs] = useState<M[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [booting, setBooting] = useState(true);
  const end = useRef<HTMLDivElement>(null);
  const last = useRef(0);

  const pull = useCallback(async (cid: string) => {
    const r = await fetch(`/api/support?id=${cid}&after=${last.current}`, { cache: "no-store" });
    const j = await r.json();
    if (j.conversation) setStatus(j.conversation.status);
    if (j.messages?.length) {
      last.current = j.messages[j.messages.length - 1].id;
      setMsgs((m) => [...m, ...j.messages.filter((x: M) => !m.some((y) => y.id === x.id))]);
    }
  }, []);

  useEffect(() => {
    (async () => {
      const r = await fetch("/api/support", { cache: "no-store" });
      const j = await r.json();
      if (j.conversation && j.conversation.status !== "resolved") {
        setId(j.conversation.id);
        setStatus(j.conversation.status);
        setMsgs(j.messages);
        last.current = j.messages.at(-1)?.id ?? 0;
      }
      setBooting(false);
    })();
  }, []);

  useEffect(() => {
    if (!id) return;
    const t = setInterval(() => pull(id), status === "bot" ? 6000 : 2500);
    return () => clearInterval(t);
  }, [id, status, pull]);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs.length, sending]);

  async function ensure() {
    if (id) return id;
    const r = await fetch("/api/support", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "start" }) });
    const j = await r.json();
    setId(j.id);
    await pull(j.id);
    return j.id as string;
  }

  async function send(body: string) {
    if (!body.trim()) return;
    setSending(true);
    const cid = await ensure();
    const optimistic: M = { id: -Date.now(), sender: "user", authorName: null, body, createdAt: new Date().toISOString() };
    setMsgs((m) => [...m, optimistic]);
    setText("");
    await fetch("/api/support", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "message", id: cid, body }) });
    setMsgs((m) => m.filter((x) => x.id !== optimistic.id));
    await pull(cid);
    setSending(false);
  }

  async function human() {
    const cid = await ensure();
    await fetch("/api/support", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "human", id: cid }) });
    await pull(cid);
  }

  const suggestions = ["How do coins work?", "Cancel Flimzo Pass", "A video won't play", "I need a refund"];

  return (
    <div className={cn("flex flex-col overflow-hidden", className)}>
      <div className="flex items-center gap-3 border-b border-white/8 p-4">
        <span className="relative grid size-10 place-items-center rounded-full bg-[image:var(--brand-gradient)]">
          <MessageCircleQuestion size={18} />
          <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-ink bg-good" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{status === "open" ? "Flimzo Support" : "Flimzo Help"}</p>
          <p className="text-xs text-mute">{status === "waiting" ? "Waiting for the team" : status === "open" ? "You're chatting with our team" : "Instant answers, any time"}</p>
        </div>
        {status === "bot" && (
          <button onClick={human} className="btn btn-glass btn-sm shrink-0"><UserRound size={14} /> Talk to a person</button>
        )}
      </div>
      <div className={cn("no-scrollbar flex-1 space-y-3 overflow-y-auto p-4", compact ? "h-[360px]" : "h-[460px]")}>
        {booting && <div className="skeleton h-14 w-2/3 rounded-2xl" />}
        {!booting && msgs.length === 0 && (
          <div className="py-6 text-center">
            <p className="font-medium">How can we help?</p>
            <p className="mt-1 text-sm text-mute">Ask anything, or pick a topic.</p>
          </div>
        )}
        <AnimatePresence initial={false}>
          {msgs.map((m) =>
            m.sender === "system" ? (
              <motion.p key={m.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mx-auto max-w-[85%] text-center text-xs text-mute">{m.body}</motion.p>
            ) : (
              <motion.div key={m.id} initial={{ opacity: 0, y: 8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} className={cn("flex", m.sender === "user" ? "justify-end" : "justify-start")}>
                <div className={cn("max-w-[82%] rounded-3xl px-4 py-2.5 text-sm leading-relaxed", m.sender === "user" ? "rounded-br-lg bg-white text-black" : "rounded-bl-lg bg-white/8")}>
                  {m.sender === "agent" && <p className="mb-0.5 text-[11px] font-semibold text-flame">{m.authorName} · Flimzo team</p>}
                  <p className="whitespace-pre-wrap">{m.body}</p>
                </div>
              </motion.div>
            ),
          )}
        </AnimatePresence>
        {sending && status === "bot" && (
          <div className="flex gap-1 px-2">
            {[0, 1, 2].map((i) => <motion.span key={i} animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1, delay: i * 0.15 }} className="size-1.5 rounded-full bg-white/60" />)}
          </div>
        )}
        <div ref={end} />
      </div>
      {msgs.length <= 1 && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-3">
          {suggestions.map((s) => <button key={s} onClick={() => send(s)} className="pill h-8 shrink-0 hover:bg-white/15">{s}</button>)}
        </div>
      )}
      <form className="flex gap-2 border-t border-white/8 p-3" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your message" className="input h-11" maxLength={2000} />
        <button disabled={sending || !text.trim()} className="btn btn-primary btn-icon h-11 w-11 shrink-0" aria-label="Send">
          {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
        </button>
      </form>
    </div>
  );
}
