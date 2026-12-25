// Keeps production moving when no studio window is open. Run next to the app: npm run worker
const url = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3100").replace(/\/$/, "");
const secret = process.env.CRON_SECRET;
if (!secret) {
  console.error("Set CRON_SECRET (the same value the studio uses) and start again.");
  process.exit(1);
}
console.log(`Working for ${url}`);
for (;;) {
  try {
    const r = await fetch(`${url}/api/tick`, { headers: { authorization: `Bearer ${secret}` } });
    if (!r.ok) console.error(`The studio answered ${r.status}`);
  } catch (e) {
    console.error("The studio is not reachable:", e.message);
  }
  await new Promise((r) => setTimeout(r, 5000));
}
