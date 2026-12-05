"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveArtwork } from "@/lib/studio";
import { AssetField } from "./asset-field";
import { Panel, useFlash, Flash } from "./ui";
import { Poster } from "../poster";
import { TitleArt } from "../browse/title-art";

type Art = { poster: string; backdrop: string; logo: string; trailerUrl: string };

export function ArtworkForm({ id, title, tagline, accent, init }: { id: string; title: string; tagline: string; accent: string; init: Art }) {
  const router = useRouter();
  const [a, setA] = useState(init);
  const [msg, setMsg] = useFlash();
  const save = (field: keyof Art) => async (url: string) => {
    const r = await saveArtwork(id, field, url);
    if (r.ok) {
      setA((x) => ({ ...x, [field]: url }));
      setMsg({ ok: true, t: url ? "Saved and live on the platform." : "Removed." });
      router.refresh();
    } else setMsg({ ok: false, t: r.error });
  };
  return (
    <div className="space-y-5">
      <Panel title="Artwork" desc="Upload once, used everywhere: cards, the hero carousel, the series page, the For You feed, notifications and link previews." action={<Flash msg={msg} />}>
        <div className="grid gap-6 md:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)]">
          <AssetField label="Poster" hint="2:3 vertical · 1080×1620 · JPG/PNG/WebP" kind="poster" value={a.poster} aspect="2/3" accept="image/*" onChange={save("poster")} />
          <div className="space-y-6">
            <AssetField label="Wide image" hint="16:9 · 1920×1080 · no text in the image" kind="backdrop" value={a.backdrop} aspect="16/9" accept="image/*" onChange={save("backdrop")} />
            <AssetField label="Title logo" hint="transparent PNG or SVG · replaces the typed title" kind="logo" value={a.logo} aspect="3/1" accept="image/png,image/svg+xml,image/webp" onChange={save("logo")} />
          </div>
        </div>
      </Panel>
      <Panel title="Trailer" desc="Plays in the For You feed and on hover. Vertical 9:16 MP4 under 60 seconds works best.">
        <div className="max-w-xs">
          <AssetField label="Trailer video" hint="MP4 · H.264" kind="trailer" value={a.trailerUrl} aspect="9/16" accept="video/*" onChange={save("trailerUrl")} />
        </div>
      </Panel>
      <Panel title="Preview" desc="How it looks on the platform right now.">
        <div className="grid gap-5 lg:grid-cols-[180px_1fr]">
          <div>
            <p className="mb-2 text-xs text-white/40">Card</p>
            <div className="relative aspect-[2/3] overflow-hidden rounded-[12px]"><Poster src={a.poster} title={title} accent={accent} className="size-full" sizes="180px" /></div>
          </div>
          <div>
            <p className="mb-2 text-xs text-white/40">Hero</p>
            <div className="relative aspect-[16/8] overflow-hidden rounded-[16px] border border-white/8">
              <Poster src={a.backdrop} title={title} accent={accent} showTitle={false} className="absolute inset-0" sizes="60vw" />
              <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/40 to-transparent" />
              <div className="absolute bottom-6 left-6 max-w-[60%]">
                <TitleArt title={title} logo={a.logo} className="text-[clamp(1.5rem,3vw,2.6rem)] font-semibold uppercase leading-[0.9] tracking-[-0.04em]" imgClassName="max-h-24" />
                <p className="mt-2 text-sm text-white/70">{tagline}</p>
              </div>
            </div>
          </div>
        </div>
      </Panel>
    </div>
  );
}
