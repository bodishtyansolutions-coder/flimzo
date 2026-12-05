import { desc } from "drizzle-orm";
import { getDb, schema as s } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { postIncident, setComponentStatus } from "@/lib/admin";
import { STATUS_META } from "@/lib/status";
import { Panel } from "@/components/admin/charts";

export const dynamic = "force-dynamic";

const INC = ["investigating", "identified", "monitoring", "resolved"];

export default async function StatusAdmin() {
  await requireStaff();
  const db = await getDb();
  const comps = await db.select().from(s.statusComponent).orderBy(s.statusComponent.sortOrder);
  const incidents = await db.select().from(s.incident).orderBy(desc(s.incident.createdAt)).limit(20);
  const open = incidents.filter((i) => i.status !== "resolved");
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[2rem] font-semibold tracking-[-0.03em]">Platform status</h1>
          <p className="text-sm text-white/56">What viewers see on the public status page.</p>
        </div>
        <a href="/status" target="_blank" className="text-sm text-white/56 hover:text-white">Open status page</a>
      </header>
      <Panel title="Services">
        <div className="divide-y divide-white/5">
          {comps.map((c) => (
            <form key={c.id} action={setComponentStatus} className="flex flex-wrap items-center gap-3 py-3">
              <input type="hidden" name="id" value={c.id} />
              <span className="size-2.5 rounded-full" style={{ background: STATUS_META[c.status]?.color }} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{c.name}</p>
                <p className="text-xs text-white/45">{c.description}</p>
              </div>
              <select name="status" defaultValue={c.status} className="input h-9 w-56 py-0 text-sm">
                {Object.entries(STATUS_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
              </select>
              <button className="btn btn-glass h-9 px-4 text-sm">Save</button>
            </form>
          ))}
        </div>
      </Panel>
      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title="Report an incident">
          <form action={postIncident} className="space-y-3">
            <input name="title" required placeholder="Short title, e.g. Videos slow to start" className="input h-11" />
            <div className="grid grid-cols-2 gap-3">
              <select name="impact" className="input h-11"><option value="minor">Minor</option><option value="major">Major</option><option value="critical">Critical</option><option value="maintenance">Maintenance</option></select>
              <select name="status" className="input h-11">{INC.map((x) => <option key={x} value={x} className="capitalize">{x}</option>)}</select>
            </div>
            <div className="flex flex-wrap gap-3 text-sm">
              {comps.map((c) => (
                <label key={c.id} className="flex items-center gap-1.5"><input type="checkbox" name="componentIds" value={c.id} className="accent-[#0057ff]" /> {c.name}</label>
              ))}
            </div>
            <textarea name="body" required rows={3} placeholder="What's happening and what we're doing about it" className="input" />
            <button className="btn btn-brand">Post incident</button>
          </form>
        </Panel>
        <Panel title={open.length ? `Open incidents (${open.length})` : "Recent incidents"}>
          <div className="space-y-4">
            {incidents.map((i) => (
              <div key={i.id} className="rounded-[12px] bg-white/4 p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-medium">{i.title}</p>
                  <span className="shrink-0 text-xs capitalize text-white/56">{i.status} · {i.impact}</span>
                </div>
                <p className="mt-1 text-xs text-white/40">{i.updates[0]?.body}</p>
                {i.status !== "resolved" && (
                  <form action={postIncident} className="mt-3 flex flex-wrap gap-2">
                    <input type="hidden" name="id" value={i.id} />
                    <select name="status" defaultValue={i.status} className="input h-9 w-36 py-0 text-sm">{INC.map((x) => <option key={x} value={x}>{x}</option>)}</select>
                    <input name="body" required placeholder="Update" className="input h-9 min-w-0 flex-1 text-sm" />
                    <button className="btn btn-glass h-9 px-4 text-sm">Post</button>
                  </form>
                )}
              </div>
            ))}
            {!incidents.length && <p className="text-sm text-white/45">No incidents. All quiet.</p>}
          </div>
        </Panel>
      </div>
    </div>
  );
}
