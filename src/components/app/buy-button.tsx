"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "@/components/icons";
import { track } from "../analytics";
import { cn } from "@/lib/utils";

export function BuyButton({ productId, back, children, className }: { productId: string; back?: string; children: React.ReactNode; className?: string }) {
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  return (
    <>
    <button
      disabled={loading}
      className={cn("btn", className)}
      onClick={async () => {
        setLoading(true);
        track("checkout_started", { productId });
        const r = await fetch("/api/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ productId, back }) });
        if (r.status === 401) return router.push(`/signup?next=${encodeURIComponent(back ?? "/pricing")}`);
        const { url, error } = await r.json();
        if (url) location.href = url;
        else {
          setLoading(false);
          setErr(error ?? "Checkout is unavailable right now.");
        }
      }}
    >
      {loading && <Loader2 size={16} className="animate-spin" />} {children}
    </button>
    {err && <p className="mt-2 text-center text-xs text-bad">{err}</p>}
    </>
  );
}
