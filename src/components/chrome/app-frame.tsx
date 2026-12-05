"use client";
import { usePathname } from "next/navigation";

/** Page padding for signed-in pages; full-bleed pages manage their own. */
export function AppFrame({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  if (path.startsWith("/for-you") || path.startsWith("/series/")) return <>{children}</>;
  return <div className="px-page pt-6">{children}</div>;
}
