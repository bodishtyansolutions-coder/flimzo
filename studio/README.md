# Flimza Studio

The private production studio behind Flimza: series planning, scripts, characters and locations with a locked look, a production queue with a face check, and live costs. One owner, one password. It is a separate app from the public site in the repository root.

## Run it on your computer

```
cd studio
npm install
npm run dev        # http://localhost:3100
```

It only answers on this computer, not on the Wi-Fi. On a Mac you can also double-click `Open Studio.command`. The first visit asks you to create a password. Data stays in `studio/.data`. The first start downloads two small face-check models (YuNet, MIT; SFace, Apache 2.0) and verifies them.

Without any API key you can use the free **Practice** model. It shows your reference pictures with a slow zoom, so the whole flow can be tried without spending.

## Money

- **Paid services are off** until you switch them on in Costs. The daily limit starts at $10.
- The price of a job is counted before it is sent. A clear refusal is taken off again.
- If the connection breaks while a job is being sent, the shot stops and is never sent again on its own, because it may have been charged.
- Amounts are list prices from `src/lib/models.ts`. The bill of each service is what counts.

## How production moves

Every shot is a row in the database. An open studio window moves the queue every two seconds. To keep going with no window open, set `CRON_SECRET` and run `npm run worker`, or let a scheduler call `GET /api/tick` with `Authorization: Bearer <CRON_SECRET>`.

waiting → sending → rendering → checking → done, or needs you / failed.

After each clip, five frames are compared with the locked faces. Under the needed match, the shot is made again until its tries run out, then it waits for you with the closest take.

## Put it online

Create a second Vercel project from this repository with **Root Directory** `studio`, and set the variables from `.env.example`. `STUDIO_SECRET`, `STUDIO_SETUP_CODE`, `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are required online. Tables live in their own `studio` schema, so the public site's Supabase project can be shared.

## Add a video model

Add a line to `MODELS` in `src/lib/models.ts`. A new company also needs an adapter in `src/lib/providers.ts`.

## Checks

`npm run typecheck`, `npm run lint`, `npm test`. No test calls a paid service.
