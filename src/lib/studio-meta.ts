export const STATUS_META: Record<string, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-white/10 text-white/70" },
  scheduled: { label: "Scheduled", cls: "bg-[#f5c451]/15 text-[#f5c451]" },
  coming_soon: { label: "Coming soon", cls: "bg-accent/20 text-[#8fb3ff]" },
  published: { label: "Live", cls: "bg-good/15 text-good" },
  archived: { label: "Archived", cls: "bg-white/[0.06] text-white/40" },
};
