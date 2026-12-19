// Stress test over random battles of every size and unit mix, including the
// units the reports cover little or not at all (Tier 7, Tier 8, Lich). It cannot prove the
// game's numbers; it proves the engine stays consistent on any layer.

import { test } from "node:test";
import assert from "node:assert/strict";
import { simulateBattle, seededRandom } from "../src/engine/battle.js";
import { PLAYER_IDS, ENEMY_IDS, PLAYER_UNITS, layerCap } from "../src/data/units.js";

const BATTLES = 3000;

function randomBattle(rand) {
  const pick = (max) => Math.floor(rand() * (max + 1));
  const enemy = {};
  for (const id of ENEMY_IDS) if (rand() < 0.7) enemy[id] = 1 + pick(40);
  if (!Object.keys(enemy).length) enemy.skeleton = 1 + pick(30);
  const cap = layerCap(enemy);
  const player = {};
  let used = 0;
  for (const id of PLAYER_IDS) {
    if (rand() < 0.35) continue;
    const n = pick(Math.floor((cap - used) / PLAYER_UNITS[id].strength));
    if (n > 0) {
      player[id] = n;
      used += n * PLAYER_UNITS[id].strength;
    }
  }
  if (!Object.keys(player).length) player.t1 = 1;
  return { player, enemy };
}

test(`${BATTLES} random battles keep every invariant`, () => {
  const rand = seededRandom(20261217);
  let victories = 0;
  for (let i = 0; i < BATTLES; i++) {
    const { player, enemy } = randomBattle(rand);
    const seed = 1 + i;
    const a = simulateBattle({ player, enemy, options: { log: true, random: seededRandom(seed) } });
    const where = `battle ${i}: ${JSON.stringify({ player, enemy })}`;

    assert.ok(a.result === "victory" || a.result === "defeat", where);
    assert.ok(a.rounds >= 1 && a.rounds <= 50, where);
    let blood = 0;
    for (const [id, sent] of Object.entries(player)) {
      const lost = a.losses[id];
      assert.ok(Number.isInteger(lost) && lost >= 0 && lost <= sent, `${where}: losses of ${id}`);
      if (a.result === "defeat") assert.equal(lost, sent, `${where}: a defeat loses everything`);
      assert.equal(lost + a.survivors[id], sent, `${where}: survivors + losses`);
      blood += lost * PLAYER_UNITS[id].blood;
    }
    assert.equal(a.bloodLost, blood, where);
    if (a.result === "victory") victories++;

    for (const r of a.log)
      for (const x of r.actions) {
        if (x.type !== "attack") continue;
        assert.ok(Number.isInteger(x.damage) && x.damage >= 0, `${where}: damage`);
        assert.ok(x.hpAfter >= 0, `${where}: HP`);
        const revived = x.modifiers.some((m) => m.id === "cheatedDeath");
        assert.ok(revived || x.unitsAfter <= x.unitsBefore, `${where}: units can only fall, except a revival`);
      }

    // Same input, same seed: same battle.
    const b = simulateBattle({ player, enemy, options: { random: seededRandom(seed) } });
    assert.deepEqual([b.result, b.rounds, b.bloodLost], [a.result, a.rounds, a.bloodLost], `${where}: deterministic`);
  }
  // A sanity check that the generator produces both outcomes.
  assert.ok(victories > BATTLES * 0.05 && victories < BATTLES * 0.95, `victories ${victories}`);
});
