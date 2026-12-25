import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { ask } from "./assistant";
import { cues, EMPTY_CUT, type Cut } from "./cut";
import { getDb, schema } from "./db";
import { DEFAULT_LANGUAGES, LANGUAGE_CODE, languageName, SOURCE, toVtt } from "./languages";

export async function getLanguages(): Promise<string[]> {
  const [r] = await (await getDb()).select().from(schema.setting).where(eq(schema.setting.key, "languages"));
  return (r?.value as string[] | undefined) ?? DEFAULT_LANGUAGES;
}
export async function saveLanguages(list: string[]) {
  const value = [...new Set(list)].filter((l) => l !== SOURCE);
  if (value.some((l) => !LANGUAGE_CODE.test(l))) throw new Error("Write a language as a short code, such as es or pt-BR");
  if (value.length > 39) throw new Error("The site takes 40 languages at most");
  await (await getDb()).insert(schema.setting).values({ key: "languages", value }).onConflictDoUpdate({ target: schema.setting.key, set: { value } });
}

async function editOf(episodeId: string): Promise<Cut> {
  const [row] = await (await getDb()).select({ edit: schema.cut.edit }).from(schema.cut).where(eq(schema.cut.episodeId, episodeId));
  if (!row) throw new Error("Put the episode together first");
  return { ...EMPTY_CUT, ...row.edit };
}

export type LanguageState = { lang: string; name: string; ready: boolean };
/** Which languages match the words of the edit as it is now. */
export async function languagesOf(episodeId: string): Promise<LanguageState[]> {
  const [row] = await (await getDb()).select({ edit: schema.cut.edit }).from(schema.cut).where(eq(schema.cut.episodeId, episodeId));
  const all = row ? cues({ ...EMPTY_CUT, ...row.edit }) : [];
  const done = await (await getDb()).select().from(schema.translation).where(eq(schema.translation.episodeId, episodeId));
  return (await getLanguages()).map((lang) => {
    const t = done.find((d) => d.lang === lang);
    return { lang, name: languageName(lang), ready: all.length > 0 && Boolean(t) && all.every((c) => t!.words[c.text]) };
  });
}

/** Translates the lines that are new in one language. The whole episode goes along, so jokes and pronouns make sense. */
export async function translate(episodeId: string, lang: string) {
  const db = await getDb();
  const all = cues(await editOf(episodeId)).map((c) => c.text);
  if (!all.length) throw new Error("The episode has no subtitles to translate");
  const [had] = await db.select().from(schema.translation).where(and(eq(schema.translation.episodeId, episodeId), eq(schema.translation.lang, lang)));
  const lines = [...new Set(all)];
  if (lines.every((l) => had?.words[l])) return;
  const [ep] = await db.select({ title: schema.episode.title, outline: schema.episode.outline }).from(schema.episode).where(eq(schema.episode.id, episodeId));
  const { lines: out } = await ask(
    z.object({ lines: z.array(z.string().trim().min(1).max(300)).length(lines.length) }),
    `You translate subtitles of a drama series into ${languageName(lang)} (${lang}). Write what a native speaker would really say in that moment, short enough to read at a glance: no longer than the original when possible. Keep names. Keep who is formal with whom the same through the whole episode. One line in, one line out: a sentence can run over several lines, and each keeps its own part. Shape: {"lines":["…"]} with exactly ${lines.length} entries, in the same order.`,
    `EPISODE: ${ep?.title}. ${ep?.outline}\n\nLINES:\n${JSON.stringify(lines)}`,
    { room: 6000, think: "none" },
  );
  const words = { ...had?.words, ...Object.fromEntries(lines.map((l, i) => [l, out[i]])) };
  await db.insert(schema.translation).values({ episodeId, lang, words, at: new Date() }).onConflictDoUpdate({ target: [schema.translation.episodeId, schema.translation.lang], set: { words, at: new Date() } });
}

/** Every language that is missing, four at a time. One that fails does not stop the others. */
export async function translateAll(episodeId: string) {
  const open = (await languagesOf(episodeId)).filter((l) => !l.ready);
  const bad: { name: string; why: string }[] = [];
  const next = async (): Promise<void> => {
    const l = open.shift();
    if (!l) return;
    await translate(episodeId, l.lang).catch((e) => void bad.push({ name: l.name, why: e instanceof Error ? e.message : "failed" }));
    return next();
  };
  await Promise.all([1, 2, 3, 4].map(next));
  if (bad.length) throw new Error(`${bad.map((b) => b.name).join(", ")}: ${bad[0].why}`);
}

/** The subtitle files of an episode, the spoken language first. */
export async function subtitleFiles(episodeId: string) {
  const all = cues(await editOf(episodeId));
  const done = await (await getDb()).select().from(schema.translation).where(eq(schema.translation.episodeId, episodeId));
  const wanted = await getLanguages();
  return [{ lang: SOURCE, vtt: toVtt(all, SOURCE) }, ...done.filter((d) => wanted.includes(d.lang)).map((d) => ({ lang: d.lang, vtt: toVtt(all, d.lang, d.words) }))].filter((f): f is { lang: string; vtt: string } => f.vtt !== null);
}
