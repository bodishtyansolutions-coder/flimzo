"use client";
import { Broadcast, ChartBar, Flask, FilmReel, FilmSlate, MapPin, MusicNotes, Plugs, SignOut, UsersThree } from "@phosphor-icons/react";
import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { signOut } from "@/lib/actions";

const ITEMS = [
  { href: "/", label: "Live", icon: Broadcast },
  { href: "/create", label: "Create", icon: FilmReel },
  { href: "/series", label: "Series", icon: FilmSlate, also: "/episodes" },
  { href: "/characters", label: "Characters", icon: UsersThree },
  { href: "/locations", label: "Locations", icon: MapPin },
  { href: "/sounds", label: "Sounds", icon: MusicNotes },
  { href: "/test", label: "Model test", icon: Flask },
  { href: "/costs", label: "Costs", icon: ChartBar },
  { href: "/connections", label: "Connections", icon: Plugs },
];

export function Nav() {
  const path = usePathname();
  // keeps production moving from every screen; these three already ask by themselves
  const asks = ["/", "/create", "/test"].includes(path);
  useEffect(() => {
    if (asks) return;
    const t = setInterval(() => void fetch("/api/live?only=nothing", { cache: "no-store" }).catch(() => {}), 3000);
    return () => clearInterval(t);
  }, [asks]);
  return (
    <nav aria-label="Studio" className="sticky top-0 z-20 flex border-b border-line bg-black md:h-dvh md:w-52 md:shrink-0 md:flex-col md:border-b-0 md:border-r">
      <Link href="/" className="hidden items-center gap-2.5 px-5 py-6 text-[0.9375rem] font-semibold md:flex">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" width={26} height={26} className="rounded-md ring-1 ring-white/15" /> Flimza Studio
      </Link>
      <ul className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto p-2 [scrollbar-width:none] md:flex-col md:px-3 md:py-0">
        {ITEMS.map(({ href, label, icon: Icon, also }) => {
          const on = href === "/" ? path === "/" : path.startsWith(href) || Boolean(also && path.startsWith(also));
          return (
            <li key={href} className="shrink-0">
              <Link href={href} aria-current={on ? "page" : undefined} className={clsx("flex h-10 items-center gap-2.5 rounded-lg px-3 font-medium", on ? "bg-white/10 text-white" : "text-soft hover:bg-white/5 hover:text-white")}>
                <Icon size={18} weight={on ? "fill" : "regular"} aria-hidden /> {label}
              </Link>
            </li>
          );
        })}
      </ul>
      <form action={signOut} className="p-2 md:p-3">
        <button className="btn btn-quiet w-full md:justify-start" aria-label="Sign out"><SignOut size={18} aria-hidden /> <span className="hidden md:inline">Sign out</span></button>
      </form>
    </nav>
  );
}
