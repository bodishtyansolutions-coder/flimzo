"use server";
import { getDb, schema as s } from "./db";
import { tooMany } from "./rate-limit";
import { pollCounts, voterKey } from "./stories";

/** One vote per visitor per poll. Returns the live result. */
export async function voteStory(pollId: string, choice: number): Promise<{ ok: boolean; counts: [number, number] }> {
  if (typeof pollId !== "string" || !/^\d{4}-\d{2}-\d{2}-\d-[a-z0-9_]{1,80}$/i.test(pollId) || (choice !== 0 && choice !== 1)) return { ok: false, counts: [0, 0] };
  if (await tooMany("story-vote", 60, 600)) return { ok: false, counts: await pollCounts(pollId) };
  const voter = await voterKey(true);
  if (voter) {
    const db = await getDb();
    await db.insert(s.storyVote).values({ pollId, voter, choice }).onConflictDoNothing();
  }
  return { ok: true, counts: await pollCounts(pollId) };
}
