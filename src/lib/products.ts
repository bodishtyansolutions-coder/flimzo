export type Product =
  | { id: string; kind: "coins"; name: string; priceCents: number; coins: number; bonus: number; badge?: string }
  | { id: string; kind: "pass"; name: string; priceCents: number; interval: "week" | "month" | "year"; introCents?: number; badge?: string; days: number };

export const PRODUCTS: Product[] = [
  { id: "coins_500", kind: "coins", name: "Starter", priceCents: 499, coins: 500, bonus: 50 },
  { id: "coins_1000", kind: "coins", name: "Popular", priceCents: 999, coins: 1000, bonus: 200, badge: "Most popular" },
  { id: "coins_2000", kind: "coins", name: "Binge", priceCents: 1999, coins: 2000, bonus: 600 },
  { id: "coins_5000", kind: "coins", name: "Mega", priceCents: 4999, coins: 5000, bonus: 2500, badge: "Best value" },
  { id: "pass_week", kind: "pass", name: "Weekly", priceCents: 699, introCents: 299, interval: "week", days: 7 },
  { id: "pass_month", kind: "pass", name: "Monthly", priceCents: 1999, interval: "month", days: 30, badge: "Most popular" },
  { id: "pass_year", kind: "pass", name: "Yearly", priceCents: 7999, interval: "year", days: 365, badge: "Save 78%" },
];

export const getProduct = (id: string) => PRODUCTS.find((p) => p.id === id);

export const EPISODE_COINS = 25;
export const FREE_EPISODES = 6;
export const WELCOME_BONUS = 100;
export const REFERRAL_BONUS = 200;
export const CHECKIN_LADDER = [10, 15, 20, 25, 30, 40, 80];

export const MISSIONS = [
  { id: "watch_3", title: "Watch 3 episodes today", coins: 15, goal: 3, metric: "episodes_today" },
  { id: "finish_series", title: "Finish any episode to the end", coins: 10, goal: 1, metric: "completed_today" },
  { id: "add_list", title: "Add a series to My List", coins: 5, goal: 1, metric: "list_today" },
  { id: "rate", title: "Rate a series", coins: 5, goal: 1, metric: "rated_today" },
  { id: "comment", title: "Leave a comment on an episode", coins: 5, goal: 1, metric: "comment_today" },
] as const;
