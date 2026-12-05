import { Chrome } from "@/components/chrome/chrome";
import { AppFrame } from "@/components/chrome/app-frame";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Chrome>
      <AppFrame>{children}</AppFrame>
    </Chrome>
  );
}
