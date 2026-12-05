import { PrivacyForms } from "@/components/account/privacy";
import { requireViewer } from "@/lib/session";

export const metadata = { title: "Privacy and data" };

export default async function Privacy() {
  await requireViewer("/account/privacy");
  return <PrivacyForms />;
}
