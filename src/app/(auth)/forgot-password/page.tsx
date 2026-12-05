import Link from "next/link";
import { ForgotForm } from "@/components/auth/forms";

export const metadata = { title: "Reset password" };

export default function Forgot() {
  return (
    <div className="animate-fade-up">
      <p className="eyebrow">Account</p>
      <h1 className="mt-3 text-[2.25rem] font-semibold leading-[1.05] tracking-[-0.045em]">Forgot your password?</h1>
      <p className="mt-2 mb-8 text-mute">Enter your email and we&apos;ll send you a link to set a new one.</p>
      <ForgotForm />
      <p className="mt-8 text-[14px] text-white/45"><Link href="/login" className="text-white hover:underline">Back to log in</Link></p>
    </div>
  );
}
