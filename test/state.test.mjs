// What the player entered must survive a page reload and a shared link.

import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultState, load, save, makeLink, readLink } from "../src/app/state.js";
import { PLAYER_IDS } from "../src/data/units.js";

const stored = new Map();
globalThis.localStorage = { getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, v) };
globalThis.location = { hash: "", origin: "https://example.org", pathname: "/" };

const reload = (state) => {
  save(state);
  return load().state;
};
const throughLink = (state) => readLink(new URL(makeLink(state)).hash);

for (const [way, pass] of [["a reload", reload], ["a shared link", throughLink]]) {
  test(`${way} keeps units ready for every tier: empty (any), 0 and a number`, () => {
    for (const id of PLAYER_IDS)
      for (const ready of [null, 0, 12]) {
        const state = defaultState();
        state.available[id] = ready;
        assert.equal(pass(state).available[id], ready, `${id} ready ${ready}`);
      }
  });

  test(`${way} keeps the Use tick of every tier`, () => {
    for (const id of PLAYER_IDS)
      for (const use of [true, false]) {
        const state = defaultState();
        state.enabled[id] = use;
        assert.equal(pass(state).enabled[id], use, `${id} use ${use}`);
      }
  });
}

test("first visit: no tier has a hidden 0, and Tier 7 and 8 are left out by their Use tick alone", () => {
  const s = (stored.clear(), load().state);
  for (const id of PLAYER_IDS) assert.equal(s.available[id], null, id);
  assert.deepEqual(PLAYER_IDS.filter((id) => !s.enabled[id]), ["t7", "t8"]);
});

test("a limit saved or linked by an older version is dropped", () => {
  stored.clear();
  save({ ...defaultState(), layer: 78, gameCap: 780 });
  assert.equal("gameCap" in load().state, false);
  assert.equal("gameCap" in readLink("#l=78&e=23.30.7.22.18.4.4.4.6.5&c=780"), false);
});

test("a link from before 1.6.3 has no Use ticks: a tier the army sends counts as used", () => {
  const s = readLink("#l=74&r=v&e=12.10.19.7.16.10.10.5.6.2&s=38.34.40.8.9.1.12.0&a=38.34.40.8.9.1.12.0&o=blood");
  assert.equal(s.enabled.t7, true);
  assert.equal(s.enabled.t8, false);
});
