import { NextResponse } from "next/server";
import { desc, eq, gt, and, inArray } from "drizzle-orm";
import { getDb, schema as s } from "@/lib/db";
import { getViewer } from "@/lib/session";
import { replySupport, setConversationStatus } from "@/lib/admin";

async function staff() {
  const v = await getViewer();
  return v && (v.role === "admin" || v.role === "support") ? v : null;
}

export async function GET(req: Request) {
  if (!(await staff())) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const url = new URL(req.url);
  const db = await getDb();
  const id = url.searchParams.get("id");
  if (id) {
    const after = Number(url.searchParams.get("after") ?? 0);
    const [c] = await db.select().from(s.conversation).where(eq(s.conversation.id, id));
    const messages = await db.select().from(s.message).where(and(eq(s.message.conversationId, id), gt(s.message.id, after))).orderBy(s.message.id);
    const [u] = c?.userId ? await db.select({ name: s.user.name, email: s.user.email }).from(s.user).where(eq(s.user.id, c.userId)) : [];
    return NextResponse.json({ conversation: c ? { ...c, userName: u?.name, userEmail: u?.email } : null, messages });
  }
  const filter = url.searchParams.get("filter") ?? "active";
  const statuses = filter === "resolved" ? ["resolved"] : filter === "bot" ? ["bot"] : ["waiting", "open"];
  const list = await db
    .select({ c: s.conversation, userName: s.user.name, userEmail: s.user.email })
    .from(s.conversation)
    .leftJoin(s.user, eq(s.user.id, s.conversation.userId))
    .where(inArray(s.conversation.status, statuses))
    .orderBy(desc(s.conversation.lastMessageAt))
    .limit(100);
  const ids = list.map((l) => l.c.id);
  const last = ids.length ? await db.select().from(s.message).where(inArray(s.message.conversationId, ids)).orderBy(desc(s.message.id)) : [];
  const lastBy = new Map<string, string>();
  last.forEach((m) => !lastBy.has(m.conversationId) && lastBy.set(m.conversationId, m.body));
  return NextResponse.json({
    conversations: list.map((l) => ({ ...l.c, name: l.c.name ?? l.userName ?? "Guest", email: l.c.email ?? l.userEmail, preview: lastBy.get(l.c.id) ?? "" })),
  });
}

export async function POST(req: Request) {
  if (!(await staff())) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const { id, action, body } = await req.json();
  if (typeof id !== "string") return NextResponse.json({ error: "Missing id" }, { status: 400 });
  if (action === "reply" && typeof body === "string") await replySupport(id, body);
  else if (action === "resolve") await setConversationStatus(id, "resolved");
  else if (action === "reopen") await setConversationStatus(id, "open");
  return NextResponse.json({ ok: true });
}
