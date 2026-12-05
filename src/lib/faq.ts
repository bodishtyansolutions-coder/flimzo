export type Faq = { q: string; a: string; topic: string };

export const FAQ: Faq[] = [
  { topic: "Getting started", q: "What is Flimzo?", a: "Flimzo is a streaming service for vertical series: gripping stories told in episodes of about 90 seconds, made to watch on your phone. You can also watch on any computer at flimzo.com." },
  { topic: "Getting started", q: "Is Flimzo free?", a: "Yes. The first 6 episodes of every series are free, and you can watch episode 1 without an account. After that you can unlock episodes with coins or get Flimzo Pass for unlimited viewing." },
  { topic: "Getting started", q: "Which devices can I watch on?", a: "Any modern browser on phone, tablet or computer. Your progress syncs across devices when you are logged in. Our iOS and Android apps are coming soon." },
  { topic: "Coins and Pass", q: "How do coins work?", a: "Each locked episode costs 25 coins to unlock, and once unlocked it is yours to rewatch anytime. You get 100 coins when you sign up, earn more through daily check-ins and missions, or buy coin packs in your Wallet. Bonus coins are spent before purchased coins." },
  { topic: "Coins and Pass", q: "What is Flimzo Pass?", a: "Flimzo Pass unlocks every episode of every series, in full HD, with early access to new drops. It is available weekly ($6.99, first week $2.99), monthly ($19.99) or yearly ($79.99)." },
  { topic: "Coins and Pass", q: "How do I cancel Flimzo Pass?", a: "Open Account, then Billing, and choose Cancel Pass. You keep the Pass until the end of the period you paid for, and you can resume it any time before then." },
  { topic: "Coins and Pass", q: "Do bonus coins expire?", a: "Bonus coins from check-ins, missions and invites can expire 30 days after you earn them. Purchased coins never expire." },
  { topic: "Coins and Pass", q: "Can I get a refund?", a: "Coins that you bought and have not spent can be refunded within 14 days of purchase. Pass charges can be refunded within 48 hours if you have not watched locked episodes. See our Refund Policy or contact support." },
  { topic: "Rewards", q: "How do daily check-ins work?", a: "Open Rewards once a day and tap Check in. Rewards grow each day of your streak, from 10 coins on day 1 up to 80 coins on day 7, then the streak starts again. Missing a day resets the streak." },
  { topic: "Rewards", q: "How do invites work?", a: "Share your invite code from the Rewards page. When a friend signs up with it, you both get 200 bonus coins." },
  { topic: "Account", q: "I forgot my password", a: "On the login page choose Forgot password, enter your email and we will send a reset link that is valid for one hour." },
  { topic: "Account", q: "How do I delete my account?", a: "Open Account, then Privacy and data, and choose Delete my account. It removes your profile, history, coins and comments for good and cancels any active Pass. You can download a copy of your data from the same page first." },
  { topic: "Watching", q: "A video won't play", a: "Check your connection, refresh the page and make sure your browser is up to date. If it still does not play, check our status page or contact support with the series name and episode number." },
  { topic: "Watching", q: "How do I go to the next episode?", a: "Swipe up, scroll, press the down arrow key or tap the arrow next to the player. Episodes also play one after another automatically." },
  { topic: "Account", q: "How do parental controls work?", a: "In Account, then Settings, pick the highest maturity rating the account can watch and set a 4-digit PIN. Anything rated above the limit asks for the PIN first." },
  { topic: "Account", q: "How do I sign out of other devices?", a: "Open Account, then Security. You'll see every device signed in to your account and can sign out of any of them, or all of them at once." },
  { topic: "Watching", q: "How do I turn off autoplay?", a: "Open Account, then Settings. Under Playback you can turn off autoplay for the next episode and for previews." },
  { topic: "Community", q: "Can I comment on episodes?", a: "Yes. Tap the comment icon while watching to read, reply and like comments. Please follow our Community Guidelines. You can report any comment from its menu." },
];

export const FAQ_TOPICS = [...new Set(FAQ.map((f) => f.topic))];
