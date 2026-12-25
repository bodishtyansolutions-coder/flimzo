"use client";
import { LockSimple, MapPin, Plus, User } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createAsset } from "@/lib/actions";
import { Note, useAct } from "./ui";

export type AssetCard = { id: string; name: string; role: string; locked: boolean; picture: string | null; pictures: number };

export function AssetList({ type, groups }: { type: "character" | "location"; groups: { id: string; title: string; items: AssetCard[] }[] }) {
  const word = type === "character" ? "character" : "location";
  const Icon = type === "character" ? User : MapPin;
  return (
    <>
      {groups.map((g) => (
        <section key={g.id} className="mt-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">{g.title} <span className="ml-1 font-normal text-mute num">{g.items.filter((i) => i.locked).length} of {g.items.length} locked</span></h2>
            <Add seriesId={g.id} type={type} word={word} />
          </div>
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
            {g.items.map((a) => (
              <li key={a.id}>
                <Link href={`/assets/${a.id}`} className="panel block overflow-hidden transition-colors hover:border-white/25">
                  <span className="grid aspect-[4/5] place-items-center overflow-hidden bg-raised">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {a.picture ? <img src={a.picture} alt="" className="h-full w-full object-cover object-top" /> : <Icon size={34} className="text-white/25" aria-hidden />}
                  </span>
                  <span className="block p-3">
                    <span className="flex items-center gap-1.5 font-semibold">{a.locked && <LockSimple size={14} weight="fill" className="shrink-0 text-good" aria-label="Locked" />}<span className="truncate">{a.name}</span></span>
                    <span className="mt-0.5 line-clamp-2 min-h-[2.4em] text-[0.8125rem] leading-snug text-mute">{a.role || (a.pictures ? `${a.pictures} pictures` : "No pictures yet")}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {!g.items.length && <p className="mt-2 text-mute">No {word}s yet.</p>}
        </section>
      ))}
    </>
  );
}

function Add({ seriesId, type, word }: { seriesId: string; type: "character" | "location"; word: string }) {
  const [name, setName] = useState("");
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { busy, run, note } = useAct();
  if (!open) return <button className="btn" onClick={() => setOpen(true)}><Plus size={16} aria-hidden /> Add {word}</button>;
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); run(() => createAsset(seriesId, type, name), (r) => router.push(`/assets/${r.id}`)); }}>
      <input autoFocus aria-label={`Name of the ${word}`} placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} className="field w-52" />
      <button className="btn btn-main" disabled={busy || !name.trim()}>Add</button>
      <Note note={note} />
    </form>
  );
}
