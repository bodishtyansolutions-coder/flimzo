import { requireStaff } from "@/lib/session";
import { Inbox } from "@/components/admin/inbox";

export const metadata = { title: "Support inbox" };

export default async function SupportInbox() {
  const v = await requireStaff();
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-[2rem] font-semibold tracking-[-0.03em]">Support inbox</h1>
        <p className="text-sm text-white/56">People who asked to talk to a person, and messages from the contact form. Replies appear in their chat right away, and form messages are also emailed.</p>
      </header>
      <Inbox me={v.name.split(" ")[0]} />
    </div>
  );
}
