import type { Reader, Readings } from "./db/schema";

export const READERS: { id: Reader; name: string; about: string }[] = [
  { id: "twist", name: "Twist checker", about: "Hook, reversals and cliffhanger" },
  { id: "continuity", name: "Continuity checker", about: "Who knows what, and what contradicts earlier episodes" },
  { id: "critic", name: "Tough critic", about: "Where an impatient viewer would swipe away" },
];
/** Estimates at list price, not measured yet: an answer costs about one cent. */
export const TEAM_USD = { improve: 0.15, read: 0.04, season: 0.02 };

const all = (r: Readings) => READERS.flatMap((x) => r[x.id] ?? []);
const musts = (r: Readings) => all(r).flatMap((x) => x.notes).filter((n) => n.must).length;
export const scoreOf = (r: Readings | null | undefined) => (r && all(r).length ? all(r).reduce((n, x) => n + x.score, 0) / all(r).length : null);
/** Ready to film: every reader gives an 8, and nobody insists on a change. */
export const passes = (r: Readings) => all(r).length === READERS.length && all(r).every((x) => x.score >= 8) && !musts(r);
/** An unsolved must weighs as much as a whole point. */
export const better = (a: Readings, b: Readings) => scoreOf(a)! - musts(a) > scoreOf(b)! - musts(b);
