"use client";
import { useState } from "react";
import { Trash2, Upload, Loader2 } from "@/components/icons";
import { SUBTITLE_LANGUAGES, langFromFileName, languageName, type SubtitleTrack } from "@/lib/languages";
import { parseVtt } from "@/lib/vtt";
import { uploadFile } from "./upload";
import { inputCls } from "./ui";
import { cn } from "@/lib/utils";

/** The subtitle files of one episode, one per language. Many files can be added at once; the file name says the language. */
export function SubtitleFiles({ value, onChange }: { value: SubtitleTrack[]; onChange: (change: (list: SubtitleTrack[]) => SubtitleTrack[]) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const add = async (picked: FileList | null) => {
    if (!picked?.length) return;
    const list = [...picked];
    setErr(null);
    setBusy(true);
    const problems: string[] = [];
    for (const f of list) {
      try {
        if (!parseVtt(await f.text()).length) throw new Error("no subtitle lines found in this file");
        const url = await uploadFile(f, "subtitle");
        const lang = langFromFileName(f.name) ?? "";
        // a new file for a language we have replaces the old one
        onChange((now) => [...now.filter((t) => !lang || t.lang !== lang), { lang, url }]);
      } catch (e) {
        problems.push(`${f.name}: ${(e as Error).message}`);
      }
    }
    setBusy(false);
    if (problems.length) setErr(problems.join(" · "));
  };
  return (
    <div className="sm:col-span-3">
      <div className="flex items-end justify-between gap-3">
        <p className="text-sm text-white/60">
          Subtitles <span className="ml-1 text-xs text-white/35">.vtt files named by language, like es.vtt or ep3.pt-BR.vtt</span>
        </p>
        <label className="btn btn-glass btn-sm cursor-pointer gap-1.5">
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Add files
          <input type="file" accept=".vtt,text/vtt" multiple disabled={busy} className="hidden" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
        </label>
      </div>
      {value.length > 0 && (
        <div className="mt-2 space-y-2">
          {value.map((t, i) => (
            <div key={t.url + i} className="flex gap-2">
              <select value={t.lang} onChange={(e) => { const lang = e.target.value; onChange((now) => now.map((x, k) => (k === i ? { ...x, lang } : x))); }} aria-label="Subtitle language" className={cn(inputCls, "max-w-[190px] shrink-0", !t.lang && "border-[#f5c451]/60")}>
                {!t.lang && <option value="" className="bg-black">Pick a language</option>}
                {t.lang && !SUBTITLE_LANGUAGES.some((l) => l.code === t.lang) && <option value={t.lang} className="bg-black">{languageName(t.lang, true)}</option>}
                {SUBTITLE_LANGUAGES.map((l) => <option key={l.code} value={l.code} className="bg-black">{l.english}</option>)}
              </select>
              <input value={t.url} readOnly aria-label="Subtitle file" className={cn(inputCls, "min-w-0 text-white/50")} />
              <button type="button" onClick={() => onChange((now) => now.filter((_, k) => k !== i))} aria-label={`Remove ${t.lang ? languageName(t.lang, true) : "this"} subtitles`} className="grid size-[46px] shrink-0 place-items-center rounded-[10px] text-white/50 hover:bg-white/5 hover:text-white">
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
      {err && <p className="mt-2 text-sm text-bad">{err}</p>}
    </div>
  );
}
