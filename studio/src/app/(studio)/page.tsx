import type { Metadata } from "next";
import { Live } from "@/components/live";
import { getLive } from "@/lib/live";

export const metadata: Metadata = { title: "Live" };

export default async function LivePage() {
  return <Live first={await getLive()} />;
}
