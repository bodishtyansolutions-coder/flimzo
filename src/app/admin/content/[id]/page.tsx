import { redirect } from "next/navigation";

export default async function ContentItem({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(id === "new" ? "/admin/studio" : `/admin/studio/${id}`);
}
