import type { Metadata } from "next";
import { AssetList } from "@/components/asset-list";
import { assetGroups } from "@/lib/lists";

export const metadata: Metadata = { title: "Characters" };

export default async function Characters() {
  return (
    <>
      <h1 className="text-xl font-semibold">Characters</h1>
      <p className="mt-1 max-w-prose text-soft">Lock a character once and the same face goes with every shot. Every clip is compared with the locked face.</p>
      <AssetList type="character" groups={await assetGroups("character")} />
    </>
  );
}
