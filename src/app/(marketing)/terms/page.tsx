import { Legal } from "@/components/legal";
import { COMPANY } from "@/lib/env";

export const metadata = { title: "Terms of Service" };

export default function Terms() {
  return (
    <Legal title="Terms of Service">
      <p>These Terms of Service (&quot;Terms&quot;) govern your use of Flimza, including the website at {COMPANY.domain}, our apps and related services (together, the &quot;Service&quot;). The Service is provided by {COMPANY.legalName}, a New Mexico limited liability company (&quot;Flimza&quot;, &quot;we&quot;, &quot;us&quot;). By creating an account or using the Service you agree to these Terms.</p>
      <h2>1. Eligibility and accounts</h2>
      <p>You must be at least 13 years old (or the minimum age in your country) to use the Service, and at least 18 or the age of majority to make purchases. Some series are rated for older audiences. You are responsible for your account, for keeping your password secure, and for all activity under your account. Tell us right away at {COMPANY.supportEmail} if you think your account has been used without permission.</p>
      <h2>2. The Service</h2>
      <p>Flimza offers short-form vertical series. Some episodes are free; others require coins or a Flimza Pass subscription. We may add, change or remove series, episodes and features at any time. Availability may differ by country.</p>
      <h2>3. Coins</h2>
      <ul>
        <li>Coins are a limited, non-transferable license to unlock content on the Service. They have no cash value, cannot be exchanged for money and cannot be transferred between accounts.</li>
        <li>Purchased coins do not expire while your account is active. Bonus coins earned from check-ins, missions, invites or promotions may expire 30 days after they are granted.</li>
        <li>When you unlock an episode, bonus coins are used before purchased coins. Unlocked episodes remain available to you for as long as the series is offered on the Service.</li>
      </ul>
      <h2>4. Flimza Pass subscriptions</h2>
      <p>Flimza Pass is an auto-renewing subscription billed weekly, monthly or yearly at the price shown at checkout. Introductory prices apply to the first billing period only. Your subscription renews automatically until you cancel. You can cancel any time from your Account page; cancellation takes effect at the end of the current billing period. We may change prices with advance notice, and changes apply from your next renewal.</p>
      <h2>5. Payments</h2>
      <p>Payments on the web are processed by Stripe. Purchases made in our mobile apps are processed by Apple or Google and are subject to their terms. Prices may not include applicable taxes. Refunds are described in our Refund Policy.</p>
      <h2>6. Acceptable use</h2>
      <p>You agree not to copy, download, record, redistribute or publicly perform content from the Service except as the Service expressly allows; not to bypass paywalls, geographic limits or security measures; not to use bots, scrapers or automated means to access the Service; not to create multiple accounts to abuse rewards or invites; and not to post comments that are unlawful, hateful, harassing, sexually explicit or that infringe others&apos; rights. We may remove comments and suspend accounts that break these rules.</p>
      <h2>7. Content and intellectual property</h2>
      <p>All series, episodes, artwork, trademarks and software on the Service are owned by Flimza or its licensors and are protected by law. We grant you a personal, non-exclusive, non-transferable, revocable license to stream content for your own non-commercial use. You keep ownership of comments you post, and you grant us a worldwide, royalty-free license to display them on the Service.</p>
      <h2>8. Copyright complaints</h2>
      <p>If you believe material on the Service infringes your copyright, send a notice under the Digital Millennium Copyright Act to {COMPANY.legalEmail} with the details required by 17 U.S.C. § 512(c)(3).</p>
      <h2>9. Termination</h2>
      <p>You can stop using the Service and delete your account at any time. We may suspend or end your access if you breach these Terms or if required by law. If we end your access without cause, we will refund unused purchased coins and the unused portion of any prepaid subscription.</p>
      <h2>10. Disclaimers</h2>
      <p>The Service is provided &quot;as is&quot; and &quot;as available&quot;. To the fullest extent permitted by law, we disclaim all warranties, express or implied, including merchantability, fitness for a particular purpose and non-infringement. We do not guarantee that the Service will be uninterrupted or error-free.</p>
      <h2>11. Limitation of liability</h2>
      <p>To the fullest extent permitted by law, Flimza will not be liable for any indirect, incidental, special, consequential or punitive damages, and our total liability for any claim relating to the Service will not exceed the greater of the amount you paid us in the 12 months before the claim or US$100.</p>
      <h2>12. Disputes and governing law</h2>
      <p>These Terms are governed by the laws of the State of New Mexico, without regard to conflict-of-law rules. Any dispute will be resolved in the state or federal courts located in Santa Fe County, New Mexico, unless applicable consumer law gives you the right to bring claims where you live.</p>
      <h2>13. Changes</h2>
      <p>We may update these Terms. If a change is material we will notify you by email or in the Service before it takes effect. Continuing to use the Service after a change means you accept the updated Terms.</p>
    </Legal>
  );
}
