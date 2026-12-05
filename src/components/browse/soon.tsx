import Link from "next/link";
import { BellRing } from "@/components/icons";
import { Poster } from "../poster";
import { Rail } from "./rail";

type Soon = { id: string; slug: string; title: string; poster: string; accent: string; releaseAt: Date | null; waiting: number };

export function ComingSoonRail({ items }: { items: Soon[] }) {
  if (!items.length) return null;
  return (
    <Rail title="Coming soon">
      {items.map((x) => (
        <Link key={x.id} href={`/series/${x.slug}`} className="group flex h-[150px] w-[78vw] sm:h-[170px] sm:w-[330px] shrink-0 snap-start overflow-hidden rounded-[12px] bg-ink-3 transition-colors hover:bg-ink-4">
          <div className="flex flex-1 flex-col p-4">
            {x.releaseAt ? (
              <>
                <p className="text-[2.6rem] font-semibold leading-none tracking-[-0.04em]">{x.releaseAt.getDate()}</p>
                <p className="mt-1 text-[15px] text-white/78">{x.releaseAt.toLocaleDateString("en-US", { month: "long" })}</p>
              </>
            ) : (
              <p className="text-[2.2rem] font-semibold leading-none tracking-[-0.04em]">Soon</p>
            )}
            <p className="mt-auto flex items-center gap-1.5 text-xs text-white/56"><BellRing size={13} /> {x.waiting.toLocaleString()} waiting</p>
          </div>
          <Poster src={x.poster} title={x.title} accent={x.accent} showTitle={false} className="aspect-[2/3] h-full" sizes="120px" />
        </Link>
      ))}
    </Rail>
  );
}
