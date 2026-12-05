import Link from "next/link";
import { Legal } from "@/components/legal";
import { COMPANY } from "@/lib/env";

export const metadata = { title: "Refund Policy" };

export default function Refunds() {
  return (
    <Legal title="Refund Policy">
      <p>We want you to be happy with what you buy on Flimzo. This policy covers purchases made on {COMPANY.domain} through Stripe. Purchases made in our iOS or Android apps are refunded by Apple or Google under their policies.</p>
      <h2>Coins</h2>
      <p>You can request a refund for a coin pack within 14 days of purchase if none of the coins from that pack have been spent. Bonus coins included with a pack are removed when the pack is refunded.</p>
      <h2>Flimzo Pass</h2>
      <p>You can cancel any time and keep access until the end of the period you paid for. If you were charged for a renewal you didn&apos;t intend, contact us within 48 hours of the charge and, if you have not watched locked episodes since, we will refund it.</p>
      <h2>Problems with playback</h2>
      <p>If you unlocked an episode that would not play because of a problem on our side, contact us and we will return the coins.</p>
      <h2>How to ask</h2>
      <p>Open <Link href="/support">Support</Link> and choose Talk to a person, or email {COMPANY.supportEmail} from the address on your account with the date and amount of the purchase. Approved refunds go back to the original payment method within 5 to 10 business days.</p>
      <h2>Your legal rights</h2>
      <p>Nothing in this policy limits rights you have under consumer law where you live.</p>
    </Legal>
  );
}
