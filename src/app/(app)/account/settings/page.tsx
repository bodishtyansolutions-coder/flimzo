import { SettingsForms } from "@/components/account/settings";
import { requireViewer } from "@/lib/session";
import { getPrefs } from "@/lib/prefs";

export const metadata = { title: "Settings" };

export default async function Settings() {
  const v = await requireViewer("/account/settings");
  const p = await getPrefs(v.id);
  return (
    <SettingsForms
      autoplayNext={p.autoplayNext}
      autoplayPreviews={p.autoplayPreviews}
      subtitles={!!p.subtitles}
      dataSaver={p.dataSaver}
      emailNewEpisodes={p.emailNewEpisodes}
      emailOffers={p.emailOffers}
      emailFounder={p.emailFounder}
      language={p.language}
      subtitleLanguage={p.subtitleLanguage}
      maturityLimit={p.maturityLimit}
      hasPin={!!p.pinHash}
    />
  );
}
