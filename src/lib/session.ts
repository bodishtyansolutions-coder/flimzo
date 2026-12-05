import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { getDb } from "./db";

export type Viewer = {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  role: string;
  referralCode?: string | null;
};

export const getViewer = cache(async (): Promise<Viewer | null> => {
  await getDb();
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) return null;
  const u = s.user as typeof s.user & { role?: string; banned?: boolean; referralCode?: string };
  if (u.banned) return null;
  return { id: u.id, name: u.name, email: u.email, image: u.image, role: u.role ?? "viewer", referralCode: u.referralCode };
});

export async function requireViewer(next = "/") {
  const v = await getViewer();
  if (!v) redirect(`/login?next=${encodeURIComponent(next)}`);
  return v;
}

export async function requireStaff() {
  const v = await getViewer();
  if (!v) redirect("/login?next=/admin");
  if (v.role !== "admin" && v.role !== "support") redirect("/");
  return v;
}

export async function requireAdmin() {
  const v = await requireStaff();
  if (v.role !== "admin") redirect("/admin/support");
  return v;
}
