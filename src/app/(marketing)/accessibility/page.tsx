import { Legal } from "@/components/legal";
import { COMPANY } from "@/lib/env";

export const metadata = { title: "Accessibility" };

export default function Accessibility() {
  return (
    <Legal title="Accessibility" eyebrow="Accessibility statement">
      <p>We want everyone to be able to enjoy Flimza. We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.1 at level AA, and we test with keyboards, screen readers and zoom.</p>
      <h2>What we support today</h2>
      <ul>
        <li>Full keyboard control of the player: space to play or pause, arrow keys to change episodes, M to mute.</li>
        <li>Labelled buttons and controls for screen readers.</li>
        <li>Subtitles where available, with a default you can set in Settings.</li>
        <li>Reduced motion: if your device asks for less motion, we turn down animations.</li>
        <li>Text that scales with your browser zoom up to 200% without losing content.</li>
        <li>Autoplay controls for episodes and previews in Settings.</li>
      </ul>
      <h2>Known gaps</h2>
      <p>Some older series don&apos;t have subtitles yet and some poster art has no text alternative beyond the series title. We are working through both.</p>
      <h2>Tell us</h2>
      <p>If something gets in your way, email {COMPANY.supportEmail} with &quot;Accessibility&quot; in the subject, or use Help from any page. We aim to reply within 2 business days.</p>
    </Legal>
  );
}
