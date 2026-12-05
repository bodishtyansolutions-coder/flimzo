import Link from "next/link";
import { Legal } from "@/components/legal";
import { COMPANY } from "@/lib/env";
import { getTaleSettings } from "@/lib/tales";
import { AGREEMENT_VERSION, money } from "@/lib/tales-meta";

export const dynamic = "force-dynamic";
export const metadata = { title: "Story Submission Agreement", description: "How sharing a story on Flimza works: what you keep, what Flimza may do, and how storytellers get paid when a story becomes a series." };

export default async function StoryTerms() {
  const s = await getTaleSettings();
  return (
    <Legal title="Story Submission Agreement" eyebrow={`Share Your Story · Version ${AGREEMENT_VERSION}`}>
      <p>This agreement is between you and {COMPANY.legalName} (&quot;Flimza&quot;, &quot;we&quot;). It applies to every story you share through Share Your Story, together with our <Link href="/terms">Terms of Service</Link>, <Link href="/guidelines">Community Guidelines</Link> and <Link href="/privacy">Privacy Policy</Link>. You accept it by ticking the box when you share a story. Each story keeps the version of this agreement it was shared under.</p>

      <h2>1. You keep ownership</h2>
      <p>Your story stays yours. Sharing it does not transfer your copyright or any other right in it to Flimza.</p>

      <h2>2. What you allow Flimza to do</h2>
      <p>While your story is posted, you give Flimza a worldwide, non-exclusive, royalty-free license to host, display, reproduce, format and translate it on Flimza&apos;s websites and apps, and to quote its title, hook and short excerpts to promote Share Your Story and Flimza. This license ends when you delete the story, except for copies already shared by others, backups kept for a limited time, and anything covered by a signed Story Adaptation Agreement.</p>
      <p>This license does not let Flimza make a series, film or other adaptation of your story. That only happens under a signed Story Adaptation Agreement (section 5).</p>

      <h2>3. A 30-day first look</h2>
      <p>If Flimza tells you in writing (by email or in your Flimza profile) that we want to adapt your story, you agree to give us {s.respondDays} days from that message to agree a deal before you sign an adaptation deal for the same story with anyone else. Nothing obliges you to accept our offer, and nothing obliges Flimza to make one.</p>

      <h2>4. Similar ideas</h2>
      <p>Flimza develops many series, and many people share stories. Some will share themes, situations, tropes or plot ideas with stories posted here or with series we are already making. You agree that similarity of ideas, themes, genres, tropes or real-life events alone does not give you any claim against Flimza. Ideas and facts are not owned by anyone. Your protected expression is, and we will only adapt your story itself under a signed agreement.</p>

      <h2>5. Getting paid: the Story Adaptation Agreement</h2>
      <p>When we want to make your story into a series, we send you a Story Adaptation Agreement in your profile. Our standard terms today are:</p>
      <ul>
        {s.optionCents > 0 && <li><b>Option fee: {money(s.optionCents)}</b>, paid when you sign. It is yours to keep whatever happens next.</li>}
        <li><b>Option period: {s.optionMonths} months</b>, during which Flimza has the exclusive right to develop and release a series based on your story.</li>
        <li><b>Revenue share: {s.sharePct}% of the series&apos; net revenue</b>, every month for as long as Flimza makes it available. Net revenue means what viewers pay Flimza for that series (coin unlocks of its episodes, plus a fair share of Flimza Pass revenue based on watch time), after taxes, refunds, chargebacks and app store fees.</li>
        <li><b>Credit:</b> &quot;Based on a true story by&quot; your name or pen name, unless you ask to stay anonymous.</li>
        <li><b>Rights come back to you</b> if no series is released within {s.reversionMonths} months of signing.</li>
      </ul>
      <p>The terms of a specific offer can differ and are shown to you before you sign. You sign by typing your full legal name. Payment is only owed under a signed Story Adaptation Agreement. Sharing a story, receiving votes or being featured does not create any right to payment.</p>

      <h2>6. Your promises</h2>
      <ul>
        <li>The story is true and your own, or you have permission from the person whose story it is.</li>
        <li>You changed the names and identifying details of other people, and you did not post anyone&apos;s private information, such as addresses, phone numbers, workplaces or health details, in a way that identifies them.</li>
        <li>The story does not copy anyone else&apos;s work and does not break any law or any agreement you are bound by, like a confidentiality agreement.</li>
        <li>You are 18 or older.</li>
      </ul>
      <p>If any of these turns out not to be true, Flimza may remove the story and end any deal, and you are responsible for claims that result from it.</p>

      <h2>7. Review and moderation</h2>
      <p>We read stories before they go public and may publish, ask for changes to, decline, hide or remove any story or comment at our discretion, for example to protect someone&apos;s privacy. Stories that several people report may be hidden until we&apos;ve looked at them. Once a story is public it can&apos;t be edited, so votes and comments stay tied to the same text. You can delete it at any time, unless it is under a signed Story Adaptation Agreement.</p>

      <h2>8. Contacting you</h2>
      <p>You agree that Flimza may contact you about your story by email, in your profile, or by phone if you give us a number.</p>

      <h2>9. Anonymous and pen-name stories</h2>
      <p>If you share anonymously or under a pen name, we don&apos;t show your account name next to the story. Our team can still see who shared it, and we may disclose it if the law requires us to.</p>

      <h2>10. Taxes and payouts</h2>
      <p>We pay storytellers by PayPal or Wise to the payout details in your profile, usually within 30 days of the end of each month. You are responsible for taxes on what you earn, and we may ask for tax forms before paying.</p>

      <h2>11. Changes</h2>
      <p>We may update this agreement. Changes apply to stories shared after the change. Stories already shared stay under the version they were shared with, unless you agree otherwise.</p>
    </Legal>
  );
}
