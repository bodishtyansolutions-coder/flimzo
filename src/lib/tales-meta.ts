/** Share Your Story: labels and texts shared by pages, forms and the admin (safe in the browser). */

export const THEMES = ["Love", "Betrayal", "Family", "Revenge", "Second chances", "Secrets", "Money", "Friendship", "Survival", "Workplace"] as const;

export const WARNINGS = ["Abuse", "Self-harm", "Violence", "Addiction", "Death", "Sexual content", "Crime"] as const;

export const TALE_STATUS: Record<string, { label: string; tone: "mute" | "warn" | "good" | "bad" | "accent" }> = {
  draft: { label: "Draft", tone: "mute" },
  review: { label: "In review", tone: "warn" },
  changes: { label: "Changes requested", tone: "warn" },
  published: { label: "Published", tone: "good" },
  rejected: { label: "Not published", tone: "bad" },
  hidden: { label: "Hidden", tone: "bad" },
  picked: { label: "Picked for a series", tone: "accent" },
  production: { label: "In production", tone: "accent" },
  released: { label: "Now a series", tone: "accent" },
};

/** Statuses the public can read. */
export const PUBLIC_STATUSES = ["published", "picked", "production", "released"];

export const REPORT_REASONS = [
  ["private", "Shares private information about someone"],
  ["harassment", "Harassment or hate"],
  ["false", "Not a true story / copied"],
  ["sexual", "Sexual content"],
  ["selfharm", "Self-harm or someone at risk"],
  ["spam", "Spam or advertising"],
  ["other", "Something else"],
] as const;

export const DEAL_STATUS: Record<string, string> = {
  offered: "Offer waiting",
  signed: "Signed",
  declined: "Declined",
  withdrawn: "Withdrawn",
  expired: "Expired",
};

/** Bump when the submission agreement changes; each story stores the version it was published under. */
export const AGREEMENT_VERSION = "2026-12-05";
export const CONTRACT_VERSION = "2026-12-05";

/** The points of the Story Submission Agreement, shown next to the tick box. Full text: /stories/terms */
export const AGREEMENT_POINTS = [
  ["You keep ownership", "Your story stays yours. Flimzo may show it on Flimzo and in its promotion while it is posted. Deleting it ends that."],
  ["Flimzo may consider it for a series", "If we want to make it into a series, we contact you. You give us 30 days to agree a deal before signing with anyone else."],
  ["Only a signed deal is a deal", "Flimzo makes many shows and some may be similar. Similar ideas, themes or tropes alone give no claim. Payment comes only with a signed Story Adaptation Agreement."],
  ["It's yours to tell", "It is your own story or you have permission. You changed the names and details of other people and posted nothing private about anyone who can be identified."],
  ["You are 18 or older", "And Flimzo may email or call you about your story."],
] as const;

export const PROMPTS = [
  "The message I wasn't supposed to see",
  "The day I found out who my father really was",
  "My best friend married my ex",
  "I said no to a million dollars",
  "We were strangers on the last train",
  "The boss who tried to ruin me",
  "My sister's secret wedding",
  "I came back to the town that threw me out",
];

export const money = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: c % 100 ? 2 : 0 });

export const readMinutes = (body: string) => Math.max(1, Math.round(body.trim().split(/\s+/).length / 220));

export type TaleCard = {
  id: string;
  slug: string;
  title: string;
  hook: string;
  themes: string[];
  author: { name: string; handle: string | null; avatar: string };
  minutes: number;
  votes: number;
  comments: number;
  saves: number;
  status: string;
  featured: boolean;
  publishedAt: string | null;
  series?: { slug: string; title: string } | null;
};
