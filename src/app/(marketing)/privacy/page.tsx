import { Legal } from "@/components/legal";
import { COMPANY } from "@/lib/env";

export const metadata = { title: "Privacy Policy" };

export default function Privacy() {
  return (
    <Legal title="Privacy Policy">
      <p>This Privacy Policy explains how {COMPANY.legalName} (&quot;Flimza&quot;, &quot;we&quot;) collects, uses and shares information when you use Flimza at {COMPANY.domain} and in our apps.</p>
      <h2>Information we collect</h2>
      <ul>
        <li><b>Account information:</b> your name, email address and password (stored as a secure hash), or the profile details shared by Google or Apple if you sign in with them.</li>
        <li><b>Purchases:</b> what you bought, the amount and the date. Card details are collected and stored by Stripe, Apple or Google, not by us.</li>
        <li><b>Viewing and activity:</b> episodes you watch and how far, series you save, rate or comment on, rewards you claim and invites you send.</li>
        <li><b>Support:</b> messages you send through Flimza Help, live chat or our contact form.</li>
        <li><b>Device and usage data:</b> IP address, browser and device type, pages visited, approximate location derived from IP, and cookies or similar technologies (see our Cookie Policy).</li>
      </ul>
      <h2>How we use information</h2>
      <ul>
        <li>To provide the Service: stream episodes, remember your progress, run your wallet and subscription.</li>
        <li>To personalize recommendations and match scores.</li>
        <li>To process payments and prevent fraud and abuse.</li>
        <li>To answer support requests. Messages to Flimza Help may be processed by a third-party language-processing provider to generate instant replies.</li>
        <li>To measure and improve the Service with analytics.</li>
        <li>To send service emails such as receipts and password resets, and, if you agree, news about new series.</li>
      </ul>
      <h2>How we share information</h2>
      <p>We do not sell your personal information. We share it only with service providers who process it on our behalf, including hosting and database (Supabase, Vercel), payments (Stripe; Apple and Google for in-app purchases; RevenueCat for subscription management in our apps), analytics (PostHog), video delivery (Mux), email (Resend) and support automation (DeepSeek). We may also share information to comply with law, to protect rights and safety, or as part of a merger or acquisition.</p>
      <h2>Retention</h2>
      <p>We keep account data while your account is active and delete or anonymize it within 30 days after you delete your account, except where we must keep records longer for legal, tax or fraud-prevention reasons.</p>
      <h2>Your rights</h2>
      <p>Depending on where you live (for example California, Colorado, Virginia, the EU or the UK), you may have the right to access, correct, delete or export your personal information, to object to or limit certain processing, and to opt out of targeted advertising. To make a request, email {COMPANY.privacyEmail}. We will not discriminate against you for exercising these rights.</p>
      <h2>Children</h2>
      <p>The Service is not directed to children under 13, and we do not knowingly collect personal information from them. If you believe a child has given us information, contact us and we will delete it.</p>
      <h2>International transfers</h2>
      <p>We are based in the United States and process information there and in other countries where our providers operate, using appropriate safeguards where required.</p>
      <h2>Security</h2>
      <p>We use encryption in transit, hashed passwords and access controls to protect your information. No system is perfectly secure, so please use a strong, unique password.</p>
      <h2>Changes</h2>
      <p>We will post any changes here and update the date above. If changes are material we will notify you.</p>
    </Legal>
  );
}
