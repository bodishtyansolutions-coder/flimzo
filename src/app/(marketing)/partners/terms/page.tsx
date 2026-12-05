import Link from "next/link";
import { Legal } from "@/components/legal";
import { COMPANY } from "@/lib/env";
import { getAffiliateSettings } from "@/lib/affiliate";
import { money } from "@/lib/utils";

// reads live settings from the database, so it is rendered on each visit, not at build time
export const dynamic = "force-dynamic";

export const metadata = { title: "Partner Program Terms" };

export default async function PartnerTerms() {
  const s = await getAffiliateSettings();
  return (
    <Legal title="Partner Program Terms" eyebrow="Partners">
      <p>These terms apply to the Flimzo Partner Program run by {COMPANY.legalName} (&quot;Flimzo&quot;, &quot;we&quot;). By applying you agree to them, together with our <Link href="/terms">Terms of Service</Link> and <Link href="/privacy">Privacy Policy</Link>.</p>
      <h2>Joining</h2>
      <p>Anyone 18 or older with a Flimzo account can apply. We review every application and may approve or decline it at our discretion. Approved partners get a personal page at flimzo.com/your-link. We may change a link that is misleading, offensive or uses someone else&apos;s name or trademark.</p>
      <h2>What you earn</h2>
      <p>You earn {s.rate}% of the net amount (after taxes collected and refunds) of every payment made by a viewer you refer, for as long as their account exists, unless a different rate was agreed with you in writing. This covers Flimzo Pass payments and coin packs bought on the web.</p>
      <p>Referred viewers get their first {s.trialDays} days of Flimzo Pass free. That free period earns no commission. Commission starts with their first paid period.</p>
      <h2>How referrals are counted</h2>
      <p>A viewer is credited to you when they create a Flimzo account within {s.cookieDays} days of opening your page or a Flimzo link with your ?via= tag, on the same browser. If they opened another partner&apos;s link after yours, the most recent partner is credited. Once an account is created, it stays tied to that partner. Existing Flimzo accounts can&apos;t be referred, and you can&apos;t refer yourself or accounts you control.</p>
      <h2>Payment</h2>
      <p>Each commission is held for {s.holdDays} days to cover refunds and chargebacks. After that it becomes available. We pay available balances of at least {money(s.minPayoutCents)} once a month by PayPal or Wise to the payout details in your dashboard. Smaller balances roll over. Refunded or charged-back payments are removed, and if they were already paid out they are deducted from your next payout. You&apos;re responsible for any taxes on your earnings, and we may ask for tax forms before paying.</p>
      <h2>How you may promote Flimzo</h2>
      <ul>
        <li>Be honest. Don&apos;t promise content, prices or offers Flimzo doesn&apos;t have.</li>
        <li>Disclose that you earn a commission, as required by the FTC and similar rules where your audience lives.</li>
        <li>No paid search or social ads bidding on &quot;Flimzo&quot; or our series names, no coupon, cashback or incentive sites, and no spam.</li>
        <li>Don&apos;t imitate Flimzo, run accounts that look official, or use our logo in ways that suggest you are Flimzo.</li>
        <li>Don&apos;t share pirated Flimzo content or encourage account sharing.</li>
        <li>No fake accounts, self-referrals, cookie stuffing or other fraud.</li>
      </ul>
      <h2>Ending the partnership</h2>
      <p>You can leave at any time by emailing us. We can pause or end a partnership if these terms are broken, and we may withhold commissions earned through a breach or fraud. If we end the program or your partnership for any other reason, we&apos;ll pay commissions already earned and available.</p>
      <h2>Changes</h2>
      <p>We may update these terms or the commission rate. We&apos;ll give at least 30 days&apos; notice by email for changes that reduce what you earn. Commissions on payments made before the change keep the old rate.</p>
      <h2>Other</h2>
      <p>You are an independent partner, not an employee or agent of Flimzo. These terms are governed by the laws of the State of New Mexico, United States. Questions: partners@{COMPANY.domain}.</p>
    </Legal>
  );
}
