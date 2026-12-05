"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setRelease, type SeriesStatus } from "@/lib/studio";
import { Panel, useFlash, Flash, inputCls } from "./ui";
import { cn } from "@/lib/utils";

const OPTIONS: { v: SeriesStatus; t: string; d: string }[] = [
  { v: "draft", t: "Draft", d: "Only the team can see it. Use the preview link to check it." },
  { v: "coming_soon", t: "Coming soon", d: "Shows in the Coming Soon row with its date and a Remind me button. Goes live by itself at that date once an episode is ready." },
  { v: "scheduled", t: "Scheduled", d: "Hidden until the date, then goes live by itself and notifies people." },
  { v: "published", t: "Live", d: "Watchable now, everywhere on Flimzo." },
  { v: "archived", t: "Archived", d: "Taken down for viewers but kept with its stats. You can bring it back anytime." },
];

const local = (d: Date | null) => (d ? new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");

export function ReleaseForm({ id, status, releaseAt, reminders, liveEpisodes }: { id: string; status: string; releaseAt: string | null; reminders: number; liveEpisodes: number }) {
  const router = useRouter();
  const [st, setSt] = useState(status as SeriesStatus);
  const [at, setAt] = useState(local(releaseAt ? new Date(releaseAt) : null));
  const [msg, setMsg] = useFlash();
  const [pending, start] = useTransition();
  const needsDate = st === "scheduled" || st === "coming_soon";
  return (
    <Panel title="Release" desc={`${reminders.toLocaleString()} people asked to be reminded · ${liveEpisodes} episodes ready to watch`}>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {OPTIONS.map((o) => (
          <button
            key={o.v}
            type="button"
            onClick={() => setSt(o.v)}
            aria-pressed={st === o.v}
            className={cn("rounded-[14px] border p-4 text-left transition-colors", st === o.v ? "border-accent bg-accent/10" : "border-white/10 hover:border-white/25")}
          >
            <p className="font-semibold">{o.t}</p>
            <p className="mt-1 text-xs leading-relaxed text-white/50">{o.d}</p>
          </button>
        ))}
      </div>
      {needsDate && (
        <label className="mt-5 block max-w-xs">
          <span className="text-sm text-white/60">Release date and time (your time zone)</span>
          <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} className={cn(inputCls, "mt-1.5 [color-scheme:dark]")} />
        </label>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <button
          disabled={pending || (st === status && local(releaseAt ? new Date(releaseAt) : null) === at)}
          onClick={() =>
            start(async () => {
              const r = await setRelease(id, st, needsDate && at ? new Date(at).toISOString() : null);
              setMsg(r.ok ? { ok: true, t: r.note ?? "Saved." } : { ok: false, t: r.error });
              if (r.ok) router.refresh();
            })
          }
          className="btn btn-brand px-6"
        >
          {pending ? "Saving…" : st === "published" && status !== "published" ? "Go live now" : "Save release"}
        </button>
        <Flash msg={msg} />
      </div>
    </Panel>
  );
}
