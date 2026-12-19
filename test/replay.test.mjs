// Replays every recorded in-game battle report through the engine and
// requires an exact match for each action: attacker, target, damage, unit
// counts before and after, remaining HP, plus the final survivors.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { simulateBattle } from "../src/engine/battle.js";
import { VALIDATION } from "../src/data/validation.js";

const dir = new URL("./fixtures/reports/", import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();

test("the published validation numbers match the report fixtures", () => {
  const reports = files.map((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")));
  const layers = reports.map((r) => r.floor);
  assert.deepEqual(VALIDATION, {
    reports: reports.length,
    actions: reports.reduce((s, r) => s + r.rounds.reduce((t, x) => t + x.actions.filter((a) => !a.event).length, 0), 0),
    firstLayer: Math.min(...layers),
    lastLayer: Math.max(...layers),
  });
});

for (const file of files) {
  const report = JSON.parse(readFileSync(new URL(file, dir), "utf8"));
  test(`layer ${report.floor}: every action matches the battle report`, () => {
    const player = Object.fromEntries(report.player.map((r) => [r.unit, r.sent]));
    const enemy = Object.fromEntries(report.enemy.filter((r) => r.unit !== "spiderling").map((r) => [r.unit, r.sent]));
    // The Cultist's pick is random; follow the one the report shows: each
    // time a unit's Cultist bonus grows, that unit was picked.
    const picks = [];
    const seen = {};
    for (const round of report.rounds)
      for (const a of round.actions)
        for (const m of a.modifiers.filter((x) => x.id === "cultRitual")) {
          const unit = m.side === a.attacker.side ? a.attacker.unit : a.target.unit;
          const v = parseFloat(m.value);
          if (v > (seen[unit] ?? 0)) {
            for (let k = seen[unit] ?? 0; k < v; k += 10) picks.push(unit);
            seen[unit] = v;
          }
        }
    let next = 0;
    const choose = (n, units) => {
      const i = units.indexOf(picks[next++]);
      assert.ok(i >= 0, `the Cultist's recorded pick ${picks[next - 1]} is not alive`);
      return i;
    };
    const sim = simulateBattle({ player, enemy, options: { log: true, choose } });
    assert.equal(next, picks.length, "every recorded Cultist pick happened");

    const simRounds = sim.log.map((r) => r.actions.filter((a) => a.type === "attack"));
    assert.equal(simRounds.length, report.rounds.length, "number of rounds");
    report.rounds.forEach((round, ri) => {
      const got = simRounds[ri];
      assert.equal(got.length, round.actions.length, `round ${round.no}: number of actions`);
      round.actions.forEach((want, ai) => {
        const a = got[ai];
        const where = `round ${round.no}, action ${want.no}`;
        assert.deepEqual(
          {
            attacker: `${a.attacker.side}:${a.attacker.unit}`,
            target: `${a.target.side}:${a.target.unit}`,
            damage: a.damage,
            units: `${a.unitsBefore}->${a.unitsAfter}`,
            hp: a.hpAfter,
          },
          {
            attacker: `${want.attacker.side}:${want.attacker.unit}`,
            target: `${want.target.side}:${want.target.unit}`,
            damage: want.damage,
            units: `${want.unitsBefore}->${want.unitsAfter}`,
            hp: want.hpAfter,
          },
          where
        );
        // The damage modifiers the client lists on the action (attack icon).
        const attackMods = (list) =>
          list
            .filter((m) => (m.stat ?? "attack") === "attack")
            .map((m) => `${m.id}:${Math.round(parseFloat(m.value) * (typeof m.value === "string" ? 1 : 100))}`)
            .sort();
        assert.deepEqual(attackMods(a.modifiers), attackMods(want.modifiers), `${where}: damage modifiers`);
      });
    });

    assert.equal(sim.result, report.result, "result");
    for (const row of report.player) {
      assert.equal(sim.survivors[row.unit], row.remaining, `survivors of ${row.unit}`);
      assert.equal(sim.losses[row.unit] * 1, row.lost, `losses of ${row.unit}`);
    }
    const blood = report.player.reduce((s, r) => s + r.bloodLost, 0);
    assert.equal(sim.bloodLost, blood, "blood essence lost");
  });
}
