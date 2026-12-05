import Link from "next/link";
import { cn } from "@/lib/utils";

/** The Flimzo wordmark: plain lowercase type, nothing else. */
export function Wordmark({ className }: { className?: string }) {
  return <span className={cn("select-none text-[1.75rem] font-bold leading-none tracking-[-0.06em] text-white", className)}>flimzo</span>;
}

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center", className)} aria-label="Flimzo home">
      <Wordmark />
    </Link>
  );
}

/** Small corner badge used on artwork, like a channel bug. */
export function Bug({ className }: { className?: string }) {
  return (
    <span className={cn("grid size-7 place-items-center rounded-b-[6px] bg-violet text-[15px] font-bold leading-none tracking-[-0.06em] text-white", className)} aria-hidden>
      f
    </span>
  );
}
