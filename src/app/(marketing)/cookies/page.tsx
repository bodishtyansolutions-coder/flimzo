import { Legal } from "@/components/legal";

export const metadata = { title: "Cookie Policy" };

export default function Cookies() {
  return (
    <Legal title="Cookie Policy">
      <p>Flimza uses cookies and similar technologies such as local storage to run the Service and understand how it is used.</p>
      <h2>Strictly necessary</h2>
      <ul>
        <li><b>Session cookies</b> keep you signed in and protect your account.</li>
        <li><b>Subtitle choice</b> (flz_subtitles, in local storage) remembers the subtitle language you picked in the player.</li>
        <li><b>Support cookie</b> (flz_guest) remembers your help conversation if you are not signed in.</li>
        <li><b>Payment cookies</b> set by Stripe during checkout to prevent fraud.</li>
      </ul>
      <h2>Analytics (only with your consent)</h2>
      <p>With your permission we use PostHog and our own first-party analytics to count page views, see which features people use and fix problems. When analytics are allowed, local storage keeps an anonymous identifier (flz_anon). Analytics cookies and identifiers are not set until you choose &quot;Accept all&quot; or switch Analytics on.</p>
      <h2>Marketing</h2>
      <p>We do not currently use marketing or advertising cookies. If we start, they will stay off until you allow them.</p>
      <h2>Your choice is remembered</h2>
      <p>If you arrive through a Flimza partner&apos;s page or link, we set a first-party cookie called flz_aff that remembers which partner sent you, for up to 60 days. It lets us give you the partner&apos;s free month and credit them if you sign up. It contains no personal information and is never shared with other companies.</p>
      <p>We store your choice in a first-party cookie called flz_consent for 12 months, then ask again. You can change it at any time from &quot;Cookie settings&quot; at the bottom of every page. Rejecting is as easy as accepting, and rejecting does not limit what you can watch.</p>
      <h2>Privacy signals</h2>
      <p>If your browser sends Global Privacy Control or Do Not Track, we treat it as a refusal of analytics and marketing, and the related switches stay off. Under the CCPA and CPRA this also serves as a request to opt out of the sale or sharing of personal information. We do not sell personal information.</p>
      <h2>Managing cookies in your browser</h2>
      <p>You can also block or delete cookies in your browser settings. If you block strictly necessary cookies, you will not be able to sign in or check out.</p>
      <p>Questions: privacy@flimza.com.</p>
    </Legal>
  );
}
