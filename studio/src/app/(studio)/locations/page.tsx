import type { Metadata } from "next";
import { AssetList } from "@/components/asset-list";
import { assetGroups } from "@/lib/lists";

export const metadata: Metadata = { title: "Locations" };

export default async function Locations() {
  return (
    <>
      <h1 className="text-xl font-semibold">Locations</h1>
      <p className="mt-1 max-w-prose text-soft">Lock a place once and its walls, furniture and light stay the same in every shot.</p>
      <AssetList type="location" groups={await assetGroups("location")} />
    </>
  );
}
