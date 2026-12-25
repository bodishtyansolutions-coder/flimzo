import assert from "node:assert/strict";
import { test } from "node:test";
import { getModel, priceOf } from "../src/lib/models";
import { choosePictures, cutScene, namedIn, pictureCount, writePrompt, type Reference } from "../src/lib/prompt";
import { scorePeople, type Face } from "../src/lib/faces";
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
