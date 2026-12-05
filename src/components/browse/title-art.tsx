import { cn } from "@/lib/utils";

/** Series title: the uploaded title-logo when there is one, else big type. */
export function TitleArt({ title, logo, className, imgClassName, as: Tag = "h2" }: { title: string; logo?: string | null; className?: string; imgClassName?: string; as?: "h1" | "h2" | "p" }) {
  if (logo)
    return (
      <Tag className={className?.replace(/text-\S+|uppercase|leading-\S+|tracking-\S+|font-\S+/g, "")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo} alt={title} className={cn("max-h-[clamp(4rem,9vw,8rem)] w-auto max-w-[min(80%,420px)] object-contain object-left drop-shadow-[0_8px_30px_rgba(0,0,0,0.6)]", imgClassName)} />
      </Tag>
    );
  return <Tag className={className}>{title}</Tag>;
}
