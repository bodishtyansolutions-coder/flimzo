"use client";
import { useEffect, useMemo, useState, useSyncExternalStore, type RefObject } from "react";
import { Check } from "@/components/icons";
import { setSubtitles } from "@/lib/account";
import { languageName, type SubtitleChoice, type SubtitleTrack } from "@/lib/languages";
import { parseVtt, textAt, type Cue } from "@/lib/vtt";
import { cn } from "@/lib/utils";

const KEY = "flz_subtitles";

function remembered(): SubtitleChoice {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return v && typeof v.on === "boolean" && typeof v.lang === "string" ? { on: v.on, lang: v.lang } : null;
  } catch {
    return null;
  }
}

const noop = () => () => {};

/** The viewer's subtitle choice: from their account, else from this browser. It stays the same on every episode and series. */
export function useSubtitleChoice(account: SubtitleChoice, signedIn: boolean) {
  const [picked, setPicked] = useState<SubtitleChoice>(null);
  // the browser's memory and language are only known here, not on the server
  const ready = useSyncExternalStore(noop, () => true, () => false);
  const stored = useMemo(() => (ready ? remembered() : null), [ready]);
  const choice = picked ?? account ?? stored;
  const browserLang = ready ? navigator.language ?? "" : "";
  /** null turns subtitles off and keeps the last language for next time */
  const choose = (lang: string | null, fallback: string) => {
    const next = { on: lang !== null, lang: lang ?? choice?.lang ?? fallback };
    setPicked(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
    if (signedIn) setSubtitles(next.on, next.lang).catch(() => {});
  };
  return { choice, browserLang, ready, choose };
}

const files = new Map<string, Promise<Cue[]>>();
function loadCues(url: string) {
  let f = files.get(url);
  if (!f) {
    f = fetch(url).then(async (r) => {
      if (!r.ok) throw new Error(`Subtitles failed to load (${r.status})`);
      return parseVtt(await r.text());
    });
    f.catch(() => files.delete(url)); // try again next time
    files.set(url, f);
  }
  return f;
}

/** The words on screen, just above the episode details so buttons never cover them. */
export function SubtitleLine({ track, video, active }: { track: SubtitleTrack; video: RefObject<HTMLVideoElement | null>; active: boolean }) {
  const [cues, setCues] = useState<Cue[]>([]);
  const [text, setText] = useState("");
  useEffect(() => {
    let on = true;
    loadCues(track.url).then((c) => on && setCues(c), () => {});
    return () => {
      on = false;
    };
  }, [track.url]);
  // follow the picture frame by frame: the video's own time event only fires about four times a second
  useEffect(() => {
    if (!active || !cues.length) return;
    let id = 0;
    const tick = () => {
      if (video.current) setText(textAt(cues, video.current.currentTime));
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, [active, cues, video]);
  if (!text) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-[calc(100%-5rem)] px-[72px] text-center md:px-6">
      <p data-testid="subtitle" lang={track.lang} dir="auto" className="inline-block whitespace-pre-line text-balance rounded-[10px] bg-black/60 px-3 py-1.5 text-[17px] font-semibold leading-snug text-white md:text-[21px]">
        {text}
      </p>
    </div>
  );
}

export function SubtitlesSheet({ tracks, current, spoken, pick }: { tracks: SubtitleTrack[]; current: string | null; spoken: string; pick: (lang: string | null) => void }) {
  const row = (lang: string | null, label: string, note?: string) => (
    <button
      key={lang ?? "off"}
      role="radio"
      aria-checked={current === lang}
      onClick={() => pick(lang)}
      className={cn("flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left transition", current === lang ? "bg-white/14" : "hover:bg-white/7")}
    >
      <span lang={lang ?? undefined} className="font-medium">
        {label}
        {note && <span lang="en" className="ml-2 text-sm font-normal text-mute">{note}</span>}
      </span>
      {current === lang && <Check size={18} />}
    </button>
  );
  return (
    <div className="p-5">
      <p className="text-lg font-semibold">Subtitles</p>
      <div role="radiogroup" aria-label="Subtitles" className="no-scrollbar mt-3 max-h-[55dvh] space-y-1 overflow-y-auto pb-4">
        {row(null, "Off")}
        {tracks.map((t) => row(t.lang, languageName(t.lang), t.lang === spoken ? "Original" : undefined))}
      </div>
    </div>
  );
}
