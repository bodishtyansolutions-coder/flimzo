import { avatarBg } from "@/lib/avatar";
import { cn } from "@/lib/utils";

export function Avatar({ name, color, size = 32, className }: { name: string; color?: string | null; size?: number; className?: string }) {
  return (
    <span
      className={cn("grid shrink-0 place-items-center rounded-full font-semibold text-white", color === "white" || color === "amber" ? "text-black" : "", className)}
      style={{ width: size, height: size, background: avatarBg(color), fontSize: size * 0.4 }}
      aria-hidden
    >
      {(name.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}
