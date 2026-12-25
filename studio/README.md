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

## Create

One box for one shot: write what happens, type `@` for a locked character or place, add pictures from the library, and send one to four versions. Film, framing, movement, camera, colour and light all start on **Auto**, which adds nothing to the prompt. A choice made for a series applies to its scenes, a scene can change it, and a camera or lighting line in the script wins over both.

The options and the words they send live in `src/lib/direction.ts`. They belong to the studio, not to a model, so a new model can use all of them at once.

## Money

- **Paid services are off** until you switch them on in Costs. The daily limit starts at $10.
- The price of a job is counted before it is sent. A clear refusal is taken off again.
- If the connection breaks while a job is being sent, the shot stops and is never sent again on its own, because it may have been charged.
- Amounts are list prices from `src/lib/models.ts`. The bill of each service is what counts.

## How production moves

Every shot is a row in the database. An open studio window moves the queue every two seconds. To keep going with no window open, set `CRON_SECRET` and run `npm run worker`, or let a scheduler call `GET /api/tick` with `Authorization: Bearer <CRON_SECRET>`.

waiting → sending → rendering → checking → done, or needs you / failed.

After each clip, five frames are compared with the locked faces. Under the needed match, the shot is made again until its tries run out, then it waits for you with the closest take.

## Shots that match

With "Match earlier shots" on, each shot of a scene also gets one or two pictures of earlier shots: the same camera position first, then the same people. It keeps the room, clothes and positions, while faces still come only from the locked pictures. A shot waits for the ones it needs, and passes over a shot that failed or needs you. H3 models charge for these pictures, and the price on the scene includes them.

## Edit an episode

"Edit the episode" on the script page puts the newest finished shots of every scene in order, with subtitles from the dialogue. Trim by dragging the edges, split, reorder, dissolve, add music, then press "Make the episode". ffmpeg builds one 1080p file at 24 frames a second, sets the loudness to -14 LUFS, lowers music under speech, matches colours inside a scene, and checks the result for black, frozen and silent parts. The edit is `src/lib/cut.ts` (shared, no server code), the rendering `src/lib/finish.ts`. The XML download opens in DaVinci Resolve and Premiere Pro and points to the clips on this computer.

Work taken from open source projects is listed in [THIRD_PARTY.md](THIRD_PARTY.md).

## Put it online

Create a second Vercel project from this repository with **Root Directory** `studio`, and set the variables from `.env.example`. `STUDIO_SECRET`, `STUDIO_SETUP_CODE`, `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are required online. Tables live in their own `studio` schema, so the public site's Supabase project can be shared.

## Add a video model

Add a line to `MODELS` in `src/lib/models.ts`. A new company also needs an adapter in `src/lib/providers.ts`.

## Checks

`npm run typecheck`, `npm run lint`, `npm test`. No test calls a paid service.
