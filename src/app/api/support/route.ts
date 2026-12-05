import { cookies } from "next/headers";
import { getViewer } from "@/lib/session";
import { addUserMessage, findConversation, listMessages, requestHuman, startConversation } from "@/lib/support";
import { getDb, schema as s } from "@/lib/db";
import { and, desc, eq } from "drizzle-orm";
import { limit, readJson } from "@/lib/rate-limit";
import { emitPostHogLog, flushPostHogLogs } from "@/lib/posthog-logs";
import { after } from "next/server";

function flushPostHogLogsAfterResponse() {
  after(flushPostHogLogs);
}

async function owner() {
  const v = await getViewer();
  const jar = await cookies();
  let guestId = jar.get("flz_guest")?.value;
  if (!guestId) {
    guestId = crypto.randomUUID();
    jar.set("flz_guest", guestId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 365, path: "/" });
  }
  return { v, userId: v?.id, guestId };
}

// GET ?id=conv&after=123  → messages + status
// GET (no id)             → latest open conversation for this visitor
export async function GET(req: Request) {
  const url = new URL(req.url);
  const o = await owner();
  let id = url.searchParams.get("id");
  if (!id) {
    const db = await getDb();
    const [c] = await db
      .select({ id: s.conversation.id })
      .from(s.conversation)
      .where(and(o.userId ? eq(s.conversation.userId, o.userId) : eq(s.conversation.guestId, o.guestId!), eq(s.conversation.channel, "chat")))
      .orderBy(desc(s.conversation.lastMessageAt))
      .limit(1);
    if (!c) return Response.json({ conversation: null, messages: [] });
    id = c.id;
  }
  const c = await findConversation(id, o);
  if (!c) return Response.json({ conversation: null, messages: [] });
  const after = Number(url.searchParams.get("after") ?? 0);
  return Response.json({ conversation: { id: c.id, status: c.status }, messages: await listMessages(c.id, after) });
}

export async function POST(req: Request) {
  const o = await owner();
  const body = (await readJson<Record<string, unknown>>(req, 8_000)) ?? {};
  const action = body.action as string;
  // keeps bots from flooding the inbox or running up the reply assistant's bill
  const slow = (await limit("support", 30, 600)) ?? (action === "start" || action === "form" ? await limit("support-new", 6, 3600) : null);
  if (slow) return slow;

  if (action === "start") {
    const id = await startConversation({ userId: o.userId, guestId: o.guestId!, name: o.v?.name, email: o.v?.email });
    emitPostHogLog("support conversation started", { action: "conversation_started", channel: "chat" });
    flushPostHogLogsAfterResponse();
    return Response.json({ id });
  }

  if (action === "form") {
    const name = String(body.name ?? "").slice(0, 80).trim();
    const email = String(body.email ?? o.v?.email ?? "").slice(0, 160).trim();
    const subject = String(body.subject ?? "").slice(0, 140).trim() || "Contact form";
    const message = String(body.message ?? "").trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message) return Response.json({ error: "Please add your email and a message." }, { status: 400 });
    const id = await startConversation({ userId: o.userId, guestId: o.guestId, name: name || o.v?.name, email }, { subject, channel: "form", status: "waiting" });
    await addUserMessage(id, message, name || o.v?.name);
    emitPostHogLog("support conversation started", { action: "conversation_started", channel: "form" });
    flushPostHogLogsAfterResponse();
    return Response.json({ id });
  }

  const c = await findConversation(String(body.id ?? ""), o);
  if (!c) return Response.json({ error: "Conversation not found" }, { status: 404 });
  if (action === "message") {
    await addUserMessage(c.id, String(body.body ?? ""), o.v?.name);
    emitPostHogLog("support message processed", { action: "message_processed", channel: c.channel });
    flushPostHogLogsAfterResponse();
  } else if (action === "human") {
    await requestHuman(c.id);
    emitPostHogLog("support human handoff requested", { action: "human_handoff_requested", channel: c.channel });
    flushPostHogLogsAfterResponse();
  }
  return Response.json({ ok: true });
}
