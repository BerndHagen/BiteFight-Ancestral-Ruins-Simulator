import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { parseGameText, parseLayerText, parsePitsText } from "../src/app/import.js";
import { layerCap, layerLimit, layerOfLimit, typeMultiplier } from "../src/data/units.js";
import { optimize } from "../src/engine/optimizer.js";
import { simulateBattle } from "../src/engine/battle.js";

const page = (name) => readFileSync(new URL(`./fixtures/pages/${name}`, import.meta.url), "utf8");
const LAYER_62 = { skeleton: 12, zombie: 4, cultist: 14, bonewing: 16, bloatedCorpse: 13, wraith: 10, revenant: 10, boneGiant: 7, broodmother: 2 };
const LAYER_74 = { skeleton: 12, zombie: 10, cultist: 19, bonewing: 7, bloatedCorpse: 16, wraith: 10, revenant: 10, boneGiant: 5, broodmother: 6, lich: 2 };

test("layer page text: enemy formation and army strength cap", () => {
  const r = parseLayerText(page("layer-062-de.txt"));
  assert.deepEqual(r.enemy, LAYER_62);
  assert.equal(r.cap, 630);
  assert.equal(r.layer, 62, "the page does not name the layer; its limit does");
  assert.deepEqual(r.warnings, []);
});

test("layer 74 page text: a formation with Liches, and the Lich's army strength", () => {
  const r = parseLayerText(page("layer-074-de.txt"));
  assert.deepEqual(r.enemy, LAYER_74);
  assert.equal(r.cap, 750);
  assert.equal(r.layer, 74);
  assert.deepEqual(r.warnings, [], "attack and HP on every card match the catalogue");
  // The cards do not show army strength, but the limit is the sum of it.
  const { lich, ...others } = LAYER_74;
  assert.equal((r.cap - layerCap(others)) / lich, 30);
  assert.equal(layerCap(LAYER_74), r.cap);
});

test("Nourishing Pits text: units ready per tier", () => {
  const r = parsePitsText(page("nourishing-pits-de.txt"));
  assert.deepEqual(r.available, { t1: 387, t2: 108, t3: 353, t4: 6, t5: 26, t6: 1 });
  assert.deepEqual(r.resting, { t1: 153, t2: 63, t3: 125, t4: 70, t5: 0, t6: 12 });
  assert.equal(parseGameText(page("nourishing-pits-de.txt")).kind, "pits");
});

test("English layer text is read too", () => {
  const text = "Enemy\n3\nSkeleton\n3\n4\n12\n1\nBone Giant\n10\n25\n7\nArmy Strength: 0 / 152\nYour Units\n5\nBat Swarm\n8\n2";
  const r = parseGameText(text);
  assert.equal(r.kind, "layer");
  assert.deepEqual(r.enemy, { skeleton: 12, boneGiant: 7 });
  assert.equal(r.cap, 152);
});

test("the limit is 10 x layer + 10 and equals the enemy army strength in every report", () => {
  assert.deepEqual([1, 2, 20, 78, 79, 81].map(layerLimit), [20, 30, 210, 790, 800, 820]);
  for (let layer = 1; layer <= 999; layer++) assert.equal(layerOfLimit(layerLimit(layer)), layer);
  for (const limit of [0, 10, 152]) assert.equal(layerOfLimit(limit), null);
  assert.equal(layerCap({ skeleton: 3, zombie: 9, cultist: 3 }), layerLimit(2), "layer 2, Italian client");
  const dir = new URL("./fixtures/reports/", import.meta.url);
  for (const file of readdirSync(dir)) {
    const { floor, enemy } = JSON.parse(readFileSync(new URL(file, dir), "utf8"));
    const sum = layerCap(Object.fromEntries(enemy.map((r) => [r.unit, r.unit === "spiderling" ? 0 : r.sent])));
    assert.equal(sum, layerLimit(floor), `layer ${floor}`);
  }
});

test("a pasted layer whose counts miss the limit is reported", () => {
  const r = parseLayerText(page("layer-062-de.txt").replace("630", "640"));
  assert.equal(r.warnings.length, 1);
  assert.match(r.warnings[0], /640.*630/);
});

test("the layer cap equals the army strength of the enemy formation", () => {
  // Layer 62 shows "0 / 630"; layer 61's formation adds up to 620.
  assert.equal(layerCap(LAYER_62), 630);
  assert.equal(
    layerCap({ skeleton: 12, zombie: 25, cultist: 16, bonewing: 13, bloatedCorpse: 10, wraith: 10, revenant: 10, boneGiant: 7, broodmother: 1 }),
    620
  );
});

test("type triangle", () => {
  assert.equal(typeMultiplier("brute", "occult"), 1.5);
  assert.equal(typeMultiplier("occult", "monstrosity"), 1.5);
  assert.equal(typeMultiplier("monstrosity", "brute"), 1.5);
  assert.equal(typeMultiplier("occult", "brute"), 0.5);
  assert.equal(typeMultiplier("brute", "brute"), 1);
});

test("a defeat loses every unit sent", () => {
  const r = simulateBattle({ player: { t1: 5 }, enemy: LAYER_62 });
  assert.equal(r.result, "defeat");
  assert.deepEqual(r.losses, { t1: 5 });
  assert.equal(r.bloodLost, 50);
});

test("optimizer finds a winning army for layer 62 within the cap and stock", () => {
  const available = { t1: 387, t2: 108, t3: 353, t4: 6, t5: 26, t6: 1, t7: 0, t8: 0 };
  const r = optimize({ enemy: LAYER_62, cap: 630, available, objective: "blood", timeMs: 2500, seed: 3 });
  assert.ok(r.best.win, "wins");
  assert.ok(r.best.strength <= 630, "within the cap");
  for (const [id, n] of Object.entries(r.best.player)) assert.ok(n <= available[id], `${id} within stock`);
  // An exhaustive grid over the main tiers found 1325 as its best; the
  // search must do at least as well.
  assert.ok(r.best.bloodLost <= 1325, `blood lost ${r.best.bloodLost}`);
  const check = simulateBattle({ player: r.best.player, enemy: LAYER_62 });
  assert.equal(check.result, "victory");
  assert.equal(check.bloodLost, r.best.bloodLost);
});
