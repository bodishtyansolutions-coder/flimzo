/**
 * The subtitle languages offered in Settings and Theater Suite. Add or remove a line to change the list.
 * An episode can carry any other language too: it still shows in the player, named by the browser's own language list.
 */
export const SUBTITLE_LANGUAGES: { code: string; name: string; english: string }[] = [
  { code: "en", name: "English", english: "English" },
  { code: "es", name: "Español", english: "Spanish" },
  { code: "pt-BR", name: "Português (Brasil)", english: "Portuguese (Brazil)" },
  { code: "fr", name: "Français", english: "French" },
  { code: "de", name: "Deutsch", english: "German" },
  { code: "it", name: "Italiano", english: "Italian" },
  { code: "ro", name: "Română", english: "Romanian" },
  { code: "pl", name: "Polski", english: "Polish" },
  { code: "tr", name: "Türkçe", english: "Turkish" },
  { code: "ar", name: "العربية", english: "Arabic" },
  { code: "hi", name: "हिन्दी", english: "Hindi" },
  { code: "id", name: "Bahasa Indonesia", english: "Indonesian" },
  { code: "ja", name: "日本語", english: "Japanese" },
  { code: "ko", name: "한국어", english: "Korean" },
];

export type SubtitleTrack = { lang: string; url: string };
/** null = the viewer never chose, so the browser's language decides. */
export type SubtitleChoice = { on: boolean; lang: string } | null;

const base = (code: string) => code.toLowerCase().split("-")[0];

/** Tidies a language tag ("pt_br" → "pt-BR"), or null when it isn't one. */
export function normalizeLang(code: string): string | null {
  try {
    const [tag] = Intl.getCanonicalLocales(code.trim().replace(/_/g, "-"));
    return tag && /^[a-z]{2,3}(-|$)/.test(tag) ? tag : null;
  } catch {
    return null;
  }
}

/** The language's name, in that language ("Español") or in English for the team. */
export function languageName(code: string, inEnglish = false): string {
  const known = SUBTITLE_LANGUAGES.find((l) => l.code === code);
  if (known) return inEnglish ? known.english : known.name;
  try {
    const name = new Intl.DisplayNames([inEnglish ? "en" : code], { type: "language" }).of(code) ?? code;
    return name.charAt(0).toUpperCase() + name.slice(1);
  } catch {
    return code;
  }
}

/** Finds the language in a file name: "es.vtt", "episode-3.pt-BR.vtt", "ep3_ro.vtt". */
export function langFromFileName(name: string): string | null {
  const stem = name.replace(/\.[^.]+$/, "");
  const m = /(?:^|[._\s-])([a-z]{2}(?:[-_][a-z]{2})?)$/i.exec(stem);
  if (!m) return null;
  const tag = normalizeLang(m[1]);
  if (!tag) return null;
  const hit = SUBTITLE_LANGUAGES.find((l) => l.code === tag) ?? SUBTITLE_LANGUAGES.find((l) => l.code === base(tag));
  if (hit) return hit.code;
  return base(tag) === "pt" ? tag : null;
}

/** Exact language first ("pt-BR"), then the same language from another region ("pt"). */
export function matchTrack<T extends { lang: string }>(tracks: T[], lang: string): T | undefined {
  return tracks.find((t) => t.lang.toLowerCase() === lang.toLowerCase()) ?? tracks.find((t) => base(t.lang) === base(lang));
}

/** Language tag of a series' spoken language, which Theater Suite stores as a word ("English"). */
export function spokenLang(language: string): string {
  const w = language.trim().toLowerCase();
  return SUBTITLE_LANGUAGES.find((l) => l.english.toLowerCase() === w || l.name.toLowerCase() === w || l.code.toLowerCase() === w)?.code ?? "en";
}

/**
 * Which subtitles to show on an episode.
 * - Chosen and available: that language. Chosen but not translated yet: the spoken language, so there is still something to read.
 * - Never chosen: subtitles start on their own only when the viewer's browser is in another language than the series and we have it.
 */
export function pickTrack(tracks: SubtitleTrack[], choice: SubtitleChoice, spoken: string, browserLang: string): SubtitleTrack | null {
  if (!tracks.length) return null;
  if (!choice) return browserLang && base(browserLang) !== base(spoken) ? matchTrack(tracks, browserLang) ?? null : null;
  if (!choice.on) return null;
  return matchTrack(tracks, choice.lang) ?? matchTrack(tracks, spoken) ?? tracks[0];
}

/** Picker order: the spoken language first, then the order of the list above, then the rest. */
export function sortTracks<T extends { lang: string }>(tracks: T[], spoken: string): T[] {
  const rank = (t: T) => {
    if (base(t.lang) === base(spoken)) return -1;
    const i = SUBTITLE_LANGUAGES.findIndex((l) => l.code === t.lang);
    return i < 0 ? 999 : i;
  };
  return [...tracks].sort((a, b) => rank(a) - rank(b));
}
