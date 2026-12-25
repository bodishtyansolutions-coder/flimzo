"use client";
import { useState, useTransition } from "react";
import { savePref } from "@/lib/actions";
import { setLanguage, setParental } from "@/lib/account";
import { openCookieSettings } from "@/lib/consent";
import { Section, Toggle, Saved } from "./ui";
import { cn } from "@/lib/utils";
import { SUBTITLE_LANGUAGES, languageName, matchTrack } from "@/lib/languages";

type P = {
  autoplayNext: boolean;
  autoplayPreviews: boolean;
  subtitles: boolean;
  dataSaver: boolean;
  emailNewEpisodes: boolean;
  emailOffers: boolean;
  emailFounder: boolean;
  language: string;
  subtitleLanguage: string;
  maturityLimit: string;
  hasPin: boolean;
};

const LANGS: [string, string][] = [
  ["en", "English"], ["es", "Español"], ["pt", "Português"], ["fr", "Français"], ["de", "Deutsch"],
  ["it", "Italiano"], ["ro", "Română"], ["tr", "Türkçe"], ["ja", "日本語"], ["ko", "한국어"],
];
const subtitleLangs = (current: string): [string, string][] => {
  const list = SUBTITLE_LANGUAGES.map((l): [string, string] => [l.code, l.name]);
  return list.some(([c]) => c === current) ? list : [...list, [current, languageName(current)]];
};
const RATINGS: [string, string][] = [
  ["7+", "Kids · 7+"], ["13+", "Teens · 13+"], ["16+", "Older teens · 16+"], ["18+", "Everything · 18+"],
];

export function SettingsForms(init: P) {
  // "pt" saved before the list had "pt-BR" shows as "pt-BR"
  const [p, setP] = useState(() => ({ ...init, subtitleLanguage: matchTrack(SUBTITLE_LANGUAGES.map((l) => ({ lang: l.code })), init.subtitleLanguage)?.lang ?? init.subtitleLanguage }));
  const [saved, setSaved] = useState<string | null>(null);
  const flash = (k: string) => {
    setSaved(k);
    setTimeout(() => setSaved((x) => (x === k ? null : x)), 1600);
  };
  const toggle = (k: keyof P, group: string) => async (v: boolean) => {
    setP((x) => ({ ...x, [k]: v }));
    const r = await savePref(k as never, v);
    if (r.ok) flash(group);
    else setP((x) => ({ ...x, [k]: !v }));
  };
  return (
    <>
      <Section title="Playback" desc="How episodes and previews play on this account.">
        <div className="-my-3 divide-y divide-white/[0.06]">
          <Toggle label="Autoplay next episode" desc="Roll straight into the next episode when one ends." on={p.autoplayNext} onChange={toggle("autoplayNext", "play")} />
          <Toggle label="Autoplay previews" desc="Play trailers while you browse and in For You." on={p.autoplayPreviews} onChange={toggle("autoplayPreviews", "play")} />
          <Toggle label="Subtitles on by default" on={p.subtitles} onChange={toggle("subtitles", "play")} />
          <Toggle label="Data saver" desc="Stream in lower quality on mobile data." on={p.dataSaver} onChange={toggle("dataSaver", "play")} />
        </div>
        <div className="mt-3 h-4 text-right"><Saved show={saved === "play"} /></div>
      </Section>

      <Section title="Language" desc="Pick the language for menus and subtitles.">
        <div className="grid gap-4 sm:grid-cols-2">
          {(["language", "subtitleLanguage"] as const).map((k) => (
            <label key={k} className="block">
              <span className="text-sm text-white/50">{k === "language" ? "Display language" : "Subtitle language"}</span>
              <select
                value={p[k]}
                onChange={async (e) => {
                  const val = e.target.value;
                  setP((x) => ({ ...x, [k]: val, ...(k === "subtitleLanguage" ? { subtitles: true } : {}) }));
                  if ((await setLanguage(k, val)).ok) flash("lang");
                }}
                className="input-line mt-2 appearance-none"
              >
                {(k === "language" ? LANGS : subtitleLangs(p.subtitleLanguage)).map(([c, n]) => <option key={c} value={c} className="bg-black">{n}</option>)}
              </select>
            </label>
          ))}
        </div>
        <p className="mt-3 flex justify-between text-xs text-white/40">
          <span>You can also switch subtitles while you watch. If an episode isn&apos;t translated yet, you see its original language.</span>
          <Saved show={saved === "lang"} />
        </p>
      </Section>

      <Section title="Notifications" desc="You always get in-app alerts for new episodes from your list and replies to your comments.">
        <div className="-my-3 divide-y divide-white/[0.06]">
          <Toggle label="Email me about new episodes" desc="From series in My List and ones you set reminders for." on={p.emailNewEpisodes} onChange={toggle("emailNewEpisodes", "mail")} />
          <Toggle label="Offers and news from Flimza" desc="Occasional deals on coins and the Pass. Never more than one a week." on={p.emailOffers} onChange={toggle("emailOffers", "mail")} />
          <Toggle label="Emails from George" desc="Our founder writes now and then: what to watch, what we are making next, and the occasional offer." on={p.emailFounder} onChange={toggle("emailFounder", "mail")} />
        </div>
        <div className="mt-3 h-4 text-right"><Saved show={saved === "mail"} /></div>
      </Section>

      <Parental p={p} setP={setP} />

      <Section title="Cookies" desc="Change what this browser is allowed to store.">
        <button onClick={openCookieSettings} className="btn btn-glass btn-sm">Cookie settings</button>
      </Section>
    </>
  );
}

function Parental({ p, setP }: { p: P; setP: React.Dispatch<React.SetStateAction<P>> }) {
  const [limit, setLimit] = useState(p.maturityLimit);
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  const needsPin = limit !== "18+" && !p.hasPin;
  return (
    <Section title="Parental controls" desc="Set the highest maturity rating this account can watch. Anything above it asks for your PIN.">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {RATINGS.map(([v, l]) => (
          <button
            key={v}
            onClick={() => setLimit(v)}
            aria-pressed={limit === v}
            className={cn("rounded-[12px] border px-3 py-3 text-left text-sm transition-colors", limit === v ? "border-accent bg-accent/10" : "border-white/10 hover:border-white/25")}
          >
            <span className="block text-lg font-semibold">{v}</span>
            <span className="text-xs text-white/50">{l.split(" · ")[0]}</span>
          </button>
        ))}
      </div>
      <form
        className="mt-5 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setMsg(null);
          start(async () => {
            const r = await setParental(limit, pin || null);
            if (r.ok) {
              setP((x) => ({ ...x, maturityLimit: limit, hasPin: limit === "18+" ? false : x.hasPin || !!pin }));
              setPin("");
              setMsg({ ok: true, t: limit === "18+" ? "Parental controls are off." : `Locked above ${limit}.` });
            } else setMsg({ ok: false, t: r.error });
          })
        }}
      >
        {limit !== "18+" && (
          <label className="block">
            <span className="text-sm text-white/50">{p.hasPin ? "New PIN (optional)" : "4-digit PIN"}</span>
            <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" autoComplete="off" placeholder="••••" className="input-line mt-2 w-32 text-center tracking-[0.5em]" required={needsPin} />
          </label>
        )}
        <button disabled={pending || (limit === p.maturityLimit && !pin)} className="btn btn-brand h-12 px-6">Save</button>
        {msg && <p className={cn("text-sm", msg.ok ? "text-good" : "text-bad")}>{msg.t}</p>}
      </form>
    </Section>
  );
}
