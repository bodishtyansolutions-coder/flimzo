"use client";
import { useEffect } from "react";

/** Any page opened with ?via=handle credits that partner, e.g. flimza.com/series/afterglow?via=george */
export function ViaCapture() {
  useEffect(() => {
    const via = new URLSearchParams(location.search).get("via");
    if (!via || !/^[a-z0-9]{3,24}$/i.test(via)) return;
    fetch("/api/a/visit", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ handle: via, path: location.pathname, referrer: document.referrer }) }).catch(() => {});
  }, []);
  return null;
}
