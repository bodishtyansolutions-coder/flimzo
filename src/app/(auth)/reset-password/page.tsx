import { Suspense } from "react";
import { ResetForm } from "@/components/auth/forms";

export const metadata = { title: "Choose a new password" };

export default function Reset() {
  return (
    <div className="animate-fade-up">
      <p className="eyebrow">Account</p>
      <h1 className="mt-3 text-[2.25rem] font-semibold leading-[1.05] tracking-[-0.045em]">Choose a new password</h1>
      <p className="mt-2 mb-8 text-mute">At least 8 characters.</p>
      <Suspense>
        <ResetForm />
      </Suspense>
    </div>
  );
}
