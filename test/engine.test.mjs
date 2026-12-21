// Behaviour of rules that the recorded reports do not cover, and of the
// community models, checked on small constructed battles.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { simulateBattle } from "../src/engine/battle.js";
import { createEvaluator } from "../src/engine/optimizer.js";

const attacks = (sim, round) => sim.log.find((r) => r.round === round).actions.filter((a) => a.type === "attack");

test("layer 61 report: a Spiderling acts before a Bonewing even when they are the last two enemy groups", () => {
  // A community tool assumes the opposite. The report decides it.
  const report = JSON.parse(readFileSync(new URL("./fixtures/reports/floor-061.json", import.meta.url), "utf8"));
  const r4 = report.rounds.find((r) => r.no === 4).actions.map((a) => a.attacker.unit);
  assert.ok(r4.indexOf("spiderling") < r4.indexOf("bonewing"));
});

test("Blood Witch: no direct attack on even rounds, typed splash on every enemy rearguard group", () => {
  const sim = simulateBattle({ player: { t7: 100 }, enemy: { boneGiant: 100, broodmother: 1 }, options: { log: true } });
  const witch = attacks(sim, 2).filter((a) => a.attacker.unit === "t7");
  assert.ok(witch.length >= 2);
  assert.ok(witch.every((a) => a.via === "lifeDrain" && a.target.side === "enemy"), "only splash in round 2");
  const brood = witch.find((a) => a.target.unit === "broodmother").damage;
  const spider = witch.find((a) => a.target.unit === "spiderling").damage;
  // Occult vs Monstrosity x1.5 on the Broodmother; Spiderlings are typeless.
  assert.ok(Math.abs(brood - spider * 1.5) <= 1, `${brood} vs ${spider}`);
  const r1 = attacks(sim, 1).filter((a) => a.attacker.unit === "t7");
  assert.equal(r1[0].via, null, "normal attack in round 1");
  assert.equal(r1[0].target.unit, "boneGiant");
});

test("Blood Witch: a battle that needs an open detail of Life Drain is flagged, the layer 74 battle is not", () => {
  const flagged = (player, enemy) => simulateBattle({ player, enemy, options: { random: () => 0 } }).lifeDrainOpen;
  const army = { t2: 200, t7: 20 }; // the Ghouls keep the Witches alive into round 2
  assert.equal(flagged(army, { zombie: 500, revenant: 1, bonewing: 1 }), true, "Revenant alive");
  assert.equal(flagged(army, { zombie: 500 }), true, "no enemy rearguard");
  assert.equal(flagged(army, { zombie: 500, cultist: 100 }), true, "the Cultist survives it");
  const report = JSON.parse(readFileSync(new URL("./fixtures/reports/floor-074.json", import.meta.url), "utf8"));
  const count = (rows) => Object.fromEntries(rows.filter((r) => r.unit !== "spiderling").map((r) => [r.unit, r.sent]));
  assert.equal(flagged(count(report.player), count(report.enemy)), false, "layer 74");
});

test("Lich: destroying a vanguard group splashes half the damage onto the slowest rearguard group", () => {
  const sim = simulateBattle({ player: { t2: 1, t1: 5, t5: 5 }, enemy: { lich: 10 }, options: { log: true } });
  const r1 = attacks(sim, 1);
  const hit = r1.find((a) => a.attacker.unit === "lich" && a.target.unit === "t2");
  assert.ok(hit.killed);
  const splash = r1.find((a) => a.via === "lichSplash");
  assert.equal(splash.target.unit, "t5", "Necromancer, Speed 2, is the slowest rearguard group");
  assert.equal(splash.damage, Math.floor(hit.damage * 0.5));
});

test("Lich: the splash is half the damage dealt, not a share of its attack", () => {
  // The same Liches hit Ghouls at x0.5 and Vampire Thralls at x1; the splash
  // follows the damage.
  const hits = ["t2", "t3"].map((van) => {
    const sim = simulateBattle({ player: { [van]: 1, t5: 5 }, enemy: { lich: 2 }, options: { log: true } });
    const all = sim.log.flatMap((r) => r.actions.filter((a) => a.type === "attack"));
    const i = all.findIndex((a) => a.attacker.unit === "lich" && a.target.unit === van && a.killed);
    assert.ok(i >= 0, `the Lich destroys ${van}`);
    assert.equal(all[i + 1].via, "lichSplash");
    assert.equal(all[i + 1].damage, all[i].damage / 2);
    return all[i].damage;
  });
  assert.notEqual(hits[0], hits[1], "the two hits differ, so a fixed share of the attack would fail");
});

test("Lich: no splash without a kill, and none when it destroys a rearguard group", () => {
  const lichActions = (player) =>
    attacks(simulateBattle({ player, enemy: { lich: 1 }, options: { log: true } }), 1)
      .filter((a) => a.attacker.unit === "lich")
      .map((a) => [a.target.unit, a.killed, a.via]);
  assert.deepEqual(lichActions({ t2: 10, t5: 1 }), [["t2", false, null]], "the Ghouls survive");
  assert.deepEqual(lichActions({ t4: 1, t5: 1 }), [["t5", true, null]], "no vanguard");
});

test("Wraith/Bonewing order: the general rule and the community parity rule differ, and the engine says so", () => {
  const enemy = { wraith: 5, bonewing: 5, cultist: 1, bloatedCorpse: 1 };
  const player = { t3: 30 };
  const first = (order) => {
    const sim = simulateBattle({ player, enemy, options: { log: true, bonewingWraithOrder: order } });
    return { unit: attacks(sim, 1).find((a) => a.attacker.side === "enemy").attacker.unit, flagged: sim.orderAmbiguous };
  };
  assert.deepEqual(first("rank"), { unit: "wraith", flagged: true });
  assert.deepEqual(first("parity"), { unit: "bonewing", flagged: true });
  // With Bats alive the rule does not apply.
  const sim = simulateBattle({ player: { ...player, t1: 1 }, enemy, options: {} });
  assert.equal(sim.orderAmbiguous, false);
});

test("the optimizer scores an ambiguous order with the worse of both outcomes", () => {
  const enemy = { wraith: 5, bonewing: 5, cultist: 1, bloatedCorpse: 1 };
  const e = createEvaluator(enemy)({ t3: 30 });
  assert.equal(e.orderAmbiguous, true);
  const both = ["rank", "parity"].map((o) => simulateBattle({ player: { t3: 30 }, enemy, options: { bonewingWraithOrder: o } }).bloodLost);
  assert.ok(e.bloodLost >= Math.max(...both));
});

test("layer 2, Italian client (forum post #375, 2 Sep 2026): every action visible in the screenshot matches", () => {
  // Mister Y posted part of a real battle report as a screenshot; the army
  // and enemies are given in the post. Visible: round 1 actions 4-5 and
  // round 2 actions 1-3 (damage, units before -> after, HP left).
  // https://forum.bitefight.gameforge.com/forum/thread/12810-ancestral-ruins-combo-making/?pageNo=19
  const sim = simulateBattle({
    player: { t1: 4, t4: 1, t6: 1 },
    enemy: { skeleton: 3, zombie: 9, cultist: 3 },
    options: { log: true },
  });
  const row = (round, i) => {
    const a = attacks(sim, round)[i - 1];
    return [`${a.attacker.unit}>${a.target.unit}`, a.damage, `${a.unitsBefore}->${a.unitsAfter}`, a.hpAfter];
  };
  assert.deepEqual(row(1, 4), ["skeleton>t6", 5, "1->1", 7]);
  assert.deepEqual(row(1, 5), ["zombie>t6", 1, "1->1", 6]);
  assert.deepEqual(row(2, 1), ["t1>zombie", 32, "1->9", 9]); // revival: 9 zombies at 1 HP
  assert.deepEqual(row(2, 2), ["t4>zombie", 11, "9->0", 0]);
  assert.deepEqual(row(2, 3), ["t6>skeleton", 18, "3->0", 0]);
});
