import { headers } from "next/headers";
import { SecurityForms } from "@/components/account/security";
import { requireViewer } from "@/lib/session";
import { auth } from "@/lib/auth";

export const metadata = { title: "Security" };

export default async function Security() {
  await requireViewer("/account/security");
  const s = await auth.api.getSession({ headers: await headers() });
  return <SecurityForms currentToken={s?.session.token ?? null} />;
}
