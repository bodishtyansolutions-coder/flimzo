"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Mail, MessageCircle, RotateCcw, Send } from "@/components/icons";
import { cn, timeAgo } from "@/lib/utils";

type Conv = { id: string; name: string; email: string | null; subject: string; channel: string; status: string; agentUnread: boolean; lastMessageAt: string; preview: string };
type Msg = { id: number; sender: string; authorName: string | null; body: string; createdAt: string };

const FILTERS = [
  ["active", "Needs a person"],
  ["bot", "With Flimza Help"],
  ["resolved", "Solved"],
] as const;

const QUICK = ["Thanks for reaching out! Let me check that for you.", "I've refunded that for you. It can take 5 to 10 days to show on your statement.", "Could you tell me which device and browser you're using?"];

export function Inbox({ me }: { me: string }) {
  const [filter, setFilter] = useState<string>("active");
  const [list, setList] = useState<Conv[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [conv, setConv] = useState<(Conv & { userName?: string; userEmail?: string }) | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const last = useRef(0);
  const end = useRef<HTMLDivElement>(null);

  const loadList = useCallback(async () => {
    const r = await fetch(`/api/admin/support?filter=${filter}`, { cache: "no-store" });
    if (r.ok) setList((await r.json()).conversations);
  }, [filter]);

  const loadThread = useCallback(async (id: string, reset = false) => {
    if (reset) last.current = 0;
    const r = await fetch(`/api/admin/support?id=${id}&after=${last.current}`, { cache: "no-store" });
    if (!r.ok) return;
    const j = await r.json();
    setConv(j.conversation);
    if (reset) setMsgs(j.messages);
    else if (j.messages.length) setMsgs((m) => [...m, ...j.messages.filter((x: Msg) => !m.some((y) => y.id === x.id))]);
    if (j.messages.length) last.current = j.messages.at(-1).id;
  }, []);

  useEffect(() => {
    loadList();
    const t = setInterval(loadList, 5000);
    return () => clearInterval(t);
  }, [loadList]);

  useEffect(() => {
    if (!sel) return;
    loadThread(sel, true);
    const t = setInterval(() => loadThread(sel), 2500);
    return () => clearInterval(t);
  }, [sel, loadThread]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs.length]);

  const act = async (action: string, body?: string) => {
    if (!sel) return;
    await fetch("/api/admin/support", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: sel, action, body }) });
    await loadThread(sel);
    loadList();
  };

  return (
    <div className="grid h-[calc(100dvh-210px)] min-h-[520px] overflow-hidden rounded-[14px] bg-ink-3 md:grid-cols-[340px_1fr]">
      <div className="flex min-h-0 flex-col border-r border-white/6">
        <div className="flex gap-1 border-b border-white/6 p-2">
          {FILTERS.map(([k, l]) => (
            <button key={k} onClick={() => { setFilter(k); setSel(null); }} className={cn("flex-1 rounded-[8px] px-2 py-2 text-xs font-medium transition-colors", filter === k ? "bg-white/10 text-white" : "text-white/56 hover:text-white")}>{l}</button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {list.map((c) => (
            <button key={c.id} onClick={() => setSel(c.id)} className={cn("block w-full border-b border-white/5 px-4 py-3 text-left transition-colors", sel === c.id ? "bg-white/8" : "hover:bg-white/4")}>
              <div className="flex items-center gap-2">
                {c.agentUnread && <span className="size-2 shrink-0 rounded-full bg-accent" />}
                <span className="truncate text-sm font-medium">{c.name}</span>
                {c.channel === "form" ? <Mail size={13} className="shrink-0 text-white/40" /> : <MessageCircle size={13} className="shrink-0 text-white/40" />}
                <span className="ml-auto shrink-0 text-[11px] text-white/40">{timeAgo(new Date(c.lastMessageAt))}</span>
              </div>
              <p className="mt-0.5 truncate text-xs text-white/56">{c.subject}</p>
              <p className="mt-0.5 truncate text-xs text-white/40">{c.preview}</p>
            </button>
          ))}
          {!list.length && <p className="p-6 text-center text-sm text-white/40">Nothing here right now.</p>}
        </div>
      </div>

      <div className="flex min-h-0 flex-col">
        {!sel || !conv ? (
          <div className="grid flex-1 place-items-center text-sm text-white/40">Pick a conversation</div>
        ) : (
          <>
            <div className="flex items-center gap-3 border-b border-white/6 px-5 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{conv.name ?? conv.userName ?? "Guest"} <span className="text-sm font-normal text-white/45">{conv.email ?? conv.userEmail ?? "no email"}</span></p>
                <p className="truncate text-xs text-white/45">{conv.subject} · {conv.status === "waiting" ? "Waiting for a person" : conv.status === "open" ? "In progress" : conv.status === "bot" ? "Talking to Flimza Help" : "Solved"}</p>
              </div>
              <div className="ml-auto flex gap-2">
                {conv.status === "resolved" ? (
                  <button onClick={() => act("reopen")} className="btn btn-glass btn-sm gap-1.5"><RotateCcw size={14} /> Reopen</button>
                ) : (
                  <button onClick={() => act("resolve")} className="btn btn-glass btn-sm gap-1.5"><CheckCircle2 size={14} /> Mark solved</button>
                )}
              </div>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5">
              {msgs.map((m) =>
                m.sender === "system" ? (
                  <p key={m.id} className="mx-auto max-w-[80%] text-center text-xs text-white/40">{m.body}</p>
                ) : (
                  <div key={m.id} className={cn("flex", m.sender === "agent" ? "justify-end" : "justify-start")}>
                    <div className={cn("max-w-[75%] rounded-[16px] px-4 py-2.5 text-sm leading-relaxed", m.sender === "agent" ? "rounded-br-[6px] bg-accent text-white" : m.sender === "bot" ? "rounded-bl-[6px] bg-white/5 text-white/70" : "rounded-bl-[6px] bg-white/10")}>
                      <p className="mb-0.5 text-[11px] font-semibold opacity-60">{m.sender === "agent" ? m.authorName : m.sender === "bot" ? "Flimza Help" : "Customer"} · {new Date(m.createdAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</p>
                      <p className="whitespace-pre-wrap">{m.body}</p>
                    </div>
                  </div>
                ),
              )}
              <div ref={end} />
            </div>
            <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pt-3">
              {QUICK.map((q) => <button key={q} onClick={() => setText(q)} className="pill h-7 shrink-0 hover:bg-white/20">{q.slice(0, 38)}…</button>)}
            </div>
            <form
              className="flex gap-2 p-3"
              onSubmit={async (e) => {
                e.preventDefault();
                const b = text.trim();
                if (!b) return;
                setText("");
                await act("reply", b);
              }}
            >
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
                rows={2}
                placeholder={`Reply as ${me} from the Flimza team`}
                className="input min-h-0 flex-1 resize-none py-2.5"
              />
              <button disabled={!text.trim()} className="btn btn-brand btn-icon h-auto w-12 shrink-0" aria-label="Send reply"><Send size={17} /></button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
