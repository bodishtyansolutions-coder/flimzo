"use client";
import { useEffect } from "react";
import posthog from "posthog-js";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    posthog.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#000", color: "#fff", fontFamily: "system-ui, sans-serif", textAlign: "center" }}>
        <div>
          <p style={{ fontSize: 28, fontWeight: 700, letterSpacing: "-0.06em" }}>flimza</p>
          <h1 style={{ fontSize: 40, letterSpacing: "-0.04em", margin: "24px 0 8px" }}>We&apos;ll be right back.</h1>
          <p style={{ color: "rgba(255,255,255,.56)" }}>Something went wrong loading Flimza.</p>
          <button onClick={reset} style={{ marginTop: 24, background: "#0057ff", color: "#fff", border: 0, borderRadius: 10, padding: "12px 24px", fontWeight: 600, cursor: "pointer" }}>Try again</button>
        </div>
      </body>
    </html>
  );
}
