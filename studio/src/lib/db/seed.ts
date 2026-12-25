import "server-only";
import { schema, type DB } from "./index";

/** First run only: Dracula, from the series bible. */
export async function seed(db: DB) {
  const done = await db.insert(schema.setting).values({ key: "seeded", value: true }).onConflictDoNothing().returning();
  if (!done.length) return;
  const seriesId = "ser_dracula";
  await db.insert(schema.series).values({
    id: seriesId,
    title: "Dracula",
    motto: "Blood remembers.",
    logline: "A 595-year-old prince hides in plain sight as the richest man in Eastern Europe, until a journalist walks in wearing the face of the woman he lost.",
    story:
      "Bucharest, today. Alexander Valerius runs Valerius Holdings and is never seen in daylight. He is Vlad Dracula, brought back from death by a pact with Amadis so he could protect Ilona. The price: love must always be fed. Ilona fell from the tower of Poenari in 1462. Ilinca Petrescu, a journalist chasing a story about missing girls, has her face. He should kill her. Instead he falls in love again.\n\nThe question through the whole saga: is Ilinca really Ilona reborn, or a trap built to destroy him?",
    style: "Vertical cinematic drama, 35mm film look, deep blacks, cold blue shadows with warm practical light, shallow depth of field.",
    rules: "A twist in every episode. A hook in the first three seconds. Every episode ends on a cliffhanger.",
  }).onConflictDoNothing();
  const seasons: [string, string, string, string][] = [
    ["A Kiss of Blood and Ashes", "Love is the first debt.", "Ilinca's investigation brings her to Vlad. Bodies appear across Bucharest and he is blamed. Flashbacks tell the origin: the hostage boys, the father's murder, Mircea buried alive, the pact with Amadis, and Ilona's fall.", "Ilinca's mother is one of the Sisters."],
    ["The Queen of Red Water", "Beauty drinks first.", "Elizabeth Báthory, Vlad's immortal former lover, returns to claim him and destroy Ilinca. Flashbacks to 1600s Transylvania reveal their romance and the war that ended it.", "Báthory and Mircea have been working together all along."],
    ["Hunters Under the Crescent Moon", "The moon never forgets.", "The Order of the Crescent goes public and turns the world against Vlad. Kerem Osman closes in. Flashbacks to Victorian London show the hunt that made the legend.", "Ilinca betrays Vlad to save her family."],
    ["A Night Without Dawn", "Every empire dies at night.", "War breaks out among the old ones and Bucharest is the battlefield. Flashbacks to the Second World War show the fight over the secret in Vlad's castle.", "Radu is alive, and has been for 500 years."],
    ["The Last Heir of Darkness", "Blood always comes home.", "Ilinca is pregnant with the first child ever born to an immortal, and every hidden power wants it. The final war with Amadis begins.", "The child was the true price of the pact from the beginning."],
  ];
  await db.insert(schema.season).values(
    seasons.map(([title, tagline, summary, twist], i) => ({ id: `sea_dracula_${i + 1}`, seriesId, number: i + 1, title, tagline, summary, twist })),
  ).onConflictDoNothing();
  const cast: [string, string, string][] = [
    ["Vlad Dracula", "Prince of Wallachia, now Alexander Valerius, owner of Valerius Holdings", "Charming, ruthless, haunted. Would burn the world for love, and has."],
    ["Ilinca Petrescu", "Investigative journalist, 27", "Fearless and stubborn. Has Ilona's face."],
    ["Ilona", "The healer from Arefu, 1462", "Saved Vlad and loved him. Same face as Ilinca."],
    ["Amadis", "The Ancient of love and desire", "Warm, beautiful, irresistible. Owns the most exclusive clubs in the world."],
    ["Mammon", "The Ancient of gold", "Quietly funds Vlad and all his enemies."],
    ["The Pale King", "The Ancient of death", "The only thing Amadis fears."],
    ["Vesper", "One of the three Sisters", "Immortal. Runs Europe's most exclusive modeling agency."],
    ["Lilith", "One of the three Sisters", "Immortal. Feeds on desire."],
    ["Nyx", "One of the three Sisters", "Immortal. Feeds on desire."],
    ["Mircea", "Vlad's older brother, king of the Hollow", "Buried alive in 1447. Now a rival tycoon."],
    ["Radu", "Vlad's younger brother", "Beautiful. The Sultan's lover and spy."],
    ["Kerem Osman", "Grand Master of the Order of the Crescent", "Elegant, patient, devout. Has trained his whole life to kill one man."],
    ["Elizabeth Báthory", "The Blood Countess", "Immortal. Vlad's former lover and most dangerous rival."],
  ];
  const places: [string, string, string][] = [
    ["Valerius Tower, Vlad's office", "Top floor of a black glass tower over Bucharest. One long desk, no mirrors, city lights behind floor-to-ceiling windows.", "Night only. Cold city light from the windows, one warm desk lamp."],
    ["Poenari Castle tower", "Ruined stone tower high over the Argeș valley, 1462.", "Moonlight and torches, mist below."],
    ["Amadis's club", "Private club behind an unmarked door. Red velvet, black marble, dancers behind smoked glass.", "Deep red and gold, moving light, faces half in shadow."],
  ];
  const base = Date.now();
  await db.insert(schema.asset).values([
    ...cast.map(([name, role, look], i) => ({ id: `ast_dracula_c${i + 1}`, seriesId, type: "character" as const, name, role, look, createdAt: new Date(base + i) })),
    ...places.map(([name, look, lighting], i) => ({ id: `ast_dracula_l${i + 1}`, seriesId, type: "location" as const, name, look, lighting, createdAt: new Date(base + 100 + i) })),
  ]).onConflictDoNothing();
}
