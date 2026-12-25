/** Subtitle languages. The words shown on screen are always the ones in the edit; these are made from them. */
export const SOURCE = "en";
export const DEFAULT_LANGUAGES = ["es", "pt-BR", "fr", "de", "it", "ro", "pl", "tr", "ar", "hi", "id", "ja", "ko"];
export const LANGUAGE_CODE = /^[a-z]{2,3}(-[A-Z][a-z]{3})?(-[A-Z]{2})?$/;
export const languageName = (code: string) => {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
};

const stamp = (t: number) => {
  const ms = Math.max(0, Math.round(t * 1000));
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(ms / 3600e3))}:${p(Math.floor(ms / 60e3) % 60)}:${p(Math.floor(ms / 1000) % 60)}.${p(ms % 1000, 3)}`;
};
/** At most two lines, broken near the middle. Languages written without spaces are broken by length. */
export function twoLines(text: string, lang: string) {
  const dense = /^(ja|ko|zh|th)/.test(lang);
  const max = dense ? 18 : 38;
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const middle = t.length / 2;
  const spaces = [...t.matchAll(/ /g)].map((m) => m.index);
  if (spaces.length) {
    const at = spaces.reduce((a, b) => (Math.abs(b - middle) < Math.abs(a - middle) ? b : a));
    return `${t.slice(0, at)}\n${t.slice(at + 1)}`;
  }
  const marks = [...t.matchAll(/[、。，！？]/g)].map((m) => m.index + 1).filter((i) => i < t.length);
  const at = marks.length ? marks.reduce((a, b) => (Math.abs(b - middle) < Math.abs(a - middle) ? b : a)) : Math.round(middle);
  return `${t.slice(0, at)}\n${t.slice(at)}`;
}
/** A WebVTT file. Null when a line has no translation yet. */
export function toVtt(cues: { from: number; to: number; text: string }[], lang: string, words?: Record<string, string>): string | null {
  const said = cues.map((c) => (words ? words[c.text] : c.text));
  if (!cues.length || said.some((s) => !s)) return null;
  const safe = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `WEBVTT\n\n${cues.map((c, i) => `${stamp(c.from)} --> ${stamp(c.to)}\n${safe(twoLines(said[i]!, lang))}\n`).join("\n")}`;
}
