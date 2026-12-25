import { Nav } from "@/components/nav";
import { requireOwner } from "@/lib/auth";

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  await requireOwner();
  return (
    <div className="md:flex">
      <Nav />
      <main className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-7">{children}</main>
    </div>
  );
}
