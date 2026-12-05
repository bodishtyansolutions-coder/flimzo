import "server-only";
import { createHmac } from "node:crypto";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb, schema as s } from "./db";
import { button, sendEmail } from "./email";
import { env } from "./env";
import { getProduct } from "./products";
import { escapeHtml } from "./rate-limit";

/**
 * George's founder email series: behaviour-based tracks, one email per person per run (daily cron).
 * Rules: max one campaign email every 48 hours and 3 a week, each step once, a track stops when the person acts,
 * 10% holdout (never admins), only confirmed accounts with the founder emails switched on.
 */

const DAY = 86_400_000;
export const OFFER_PCT = Number(process.env.CAMPAIGN_OFFER_PCT ?? 50);
export const OFFER_KEYS: Record<string, number> = { t3_offer: 6, t7_winback: 10 }; // step key → days the offer stays valid

const site = () => env.appUrl.replace(/\/$/, "");
const sign = (id: string) => createHmac("sha256", process.env.BETTER_AUTH_SECRET || "flimza-dev").update(`unsub:${id}`).digest("hex").slice(0, 32);
export const unsubToken = sign;
export const unsubscribeUrl = (userId: string) => `${site()}/api/unsubscribe?u=${encodeURIComponent(userId)}&t=${sign(userId)}`;
export const validUnsub = (userId: string, t: string) => !!userId && !!t && sign(userId) === t;

const p = (t: string) => `<p style="margin:0 0 14px;">${t}</p>`;
const ul = (items: string[]) => `<ul style="margin:0 0 14px;padding-left:20px;">${items.map((i) => `<li style="margin:0 0 6px;">${i}</li>`).join("")}</ul>`;
const sig = `<p style="margin:22px 0 0;">George<br><span style="color:#8a8a94;font-size:13px;">Founder, Flimza</span></p>`;
const ps = (t: string) => `<p style="margin:18px 0 0;font-size:14px;color:#a9a9b2;">P.S. ${t}</p>`;
const b = (t: string) => `<b style="color:#fff;">${escapeHtml(t)}</b>`;
const link = (label: string, url: string) => `<a href="${url}" style="color:#8db2ff;">${escapeHtml(label)}</a>`;
const usd = (c: number) => `$${(c / 100).toFixed(2)}`;

export type Ctx = {
  userId: string;
  email: string;
  first: string;
  topSeries: { title: string; slug: string }[];
  lastSeries?: { title: string; slug: string; nextEp: number };
  episodesWatched: number;
  paywall?: { title: string; slug: string; ep: number };
  upcoming: string[];
  newCount: number;
  handle: string;
};

type Mail = { subject: string; preheader: string; html: string };
const watchUrl = (slug: string, ep = 1) => `${site()}/watch/${slug}/${ep}`;

function pass() {
  const m = getProduct("pass_month");
  return m && m.kind === "pass" ? m.priceCents : 1999;
}
const offerPrice = () => usd(Math.round((pass() * (100 - OFFER_PCT)) / 100));

/** Every email in the series. Keys are stable: they're stored per person. */
export const EMAILS: Record<string, (c: Ctx) => Mail> = {
  t2_d1: (c) => {
    const s0 = c.topSeries[0];
    return {
      subject: "The 90-second rule",
      preheader: "Most people know in one episode.",
      html:
        p(`Hi ${c.first},`) +
        p("George here, I started Flimza.") +
        p("You signed up yesterday but haven't pressed play yet, so here's the only thing you need to know: every episode is about 90 seconds. That's it. One episode, and you'll know if a series is for you.") +
        (s0 ? p(`If you're not sure where to start, this is the one most people finish first: ${b(s0.title)}.`) + button("Watch episode 1", watchUrl(s0.slug)) : button("Start watching", `${site()}/`)) +
        sig +
        ps("Hit reply and tell me what you usually watch. I'll pick something for you myself."),
    };
  },
  t2_d3: (c) => ({
    subject: "I picked 3 for you",
    preheader: "Three series, three different moods.",
    html:
      p(`Hi ${c.first},`) +
      p("I know how it goes: you sign up for something, life happens, and it sits there.") +
      p("So I made it easy. Three series to start with:") +
      ul(c.topSeries.slice(0, 3).map((x) => `${link(x.title, watchUrl(x.slug))}`)) +
      p("The first episodes are free. No card needed.") +
      button("Pick one", `${site()}/discover`) +
      sig,
  }),
  t2_d7: (c) => ({
    subject: "Should I stop emailing you?",
    preheader: "Honest question.",
    html:
      p(`Hi ${c.first},`) +
      p("You haven't watched anything on Flimza yet, and I don't want to fill your inbox with things you don't want.") +
      p(`If it's just timing, your free episodes and welcome coins are still waiting. If Flimza isn't for you, that's completely fine: ${link("click here and I'll stop these emails", unsubscribeUrl(c.userId))}.`) +
      button("Watch something now", `${site()}/`) +
      p("Either way, thanks for giving us a look.") +
      sig,
  }),
  t3_1: (c) => {
    const l = c.lastSeries!;
    return {
      subject: "So, what did you think?",
      preheader: `You watched ${l.title}. I want to know.`,
      html:
        p(`Hi ${c.first},`) +
        p(`I saw you watched ${b(l.title)}. I'm genuinely curious: did it hook you, or did it lose you somewhere?`) +
        p("Just hit reply with one line. I read every answer, and it changes what we make next.") +
        p(`If you want to keep going, episode ${l.nextEp} is right where you left it.`) +
        button(`Continue ${l.title}`, watchUrl(l.slug, l.nextEp)) +
        sig,
    };
  },
  t3_4: (c) => {
    const l = c.lastSeries!;
    return {
      subject: "Why every Flimza episode is 90 seconds",
      preheader: "It's on purpose.",
      html:
        p(`Hi ${c.first},`) +
        p("When I started Flimza I kept noticing the same thing: we all want a great story, but nobody has a free evening anymore. We have a bus ride. A coffee line. Ten minutes before sleep.") +
        p("So every Flimza series is built for your phone, in episodes you can finish anywhere, with a cliffhanger at the end of each one. Full stories, new ones every week, made to be watched vertically.") +
        p(`You've already seen how it works. The rest of ${b(l.title)} is waiting.`) +
        button("Keep watching", watchUrl(l.slug, l.nextEp)) +
        sig,
    };
  },
  t3_offer: (c) => ({
    subject: `Your first month of Flimza Pass, ${OFFER_PCT}% off`,
    preheader: "Every series, every episode, no coins needed.",
    html:
      p(`Hi ${c.first},`) +
      p(`You've watched ${c.episodesWatched} episode${c.episodesWatched === 1 ? "" : "s"} on Flimza, so I'd like to make the next step easy.`) +
      p(`Flimza Pass unlocks every episode of every series, with no coins and no waiting. For your first month it's ${b(`${offerPrice()} instead of ${usd(pass())}`)}. The offer is already on your account, so it applies at checkout. Cancel any time in two taps from your account.`) +
      button("Get Flimza Pass", `${site()}/pricing`) +
      p("If you'd rather keep using coins, that works too. Nothing changes unless you want it to.") +
      sig,
  }),
  t3_last: (c) => ({
    subject: "The offer ends tomorrow",
    preheader: "Just a heads-up, then I'll stop.",
    html: p(`Hi ${c.first},`) + p(`Quick one: your ${OFFER_PCT}% off first month of Flimza Pass ends tomorrow. After that it's the regular price.`) + button("Use the offer", `${site()}/pricing`) + p("This is the last email I'll send about it.") + sig,
  }),
  t4_paywall: (c) => {
    const w = c.paywall!;
    return {
      subject: "You stopped at the best part",
      preheader: `Episode ${w.ep} of ${w.title} is waiting.`,
      html:
        p(`Hi ${c.first},`) +
        p(`You made it to episode ${w.ep} of ${b(w.title)}, which is right where it gets good. I'd hate for you to miss how it ends.`) +
        p("You can unlock it with coins, or get Flimza Pass and watch the whole series straight through.") +
        button(`Finish ${w.title}`, watchUrl(w.slug, w.ep)) +
        sig,
    };
  },
  t5_d2: (c) => ({
    subject: "Thank you, really",
    preheader: "A note from me.",
    html:
      p(`Hi ${c.first},`) +
      p("I just wanted to say thank you. Flimza is a small company, and every member is the reason we can make the next series.") +
      p("Two things that make Flimza better:") +
      ul([`Tap ${b("+ My List")} on any series and we'll tell you when new episodes drop.`, "Rate what you watch. It shapes what you see in For You."]) +
      p("If anything ever goes wrong, reply to this email. It comes straight to me.") +
      sig,
  }),
  t5_d12: (c) => ({
    subject: "What we're making next",
    preheader: "And how you can shape it.",
    html:
      p(`Hi ${c.first},`) +
      p(`A quick look behind the curtain. ${c.upcoming.length ? `Coming up next: ${c.upcoming.map((x) => b(x)).join(", ")}.` : "We're working on new series right now."} New episodes land every week, and your My List tells you first.`) +
      p("We also turn real stories from members into series. If something happened to you that sounds like a drama, you can share it. If we adapt it, you earn a share of what the series makes.") +
      button("Share your story", `${site()}/stories/new`) +
      sig,
  }),
  t5_d25: (c) => ({
    subject: "One question",
    preheader: "It takes 10 seconds.",
    html: p(`Hi ${c.first},`) + p("On a scale of 1 to 10, how likely are you to tell a friend about Flimza?") + p("Just reply with a number. If it's below 8, I'd love to know why.") + sig,
  }),
  t7_d1: (c) => {
    const r = (label: string, key: string) => link(label, `${site()}/api/campaign/feedback?u=${encodeURIComponent(c.userId)}&t=${sign(c.userId)}&r=${key}`);
    return {
      subject: "Can I ask why?",
      preheader: "One click, and it helps a lot.",
      html:
        p(`Hi ${c.first},`) +
        p("I saw your Flimza Pass ended. No hard feelings at all, and you can still watch with coins any time.") +
        p("Could you tell me why? Pick one, it's one click:") +
        ul([r("Too expensive", "price"), r("Not enough series I like", "content"), r("Just taking a break", "break"), r("Something else", "other")]) +
        sig,
    };
  },
  t7_winback: (c) => ({
    subject: "A lot changed since you left",
    preheader: c.newCount ? `${c.newCount} new series.` : "And a welcome-back offer.",
    html:
      p(`Hi ${c.first},`) +
      (c.newCount ? p(`Since you left, we've added ${b(`${c.newCount} new series`)}${c.topSeries[0] ? `, including ${b(c.topSeries[0].title)}` : ""}.`) : p("We've been busy since you left, with new episodes every week.")) +
      p(`If you'd like to come back, your first month back is ${b(`${OFFER_PCT}% off (${offerPrice()})`)}. It's already on your account for the next 10 days.`) +
      button("Come back to Flimza", `${site()}/pricing`) +
      sig,
  }),
  t9_1: (c) => ({
    subject: "Has something happened to you that sounds like a drama?",
    preheader: "It could become a Flimza series.",
    html:
      p(`Hi ${c.first},`) +
      p("The best dramas are real. A wedding that never happened. A boss who took the credit. A secret found years later.") +
      p("Everyone has one of those. If you have yours, I'd love to read it.") +
      p("You can share it on Flimza in about 15 minutes, under your name, a pen name, or completely anonymously. Other members read it, vote for it and comment.") +
      button("Share your story", `${site()}/stories/new`) +
      sig,
  }),
  t9_2: (c) => ({
    subject: "How a story becomes a series (and how you get paid)",
    preheader: "10% of what it earns, every month.",
    html:
      p(`Hi ${c.first},`) +
      p("Here's exactly what happens when you share a story on Flimza:") +
      `<ol style="margin:0 0 14px;padding-left:20px;">${[
        "You write it. 150 words is enough to start, and you can edit it any time.",
        "We review it, usually within a few days, and publish it on the Stories page.",
        "Members vote. The stories people love most are the ones we look at for adaptation.",
        "If we want to turn yours into a series, we send you a clear offer first. You decide.",
        `If you sign, you earn ${b("10% of the series' revenue every month")}, for as long as it earns. There's no fee to submit, ever.`,
      ]
        .map((x) => `<li style="margin:0 0 6px;">${x}</li>`)
        .join("")}</ol>` +
      p("Your story stays yours unless you sign an offer. If you don't, nothing changes.") +
      button("Start writing", `${site()}/stories/new`) +
      sig,
  }),
  t9_3: (c) => ({
    subject: "Not ready to write? Tell me in one line",
    preheader: "I'll help you shape it.",
    html:
      p(`Hi ${c.first},`) +
      p("A lot of people tell me they have a story but don't know how to write it. That's fine. Writing isn't the point, the story is.") +
      p(`Just reply to this email with one line, like <i>"My mother had a daughter none of us knew about."</i> I'll write back with a few questions, and you can turn the answers into your story.`) +
      button("Or start writing now", `${site()}/stories/new`) +
      sig,
  }),
  t8_1: (c) => ({
    subject: "Get paid for every friend you bring",
    preheader: "50% of their subscription, for as long as they stay.",
    html:
      p(`Hi ${c.first},`) +
      p("I'll keep this simple. If you tell people about Flimza, I'd like to pay you for it.") +
      p("Here's how the Flimza Partner Program works:") +
      ul([`You get your own page and link, like ${b("flimza.com/yourname")}.`, `Anyone who signs up through it gets their ${b("first month of Flimza Pass free")}.`, `From their second month, you earn ${b("50% of everything they pay, for as long as they stay subscribed")}. Not one month. Every month.`]) +
      p("So if 100 people stay with Flimza Pass through your link, that's a real monthly income, from one link in your bio.") +
      button("Apply in 2 minutes", `${site()}/partners`) +
      sig +
      ps("You don't need millions of followers. A group chat, a small TikTok, or a page your friends trust is enough to start."),
  }),
  t8_2: (c) => {
    const half = pass() / 2;
    return {
      subject: "What partners actually earn",
      preheader: "The math, with no fine print.",
      html:
        p(`Hi ${c.first},`) +
        p("A few people asked me how the partner money really works, so here are the numbers.") +
        p(`Flimza Pass is ${usd(pass())} a month. You earn 50% from each referral's second month onward:`) +
        ul([`10 people stay: ${b(`${usd(half * 10)} a month`)}`, `50 people stay: ${b(`${usd(half * 50)} a month`)}`, `200 people stay: ${b(`${usd(half * 200)} a month`)}`]) +
        p("You see every click, sign-up and payout in your partner dashboard, and we pay out every month by PayPal or Wise. There's no cost to join and no minimum.") +
        button("Become a partner", `${site()}/partners`) +
        sig,
    };
  },
  t8_3: (c) => ({
    subject: "Your link is still free to claim",
    preheader: "Last note about it.",
    html:
      p(`Hi ${c.first},`) +
      p(`Short names go fast. ${b(`flimza.com/${c.handle}`)} is still free right now.`) +
      p("If you'd like it, the application takes two minutes and we reply within 2 business days.") +
      button("Claim your link", `${site()}/partners`) +
      p("This is my last email about the partner program. Thanks for reading.") +
      sig,
  }),
};

type Facts = {
  ageDays: number;
  watched: boolean;
  firstWatchDays: number | null;
  member: boolean;
  everPass: boolean;
  firstPassDays: number | null;
  passEndedDays: number | null;
  paywallDays: number | null;
  told: boolean;
  partner: boolean;
  sent: Set<string>;
};

const inWin = (d: number | null, from: number, to: number) => d !== null && d >= from && d < to;

/** The next step this person should get, in priority order, or null. */
export function nextStep(f: Facts): string | null {
  const want: [string, boolean][] = [
    // members
    ["t5_d2", f.member && inWin(f.firstPassDays, 2, 7)],
    ["t5_d12", f.member && inWin(f.firstPassDays, 12, 17)],
    ["t5_d25", f.member && inWin(f.firstPassDays, 25, 30)],
    // cancelled
    ["t7_d1", !f.member && f.everPass && inWin(f.passEndedDays, 1, 5)],
    ["t7_winback", !f.member && f.everPass && inWin(f.passEndedDays, 30, 40)],
    // hit the paywall
    ["t4_paywall", !f.member && !f.everPass && inWin(f.paywallDays, 0, 3)],
    // watched, not subscribed
    ["t3_1", f.watched && !f.member && !f.everPass && inWin(f.firstWatchDays, 1, 4)],
    ["t3_4", f.watched && !f.member && !f.everPass && inWin(f.firstWatchDays, 4, 9)],
    ["t3_offer", f.watched && !f.member && !f.everPass && inWin(f.firstWatchDays, 9, 14)],
    ["t3_last", f.watched && !f.member && !f.everPass && f.sent.has("t3_offer") && inWin(f.firstWatchDays, 14, 20)],
    // hasn't watched
    ["t2_d1", !f.watched && inWin(f.ageDays, 1, 3)],
    ["t2_d3", !f.watched && inWin(f.ageDays, 3, 7)],
    ["t2_d7", !f.watched && inWin(f.ageDays, 7, 14)],
    // stories, then partners
    ["t9_1", !f.told && inWin(f.ageDays, 21, 26)],
    ["t9_2", !f.told && f.sent.has("t9_1") && inWin(f.ageDays, 25, 30)],
    ["t9_3", !f.told && f.sent.has("t9_2") && inWin(f.ageDays, 29, 34)],
    ["t8_1", !f.partner && inWin(f.ageDays, 28, 33)],
    ["t8_2", !f.partner && f.sent.has("t8_1") && inWin(f.ageDays, 31, 36)],
    ["t8_3", !f.partner && f.sent.has("t8_2") && inWin(f.ageDays, 35, 40)],
  ];
  return want.find(([k, ok]) => ok && !f.sent.has(k))?.[0] ?? null;
}

const holdout = (id: string) => parseInt(createHmac("sha256", "flimza-holdout").update(id).digest("hex").slice(0, 8), 16) % 10 === 0;

/** Runs the series once. Returns what it sent (or would send with dryRun). */
export async function runCampaign(opts: { dryRun?: boolean; onlyUserId?: string } = {}) {
  const db = await getDb();
  const now = Date.now();
  const days = (d: Date | null | undefined) => (d ? (now - +d) / DAY : null);

  const users = await db
    .select({ id: s.user.id, name: s.user.name, email: s.user.email, role: s.user.role, createdAt: s.user.createdAt, founder: s.prefs.emailFounder })
    .from(s.user)
    .leftJoin(s.prefs, eq(s.prefs.userId, s.user.id))
    .where(and(eq(s.user.emailVerified, true), eq(s.user.banned, false), opts.onlyUserId ? eq(s.user.id, opts.onlyUserId) : sql`true`, sql`${s.user.id} not like 'usr_seed_%'`));

  const top = await db.execute(sql`select s.title, s.slug from series s left join progress p on p.series_id = s.id where s.status = 'published' group by s.id order by count(p.user_id) desc, s.featured desc, s.created_at desc limit 3`);
  const topSeries = (top as unknown as { title: string; slug: string }[]).map((r) => ({ title: r.title, slug: r.slug }));
  const upcoming = (await db.select({ title: s.series.title }).from(s.series).where(eq(s.series.status, "coming_soon")).limit(3)).map((r) => r.title);
  const [{ n: newCount }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.series).where(and(eq(s.series.status, "published"), gte(s.series.createdAt, new Date(now - 30 * DAY))));

  const out: { userId: string; key: string; ok: boolean; error?: string }[] = [];
  for (const u of users) {
    if (u.founder === false) continue;
    if (u.role !== "admin" && holdout(u.id)) continue;
    const sends = await db.select().from(s.campaignSend).where(eq(s.campaignSend.userId, u.id)).orderBy(desc(s.campaignSend.sentAt));
    if (sends[0] && now - +sends[0].sentAt < 2 * DAY) continue;
    if (sends.filter((x) => now - +x.sentAt < 7 * DAY).length >= 3) continue;

    const prog = await db.select({ seriesId: s.progress.seriesId, episodeId: s.progress.episodeId, completed: s.progress.completed, updatedAt: s.progress.updatedAt }).from(s.progress).where(eq(s.progress.userId, u.id)).orderBy(desc(s.progress.updatedAt));
    const [w] = await db.select({ passUntil: s.wallet.passUntil }).from(s.wallet).where(eq(s.wallet.userId, u.id));
    const passes = await db.select({ createdAt: s.purchase.createdAt }).from(s.purchase).where(and(eq(s.purchase.userId, u.id), sql`${s.purchase.productId} like 'pass_%'`, inArray(s.purchase.status, ["paid"]))).orderBy(s.purchase.createdAt);
    const [pw] = await db.select({ props: s.event.props, createdAt: s.event.createdAt }).from(s.event).where(and(eq(s.event.userId, u.id), eq(s.event.name, "paywall_shown"))).orderBy(desc(s.event.createdAt)).limit(1);
    const [tl] = await db.select({ id: s.tale.id }).from(s.tale).where(and(eq(s.tale.userId, u.id), sql`${s.tale.status} <> 'draft'`)).limit(1);
    const [af] = await db.select({ id: s.affiliate.id }).from(s.affiliate).where(eq(s.affiliate.userId, u.id)).limit(1);

    const member = !!w?.passUntil && +w.passUntil > now;
    const firstWatch = prog.length ? prog.reduce((m, x) => (+x.updatedAt < +m ? x.updatedAt : m), prog[0].updatedAt) : null;
    const paidAfterPaywall = pw && passes.some((x) => +x.createdAt > +pw.createdAt);
    const f: Facts = {
      ageDays: days(u.createdAt)!,
      watched: prog.length > 0,
      firstWatchDays: days(firstWatch),
      member,
      everPass: passes.length > 0 || !!w?.passUntil,
      firstPassDays: days(passes[0]?.createdAt ?? null),
      passEndedDays: !member && w?.passUntil ? days(w.passUntil) : null,
      paywallDays: pw && !paidAfterPaywall ? days(pw.createdAt) : null,
      told: !!tl,
      partner: !!af,
      sent: new Set(sends.map((x) => x.key)),
    };
    const key = nextStep(f);
    if (!key) continue;

    // details for the copy
    let lastSeries: Ctx["lastSeries"];
    if (prog[0]) {
      const [sr] = await db.select({ title: s.series.title, slug: s.series.slug }).from(s.series).where(eq(s.series.id, prog[0].seriesId));
      const [ep] = await db.select({ number: s.episode.number }).from(s.episode).where(eq(s.episode.id, prog[0].episodeId));
      if (sr) lastSeries = { ...sr, nextEp: (ep?.number ?? 0) + (prog[0].completed ? 1 : 0) || 1 };
    }
    let paywall: Ctx["paywall"];
    if (pw) {
      const sid = String((pw.props as Record<string, unknown>).seriesId ?? "");
      const [sr] = await db.select({ title: s.series.title, slug: s.series.slug }).from(s.series).where(eq(s.series.id, sid));
      if (sr) paywall = { ...sr, ep: Number((pw.props as Record<string, unknown>).number ?? 1) };
    }
    if ((key.startsWith("t3_") && !lastSeries) || (key === "t4_paywall" && !paywall) || (key.startsWith("t2_") && !topSeries.length && key !== "t2_d7")) continue;

    const first = escapeHtml((u.name ?? "").trim().split(/\s+/)[0] || "there");
    const ctx: Ctx = {
      userId: u.id,
      email: u.email,
      first,
      topSeries,
      lastSeries,
      episodesWatched: new Set(prog.map((x) => x.episodeId)).size,
      paywall,
      upcoming,
      newCount: Number(newCount),
      handle: ((u.name ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 14) || "yourname"),
    };
    const mail = EMAILS[key](ctx);
    if (opts.dryRun) {
      out.push({ userId: u.id, key, ok: true });
      continue;
    }
    // claim the step first so two runs can never send it twice
    const claimed = await db.insert(s.campaignSend).values({ userId: u.id, key }).onConflictDoNothing().returning({ key: s.campaignSend.key });
    if (!claimed.length) continue;
    const r = await sendEmail(u.email, mail.subject, mail.html, { preheader: mail.preheader, sender: "personal", unsubscribeUrl: unsubscribeUrl(u.id) });
    if (!r.ok) await db.delete(s.campaignSend).where(and(eq(s.campaignSend.userId, u.id), eq(s.campaignSend.key, key)));
    out.push({ userId: u.id, key, ok: r.ok, error: r.ok ? undefined : r.error });
  }
  return out;
}

/** True when this person has a live campaign discount for their first Pass month. */
export async function hasCampaignOffer(userId: string) {
  const db = await getDb();
  const rows = await db.select().from(s.campaignSend).where(and(eq(s.campaignSend.userId, userId), inArray(s.campaignSend.key, Object.keys(OFFER_KEYS))));
  return rows.some((r) => Date.now() - +r.sentAt < OFFER_KEYS[r.key] * DAY);
}

/** Every email rendered with sample details, for the admin preview. */
export function previewAll(first = "George") {
  const sample: Ctx = {
    userId: "preview",
    email: "",
    first,
    topSeries: [
      { title: "Contract Wife", slug: "contract-wife" },
      { title: "The Wrong Groom", slug: "the-wrong-groom" },
      { title: "City of Strangers", slug: "city-of-strangers" },
    ],
    lastSeries: { title: "Contract Wife", slug: "contract-wife", nextEp: 4 },
    episodesWatched: 6,
    paywall: { title: "Contract Wife", slug: "contract-wife", ep: 9 },
    upcoming: ["Open Road"],
    newCount: 4,
    handle: first.toLowerCase(),
  };
  return Object.entries(EMAILS).map(([key, fn]) => ({ key, ...fn(sample) }));
}

