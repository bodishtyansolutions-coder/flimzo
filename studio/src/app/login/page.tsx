import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/sign-in";
import { signedIn } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function Login() {
  if (await signedIn()) redirect("/");
  const first = !(await (await getDb()).select({ id: schema.owner.id }).from(schema.owner)).length;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon.svg" alt="" width={44} height={44} className="mb-6 rounded-xl ring-1 ring-white/15" />
      <h1 className="text-2xl font-semibold tracking-tight">{first ? "Create your studio password" : "Flimza Studio"}</h1>
      <p className="mt-1.5 text-soft">{first ? "Only you will use it. At least 10 characters." : "Sign in to continue."}</p>
      <SignInForm first={first} needsCode={first && Boolean(process.env.STUDIO_SETUP_CODE)} />
    </main>
  );
}
