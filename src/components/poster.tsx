"use client";
import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/utils";

/** Poster art with a designed fallback so cards always look finished. */
export function Poster({
  src,
  title,
  accent = "#ff5a5f",
  className,
  sizes = "(max-width: 768px) 40vw, 220px",
  priority,
  showTitle = true,
}: {
  src: string;
  title: string;
  accent?: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
  showTitle?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  return (
    <div
      // a caller that positions the poster itself (absolute/fixed) must win over the default "relative"
      className={cn(/\b(absolute|fixed|sticky)\b/.test(className ?? "") ? "" : "relative", "overflow-hidden bg-ink-3", className)}
      style={{
        backgroundImage: `radial-gradient(120% 80% at 20% 0%, ${accent}66, transparent 60%), radial-gradient(100% 70% at 100% 100%, ${accent}33, transparent 60%), linear-gradient(180deg, #1a1a26, #0b0b12)`,
      }}
    >
      {!failed && src && (
        <Image
          src={src}
          unoptimized={!/^\/|picsum\.photos|supabase\.co|image\.mux\.com/.test(src)}
          alt={title}
          fill
          sizes={sizes}
          priority={priority}
          // a priority image can finish loading before the page is interactive, so onLoad never fires: check on mount too
          ref={(img) => {
            if (!img?.complete) return;
            if (img.naturalWidth > 0) setLoaded(true);
            else setFailed(true);
          }}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={cn("object-cover transition-opacity duration-700", loaded ? "opacity-100" : "opacity-0")}
        />
      )}
      {showTitle && (
        <>
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
          <div className="absolute inset-x-3 bottom-3">
            <p className="text-balance text-[0.95rem] font-semibold uppercase leading-[1.05] tracking-tight drop-shadow-lg">{title}</p>
          </div>
        </>
      )}
    </div>
  );
}
