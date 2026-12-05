import Link from "next/link";
import { Legal } from "@/components/legal";
import { COMPANY } from "@/lib/env";

export const metadata = { title: "Community Guidelines" };

export default function Guidelines() {
  return (
    <Legal title="Community Guidelines">
      <p>Comments are where Flimza fans gasp, theorise and argue about who deserved that slap. Keep it fun for everyone by following these rules. They apply to comments, replies, display names and anything else you post.</p>
      <h2>Be decent</h2>
      <p>No harassment, bullying, threats or hate based on race, ethnicity, nationality, religion, gender, gender identity, sexual orientation, disability or age. Disagree with opinions, not people.</p>
      <h2>Keep spoilers kind</h2>
      <p>Talk freely about the episode you are on. Don&apos;t post twists from later episodes in earlier ones.</p>
      <h2>No spam or scams</h2>
      <p>No ads, links to piracy, coin giveaways that aren&apos;t from Flimza, phishing, or repeating the same comment. Flimza staff will never ask for your password.</p>
      <h2>Keep it legal and safe</h2>
      <p>No sexual content involving minors, no promotion of self-harm, violence or illegal activity, and no sharing other people&apos;s private information.</p>
      <h2>Respect creators</h2>
      <p>Don&apos;t post or link to copies of Flimza series. See our <Link href="/copyright">Copyright policy</Link>.</p>
      <h2>How we enforce</h2>
      <p>Anyone can report a comment from its menu. A comment reported by several people is hidden until our team reviews it. Depending on what happened we may remove content, limit commenting or suspend the account. Serious or repeated violations lead to a permanent ban.</p>
      <h2>Appeals</h2>
      <p>If you think we got it wrong, write to {COMPANY.supportEmail} from the email on your account and tell us which comment or decision you want reviewed.</p>
    </Legal>
  );
}
