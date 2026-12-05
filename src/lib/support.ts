import "server-only";
import { escapeHtml } from "./rate-limit";
import { and, asc, desc, eq, gt } from "drizzle-orm";
import { ownerAlert, tg } from "./telegram";
import { getDb, schema as s } from "./db";
import { env, COMPANY } from "./env";
import { FAQ } from "./faq";
import { PRODUCTS } from "./products";
import { uid, money } from "./utils";

export type Msg = { id: number; sender: string; authorName: string | null; body: string; createdAt: Date };

const HANDOFF = "__HANDOFF__";

function systemPrompt() {
  const faq = FAQ.map((f) => `Q: ${f.q}\nA: ${f.a}`).join("\n\n");
  const prices = PRODUCTS.map((p) => (p.kind === "coins" ? `${p.name} coin pack: ${p.coins}+${p.bonus} bonus coins for ${money(p.priceCents)}` : `Flimza Pass ${p.name}: ${money(p.priceCents)} per ${p.interval}${p.introCents ? ` (first week ${money(p.introCents)})` : ""}`)).join("\n");
  return `You are Flimza Help, the support assistant for Flimza (${COMPANY.domain}), a streaming service for vertical series with short episodes, operated by ${COMPANY.legalName}.
Be warm, brief (2 to 4 sentences), and practical. Use plain language. Never invent policies, prices or account details that are not below.
You cannot see or change accounts, payments or refunds. For anything that needs account access (refunds, billing problems, deleting an account, bugs, abuse reports) or if the user asks for a person, tell them you are connecting them with the team and end your reply with the exact token ${HANDOFF}.
If asked whether you are a person, say you are Flimza's automated help assistant and offer to connect them with someone from the team.
Never describe yourself with the words "AI", "artificial intelligence", "model" or "chatbot".

Prices:
${prices}

Knowledge base:
${faq}

Support email: ${COMPANY.supportEmail}. Status page: ${COMPANY.domain}/status.`;
}

function faqFallback(q: string) {
  const words = q.toLowerCase().match(/[a-z]{3,}/g) ?? [];
  let best = { score: 0, a: "" };
  for (const f of FAQ) {
    const text = (f.q + " " + f.a).toLowerCase();
    const score = words.reduce((acc, w) => acc + (text.includes(w) ? (f.q.toLowerCase().includes(w) ? 3 : 1) : 0), 0);
    if (score > best.score) best = { score, a: f.a };
  }
  if (/refund|charge|billing|delete|bug|broken|human|person|agent|someone/i.test(q)) return `I'll get someone from the team to help with that. ${HANDOFF}`;
  if (best.score >= 2) return best.a + " Anything else I can help with?";
  return "I'm not sure about that one. Could you tell me a bit more, or tap Talk to a person and someone from the team will jump in.";
}

async function botReply(history: Msg[]): Promise<string> {
  const last = history[history.length - 1]?.body ?? "";
  if (!env.deepseekKey) return faqFallback(last);
  try {
    const res = await fetch(`${env.deepseekBaseUrl}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${env.deepseekKey}` },
      body: JSON.stringify({
        model: env.deepseekModel,
        temperature: 0.3,
        max_tokens: 400,
        messages: [
          { role: "system", content: systemPrompt() },
          ...history.filter((m) => m.sender === "user" || m.sender === "bot").slice(-12).map((m) => ({ role: m.sender === "user" ? "user" : "assistant", content: m.body })),
        ],
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`DeepSeek ${res.status}`);
    const j = await res.json();
    return String(j.choices?.[0]?.message?.content ?? "").trim() || faqFallback(last);
  } catch (e) {
    console.error("[support] reply failed", e);
    return faqFallback(last);
  }
}

export async function findConversation(id: string, owner: { userId?: string; guestId?: string }) {
  const db = await getDb();
  const [c] = await db.select().from(s.conversation).where(eq(s.conversation.id, id));
  if (!c) return null;
  if (c.userId && c.userId === owner.userId) return c;
  if (c.guestId && c.guestId === owner.guestId) return c;
  return null;
}

export async function listMessages(conversationId: string, after = 0) {
  const db = await getDb();
  return db
    .select({ id: s.message.id, sender: s.message.sender, authorName: s.message.authorName, body: s.message.body, createdAt: s.message.createdAt })
    .from(s.message)
    .where(and(eq(s.message.conversationId, conversationId), gt(s.message.id, after)))
    .orderBy(asc(s.message.id));
}

export async function startConversation(owner: { userId?: string; guestId?: string; name?: string; email?: string }, opts: { subject?: string; channel?: "chat" | "form"; status?: string } = {}) {
  const db = await getDb();
  const id = uid("conv");
  await db.insert(s.conversation).values({
    id,
    userId: owner.userId,
    guestId: owner.userId ? null : owner.guestId,
    name: owner.name,
    email: owner.email,
    subject: opts.subject ?? "Help chat",
    channel: opts.channel ?? "chat",
    status: opts.status ?? "bot",
    agentUnread: opts.status === "waiting",
  });
  if ((opts.channel ?? "chat") === "chat")
    await db.insert(s.message).values({ conversationId: id, sender: "bot", authorName: "Flimza Help", body: `Hi${owner.name ? ` ${owner.name.split(" ")[0]}` : ""}! I'm Flimza Help. Ask me anything about watching, coins, Flimza Pass or your account.` });
  return id;
}

export async function addUserMessage(conversationId: string, body: string, authorName?: string) {
  const db = await getDb();
  const text = body.trim().slice(0, 2000);
  if (!text) return;
  await db.insert(s.message).values({ conversationId, sender: "user", authorName: authorName ?? null, body: text });
  const [c] = await db.select().from(s.conversation).where(eq(s.conversation.id, conversationId));
  const reopened = c.status === "resolved";
  await db
    .update(s.conversation)
    .set({ lastMessageAt: new Date(), agentUnread: c.status !== "bot" || reopened, status: reopened ? "waiting" : c.status })
    .where(eq(s.conversation.id, conversationId));
  if (c.status === "bot") {
    const history = await listMessages(conversationId);
    let reply = await botReply(history);
    const handoff = reply.includes(HANDOFF);
    reply = reply.replace(HANDOFF, "").trim();
    await db.insert(s.message).values({ conversationId, sender: "bot", authorName: "Flimza Help", body: reply });
    if (handoff) await requestHuman(conversationId);
  }
}

export async function requestHuman(conversationId: string) {
  const db = await getDb();
  const [c] = await db.select().from(s.conversation).where(eq(s.conversation.id, conversationId));
  if (!c || c.status === "waiting" || c.status === "open") return;
  await db.update(s.conversation).set({ status: "waiting", agentUnread: true, lastMessageAt: new Date() }).where(eq(s.conversation.id, conversationId));
  const [last] = await db.select({ body: s.message.body }).from(s.message).where(and(eq(s.message.conversationId, conversationId), eq(s.message.sender, "user"))).orderBy(desc(s.message.id)).limit(1);
  await ownerAlert("🙋 Someone wants a human in support chat", [`👤 ${tg(c.name || c.email || "Guest")}`, last ? `<i>${tg(last.body.slice(0, 300))}</i>` : ""], `/admin/support?id=${conversationId}`);
  await db.insert(s.message).values({ conversationId, sender: "system", body: "You're in the queue. Someone from the Flimza team will reply here shortly. We usually answer within a few minutes during business hours." });
}

export async function agentReply(conversationId: string, agent: { id: string; name: string }, body: string) {
  const db = await getDb();
  const text = body.trim().slice(0, 4000);
  if (!text) return;
  const [c] = await db.select().from(s.conversation).where(eq(s.conversation.id, conversationId));
  if (!c) return;
  if (c.status !== "open" || c.assignedTo !== agent.id)
    await db.insert(s.message).values({ conversationId, sender: "system", body: `${agent.name.split(" ")[0]} from the Flimza team joined the chat.` });
  await db.insert(s.message).values({ conversationId, sender: "agent", authorName: agent.name.split(" ")[0], body: text });
  await db.update(s.conversation).set({ status: "open", assignedTo: agent.id, agentUnread: false, lastMessageAt: new Date() }).where(eq(s.conversation.id, conversationId));
  if (c.channel === "form" && c.email) {
    const { sendEmail } = await import("./email");
    await sendEmail(c.email, `Re: ${c.subject}`, `<p>${escapeHtml(text).replace(/\n/g, "<br/>")}</p><p>— ${escapeHtml(agent.name.split(" ")[0])}, Flimza Support</p>`, { sender: "support" });
  }
}
