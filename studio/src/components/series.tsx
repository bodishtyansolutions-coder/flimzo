"use client";
import { Plus } from "@phosphor-icons/react";
import clsx from "clsx";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addEpisode, addSeason, createSeries, planEpisodes, saveSeason, saveSeries } from "@/lib/actions";
import type { Direction } from "@/lib/direction";
import type { Reading } from "@/lib/db/schema";
import type { Have } from "@/lib/script-file";
import { LookBar } from "./look";
import { Autopilot, type PilotRow } from "./pilot";
import { ImportScripts, Score, SeasonTeam, type Brief } from "./team";
import { Field, Note, useAct } from "./ui";

export function NewSeries() {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const router = useRouter();
  const { busy, run, note } = useAct();
  if (!open) return <button className="btn" onClick={() => setOpen(true)}><Plus size={16} aria-hidden /> New series</button>;
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); run(() => createSeries(title), (r) => router.push(`/series/${r.id}`)); }}>
      <input autoFocus aria-label="Title" placeholder="Title" className="field w-56" value={title} onChange={(e) => setTitle(e.target.value)} />
      <button className="btn btn-main" disabled={busy || !title.trim()}>Create</button><Note note={note} />
    </form>
  );
}

type Series = { id: string; title: string; motto: string; logline: string; story: string; style: string; rules: string; direction: Direction };
type Season = { id: string; number: number; title: string; tagline: string; summary: string; twist: string; planned: number; site: string | null; reading: (Reading & { at: string }) | null };
type Episode = { id: string; number: number; title: string; hook: string; outline: string; cliffhanger: string; cast: string[]; scenes: number; review: Brief | null };
type Look = { id: string; name: string; type: "character" | "location" };

export function SeriesPlan({ series, seasons, season, episodes, assets, canWrite, paidOn, have, connected, pilots }: { connected: string[]; pilots: PilotRow[]; series: Series; seasons: Season[]; season: Season | null; episodes: Episode[]; assets: Look[]; canWrite: boolean; paidOn: boolean; have: Have }) {
  const router = useRouter();
  const { busy, run, note } = useAct();
  const people = assets.filter((a) => a.type === "character");
  return (
    <>
      <header className="mt-3">
        <h1 className="text-3xl font-semibold tracking-tight">{series.title}</h1>
        {series.motto && <p className="mt-0.5 text-soft">{series.motto}</p>}
        {series.logline && <p className="mt-2 max-w-prose text-soft">{series.logline}</p>}
      </header>
      <details className="panel mt-5 p-4"><summary className="font-semibold">Story, style and rules</summary><StoryForm series={series} /></details>

      <nav aria-label="Seasons" className="mt-6 flex gap-1.5 overflow-x-auto border-b border-line pb-3 [scrollbar-width:none]">
        {seasons.map((s) => <Link key={s.id} href={`/series/${series.id}?season=${s.number}`} scroll={false} aria-current={s.id === season?.id ? "page" : undefined} className={clsx("btn btn-quiet shrink-0", s.id === season?.id && "!bg-white/10 !text-white")}><span className="num text-mute">{s.number}</span> {s.title}</Link>)}
        <button className="btn btn-quiet shrink-0" disabled={busy} onClick={() => run(() => addSeason(series.id))}><Plus size={16} aria-hidden /> Season</button>
      </nav>

      {season && (
        <section className="mt-5" aria-label={season.title}>
          <details className="panel p-4"><summary><span className="font-semibold">{season.title}</span>{season.tagline && <span className="text-mute"> {season.tagline}</span>}</summary><SeasonForm key={season.id} season={season} /></details>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <h2 className="font-semibold">Episodes <span className="num ml-1 font-normal text-mute">{episodes.length} of {season.planned} planned</span></h2>
            <ImportScripts seriesId={series.id} season={season.number} have={have}>
              <Note note={note} />
              {canWrite && <button className="btn" disabled={busy} onClick={() => run(() => planEpisodes(season.id, 5))}>{busy ? "Writing, a few minutes" : "Write the next 5"}</button>}
              <button className="btn btn-main" disabled={busy} onClick={() => run(() => addEpisode(season.id), (r) => router.push(`/episodes/${r.id}`))}><Plus size={16} aria-hidden /> Episode</button>
            </ImportScripts>
          </div>
          {!canWrite && <p className="mt-1 text-[0.8125rem] text-mute">Connect DeepSeek to have episodes drafted from the season story.</p>}
          {episodes.length > 0 && <SeasonTeam key={`${season.id}-${episodes.length}`} seasonId={season.id} episodes={episodes} reading={season.reading} connected={canWrite} paidOn={paidOn} />}
          {season && <Autopilot key={`auto-${season.id}`} seasonId={season.id} site={season.site ?? ""} episodes={episodes} rows={pilots} connected={connected} paidOn={paidOn} />}
          {!episodes.length ? <p className="panel mt-3 px-5 py-10 text-center text-soft">No episodes yet. Add the first one.</p> : (
            <>
              <ol className="mt-3 grid gap-3 lg:grid-cols-2">
                {episodes.map((e) => (
                  <li key={e.id}><Link href={`/episodes/${e.id}`} className="panel flex h-full gap-4 p-4 transition-colors hover:border-white/25">
                    <span className="num w-7 shrink-0 text-2xl font-semibold leading-tight text-white/45">{e.number}</span>
                    <span className="min-w-0 flex-1"><span className="flex justify-between gap-3"><span className="truncate font-semibold">{e.title}</span><span className="num flex shrink-0 gap-2 text-mute">{e.review?.state === "working" ? "In work" : <Score value={e.review?.score ?? null} />}{e.scenes ? `${e.scenes} ${e.scenes === 1 ? "scene" : "scenes"}` : "No script"}</span></span>
                      <span className="mt-1 line-clamp-3 text-soft">{e.outline || e.hook || "No outline yet"}</span>{e.cliffhanger && <span className="mt-1.5 line-clamp-2 text-mute">Ends on: {e.cliffhanger}</span>}</span>
                  </Link></li>
                ))}
              </ol>
              {people.length > 0 && <Presence people={people} episodes={episodes} />}
            </>
          )}
        </section>
      )}
    </>
  );
}

/** Who appears in which episode, to spot someone who vanished from the story. */
function Presence({ people, episodes }: { people: Look[]; episodes: Episode[] }) {
  return (
    <section className="mt-8"><h2 className="font-semibold">Who appears where</h2>
      <div className="panel mt-3 overflow-x-auto"><table className="num text-[0.8125rem]"><thead><tr><th className="sticky left-0 bg-panel px-4 py-2 text-left font-normal text-mute">Character</th>{episodes.map((e) => <th key={e.id} className="min-w-8 px-1 font-normal text-mute" title={e.title}>{e.number}</th>)}<th className="px-4 font-normal text-mute">Total</th></tr></thead>
        <tbody>{people.map((p) => <tr key={p.id} className="border-t border-line"><th scope="row" className="sticky left-0 whitespace-nowrap bg-panel px-4 py-1.5 text-left font-medium">{p.name}</th>{episodes.map((e) => <td key={e.id} className="px-1 text-center">{e.cast.includes(p.id) && <span className="inline-block size-3.5 rounded bg-accent align-middle" role="img" aria-label="Yes" />}</td>)}<td className="px-4 text-center text-soft">{episodes.filter((e) => e.cast.includes(p.id)).length}</td></tr>)}</tbody></table></div>
    </section>
  );
}

function StoryForm({ series }: { series: Series }) {
  const { id, title, motto, logline, story, style, rules, direction } = series;
  const [v, setV] = useState({ title, motto, logline, story, style, rules, direction });
  const { busy, run, note } = useAct();
  const set = (k: Exclude<keyof typeof v, "direction">) => (x: string) => setV((o) => ({ ...o, [k]: x }));
  return (
    <form className="mt-4 grid gap-4 lg:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run(() => saveSeries(id, v), undefined, "Saved"); }}>
      <Field label="Title" value={v.title} onChange={set("title")} /><Field label="Motto" value={v.motto} onChange={set("motto")} />
      <Field label="In one or two sentences" value={v.logline} onChange={set("logline")} rows={3} /><Field label="Picture style, added to every shot" value={v.style} onChange={set("style")} rows={3} />
      <div className="lg:col-span-2"><p className="label">Look every scene starts from</p><LookBar scope="scene" value={v.direction} onChange={(d) => setV((o) => ({ ...o, direction: d }))} /></div>
      <Field label="The whole story" value={v.story} onChange={set("story")} rows={6} /><Field label="Rules of this world" value={v.rules} onChange={set("rules")} rows={6} />
      <div className="flex items-center gap-3"><button className="btn btn-main" disabled={busy}>Save</button><Note note={note} /></div>
    </form>
  );
}

function SeasonForm({ season }: { season: Season }) {
  const [v, setV] = useState({ title: season.title, tagline: season.tagline, summary: season.summary, twist: season.twist, planned: String(season.planned) });
  const { busy, run, note } = useAct();
  const set = (k: keyof typeof v) => (x: string) => setV((o) => ({ ...o, [k]: x }));
  return (
    <form className="mt-4 grid gap-4 lg:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run(() => saveSeason(season.id, { ...v, planned: Number(v.planned) }), undefined, "Saved"); }}>
      <Field label="Title" value={v.title} onChange={set("title")} /><Field label="Tagline" value={v.tagline} onChange={set("tagline")} />
      <Field label="What happens" value={v.summary} onChange={set("summary")} rows={5} /><Field label="Final twist" value={v.twist} onChange={set("twist")} rows={5} />
      <Field label="Episodes in this season" value={v.planned} onChange={set("planned")} />
      <div className="flex items-end gap-3"><button className="btn btn-main" disabled={busy}>Save</button><Note note={note} /></div>
    </form>
  );
}
