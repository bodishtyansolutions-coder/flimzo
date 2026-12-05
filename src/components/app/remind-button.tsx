"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellRing } from "@/components/icons";
import { toggleReminder } from "@/lib/actions";

export function RemindButton({ seriesId, initial }: { seriesId: string; initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await toggleReminder(seriesId);
          if (!r.ok && r.needLogin) return router.push("/login");
          if (r.ok) setOn(r.on);
        })
      }
      className={on ? "btn btn-sm btn-primary" : "btn btn-sm btn-glass"}
    >
      {on ? <BellRing size={15} /> : <Bell size={15} />} {on ? "Reminder set" : "Remind me"}
    </button>
  );
}
