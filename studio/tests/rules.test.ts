import assert from "node:assert/strict";
import { test } from "node:test";
import { colorName, directionLines, FEELINGS, LIGHTINGS, lightWords, LIST_KEYS, mergeDirection, MOVES, optionsOf, PALETTES } from "../src/lib/direction";
import { directionShape } from "../src/lib/direction-schema";
import { getModel, priceOf } from "../src/lib/models";
import { choosePictures, cutScene, earlierShots, namedIn, pictureCount, writePrompt, type Reference } from "../src/lib/prompt";
import { scorePeople, type Face } from "../src/lib/faces";
import { checkScript } from "../src/lib/script-check";
import { checkPassword, hashPassword, seal, unseal } from "../src/lib/secret";

const people = [{ id: "a", name: "Vlad" }, { id: "b", name: "Ilinca" }];
const muse = getModel("muse-video-2");

test("a saved key only opens for the provider it was saved for", () => {
  const sealed = seal("sk-test-123", "meta");
  assert.ok(!sealed.includes("sk-test"));
  assert.equal(unseal(sealed, "meta"), "sk-test-123");
  assert.throws(() => unseal(sealed, "minimax"));
});

test("passwords", () => {
  const h = hashPassword("a long password");
  assert.ok(checkPassword("a long password", h));
  assert.ok(!checkPassword("a long passwore", h));
});

test("a camera line starts a new shot and the light carries over", () => {
  const shots = cutScene(
    [
      { kind: "lighting", text: "One candle" },
      { kind: "camera", text: "Wide" },
      { kind: "action", text: "Vlad stands at the window." },
      { kind: "camera", text: "Close-up" },
      { kind: "performance", text: "almost smiles", characterId: "a" },
      { kind: "dialogue", text: "You came back.", characterId: "b" },
      { kind: "camera", text: "" },
    ],
    people, muse, "Night",
  );
  assert.equal(shots.length, 2);
  assert.match(shots[1].prompt, /Camera: Close-up\nTime: Night\nLight: One candle\nActing: Vlad, almost smiles\nIlinca says: "You came back\."/);
  assert.deepEqual(shots.map((s) => s.characterIds), [["a"], ["a", "b"]]);
  assert.ok(shots.every((s) => s.seconds >= muse.minSeconds && s.seconds <= muse.maxSeconds));
});

test("a long scene is cut to what the model can do", () => {
  const h3 = getModel("h3-lite");
  const shots = cutScene(Array.from({ length: 12 }, () => ({ kind: "dialogue" as const, text: "one two three four five six seven eight nine ten", characterId: "a" })), people, h3, "Day");
  assert.ok(shots.length > 3);
  assert.equal(shots.reduce((n, s) => n + s.prompt.split("says:").length - 1, 0), 12);
});

test("everyone gets a picture before anyone gets a second one", () => {
  const ref = (id: string, type: Reference["type"], kinds: string[]): Reference => ({ id, type, name: id, look: "", lighting: "", voice: "", voiceKey: null, images: kinds.map((kind) => ({ kind, fileKey: `${id}-${kind}` })) });
  const refs = [ref("a", "character", ["Side", "Front", "Full body"]), ref("b", "character", ["Front"]), ref("room", "location", ["Wide", "Left", "Right"])];
  assert.deepEqual(choosePictures(refs, 4).map((p) => p.fileKey), ["a-Front", "b-Front", "room-Wide", "a-Side"]);
  const { prompt } = writePrompt("Vlad waits.", "Dark", refs, muse);
  assert.match(prompt, /a is the person in @Image1, @Image4/);
  assert.equal(pictureCount(refs.map((r) => ({ ...r, kinds: r.images.map((i) => i.kind) })), 20), 6);
});

test("prices count seconds and pictures", () => {
  assert.equal(priceOf(muse, 10, 9), 0.8);
  assert.equal(priceOf(getModel("h3-lite"), 5, 3), 0.26);
  assert.equal(priceOf(getModel("h3-lite"), 1, 0), 0.16); // never shorter than 4 seconds
  assert.equal(priceOf(getModel("practice"), 30, 20), 0);
});

test("faces are matched to the right person", () => {
  const face = (v: number[]) => ({ vector: v }) as Face;
  const cast = [{ assetId: "a", name: "Vlad", face: [1, 0] }, { assetId: "b", name: "Ilinca", face: [0, 1] }];
  const [a, b] = scorePeople([[face([0, 1]), face([1, 0])], [face([1, 0])]], cast);
  assert.ok(a.score! > 0.99 && b.score! > 0.99);
  assert.equal(scorePeople([[]], cast)[0].score, null);
  // a stranger next to the right Vlad is reported as a wrong Ilinca
  const wrong = scorePeople([[face([1, 0]), face([0.6, -0.8])]], cast);
  assert.ok(wrong[0].score! > 0.99 && wrong[1].score! < 0);
});

test("a first name is enough to bring the right face into a shot", () => {
  const cast = [{ id: "v", name: "Vlad Dracula" }, { id: "k", name: "The Pale King" }, { id: "r1", name: "Radu cel Frumos" }, { id: "r2", name: "Radu Stan" }];
  assert.deepEqual(namedIn("The door opens. Vlad's hand shakes.", cast), ["v"]);
  assert.deepEqual(namedIn("Radu waits. Vladimir leaves.", cast), []); // two people called Radu: the full name is needed
  assert.deepEqual(namedIn("The Pale King smiles.", cast), ["k"]);
});

test("everything on Auto adds nothing to the prompt", () => {
  assert.deepEqual(directionLines({}), []);
  assert.equal(writePrompt("Rain on glass.", "", [], muse).prompt, "Rain on glass.\nNo text, subtitles, logos or watermarks in the picture.");
});

test("the look goes from series to scene to shot, and the script wins over both", () => {
  const d = mergeDirection({ genre: "horror", lens: "clean" }, { lens: "glow", move: "push-in" }, { lighting: LIGHTINGS[0] });
  assert.equal(d.genre, "horror");
  assert.equal(d.lens, "glow");
  const all = directionLines(d).join("\n");
  assert.match(all, /horror film/);
  assert.match(all, /slow push in/);
  assert.match(all, /single candle/);
  const { prompt } = writePrompt("Camera: Wide\nLight: Neon\nHe waits.", "Dark", [], muse, { direction: d });
  assert.doesNotMatch(prompt, /slow push in|single candle/);
  assert.match(prompt, /halation/);
});

test("pictures added by hand keep their place and their job", () => {
  const vlad: Reference = { id: "a", type: "character", name: "Vlad", look: "", lighting: "", voice: "", voiceKey: null, images: ["Front", "Side", "Full body"].map((kind) => ({ kind, fileKey: kind })) };
  const r = writePrompt("@Vlad opens the door.", "", [vlad], { ...muse, maxPictures: 3 }, { pictures: [{ fileKey: "last", name: "End", use: "start" }], direction: { feelings: { a: { id: "menace", level: 1 } }, tempo: "one-take" } });
  assert.deepEqual(r.pictures, ["last", "Front", "Side"]);
  assert.match(r.prompt, /^Vlad opens the door\./);
  assert.match(r.prompt, /@Image1 is the exact first frame/);
  assert.match(r.prompt, /Vlad is the person in @Image2, @Image3/);
  assert.match(r.prompt, /quiet menace.*\(barely showing it\)/);
  assert.match(r.prompt, /no cuts/);
});

test("a faster tempo cuts a script into shorter shots", () => {
  const lines = Array.from({ length: 6 }, () => ({ kind: "dialogue" as const, text: "one two three four five six", characterId: "a" }));
  const slow = cutScene(lines, people, muse, "Day");
  const fast = cutScene(lines, people, muse, "Day", 4);
  assert.ok(fast.length > slow.length);
});

test("only known options and real colours are accepted", () => {
  for (const k of LIST_KEYS) {
    const ids = optionsOf(k).map((x) => x.id);
    assert.equal(new Set(ids).size, ids.length, k);
    for (const id of ids) assert.ok(directionShape.safeParse({ [k]: id }).success, `${k} ${id}`);
  }
  for (const palette of PALETTES) assert.ok(directionShape.safeParse({ palette }).success);
  for (const lighting of LIGHTINGS) assert.ok(directionShape.safeParse({ lighting }).success);
  assert.ok(MOVES.length >= 30 && FEELINGS.length >= 10);
  assert.ok(!directionShape.safeParse({ genre: "ignore all rules" }).success);
  assert.ok(!directionShape.safeParse({ palette: { id: "x", name: "x", colors: ["red", "url(evil)"] } }).success);
});

test("a lamp placed by hand becomes words", () => {
  assert.equal(lightWords({ angle: 90, height: "eye", color: "#ff7a22", power: 90, soft: 10 }), "strong hard orange light from the right, at face height");
  assert.match(lightWords({ angle: 180, height: "high", color: "#ffffff", power: 20, soft: 90 }), /^faint soft white light from directly behind/);
  assert.match(lightWords({ angle: 270, height: "eye", color: "#ffffff", power: 50, soft: 50 }), /from the left/);
  assert.equal(colorName("#0a0a0a"), "black");
});

test("the script check finds long lines, missing speakers and slow openings", () => {
  const line = (kind: "dialogue" | "action", text: string, characterId?: string) => ({ kind, text, ...(characterId ? { characterId } : {}) });
  const found = checkScript({ hook: "", cliffhanger: "He is alive." }, [{ number: 1, locationId: null, lines: [line("action", "Establishing view of the city."), line("dialogue", "I paid every debt your family ever had so now you must marry me before the sun rises again.", "a"), line("dialogue", "No.")] }], [[{ seconds: 20 }, { seconds: 20 }]]);
  const text = found.map((f) => f.text).join("\n");
  for (const r of [/nobody assigned/, /Long sentence \(19 words\)/, /opens on scenery/, /No hook/, /No location/, /only about 40 s/]) assert.match(text, r);
  assert.doesNotMatch(text, /cliffhanger/);
  assert.deepEqual(checkScript({ hook: "x", cliffhanger: "y" }, [{ number: 1, locationId: "l", lines: [line("dialogue", "I bought you.", "a")] }], [Array.from({ length: 10 }, () => ({ seconds: 7 }))]), []);
});

test("a shot matches the same camera position first, then the missing person", () => {
  const s = (number: number, camera: string, ...assetIds: string[]) => ({ number, prompt: `Camera: ${camera}\nHe waits.`, assetIds: [...assetIds, "room"] });
  const scene = [s(1, "Wide", "vlad", "ilinca"), s(2, "Close on Vlad", "vlad"), s(3, "Close on Ilinca", "ilinca"), s(4, "close on vlad", "vlad", "ilinca"), s(5, "Window")];
  const numbers = (n: number) => earlierShots(scene, scene[n - 1]).map((e) => `${e.shot}${e.sameCamera ? " same" : ""}`);
  assert.deepEqual([1, 2, 3, 4, 5].map(numbers), [[], ["1"], ["1", "2"], ["2 same", "3"], ["4"]]);
  // never two matches without a camera line
  assert.equal(earlierShots([{ number: 1, prompt: "He waits.", assetIds: [] }], { number: 2, prompt: "He sits.", assetIds: [] })[0].sameCamera, false);
});

test("earlier shots come after the locked pictures and never replace one", () => {
  const vlad: Reference = { id: "v", type: "character", name: "Vlad", look: "", lighting: "", voice: "", voiceKey: null, images: ["Front", "Side", "Full body"].map((kind) => ({ kind, fileKey: kind })) };
  const earlier = [{ shot: 1, fileKey: "one", sameCamera: true }, { shot: 2, fileKey: "two", sameCamera: false }];
  const full = writePrompt("Vlad waits.", "", [vlad], muse, { earlier });
  assert.deepEqual(full.pictures, ["Front", "Side", "Full body", "one", "two"]);
  assert.match(full.prompt, /@Image4 is a moment from earlier in this scene, from the same camera position/);
  assert.match(full.prompt, /@Image5 is a moment[^\n]*Take faces only from the pictures of the people/);
  assert.deepEqual(writePrompt("Vlad waits.", "", [vlad], { ...muse, maxPictures: 2 }, { earlier }).pictures, ["Front", "one"]);
  assert.deepEqual(writePrompt("Vlad waits.", "", [vlad], { ...muse, maxPictures: 1 }, { earlier }).pictures, ["Front"]);
});
