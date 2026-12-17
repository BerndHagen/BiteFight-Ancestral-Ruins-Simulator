// Formation optimizer.
//
// Every candidate army is played out with the exact battle engine. If an
// Undead Cultist gets to hand out a buff, the candidate is replayed with many
// seeded rolls under both timing theories (end of round, when hit); it only
// counts as a win if it wins every one of them, and its losses are the worst
// case. If the Cultist never acts, one battle per timing is exact.
//
// Search: broad randomized sampling of armies that use the layer's army
// strength, then local search (add, remove, trade between tiers) from the
// best winners. The result is the best army found within the time budget. An
// army with zero losses is optimal by definition; otherwise a better one may
// exist, which is why the search runs on several workers with different seeds.

import { simulateBattle, seededRandom } from "./battle.js";
import { PLAYER_UNITS, PLAYER_IDS } from "../data/units.js";

export const OBJECTIVES = {
  blood: "Least Blood Essence lost",
  units: "Fewest units lost",
};

const CULTIST_SEEDS = 16;
const TIMINGS = ["endOfRound", "whenHit"];

const keyOf = (player) => PLAYER_IDS.map((id) => player[id] || 0).join(",");

export function createEvaluator(enemy, engineOptions = {}) {
  const cache = new Map();
  let battles = 0;

  const run = (player, timing, order, seed) => {
    battles++;
    return simulateBattle({
      player,
      enemy,
      options: { ...engineOptions, cultistTiming: timing, bonewingWraithOrder: order, random: seededRandom(seed) },
    });
  };

  /** @param {Record<string, number>} player */
  function evaluate(player) {
    const key = keyOf(player);
    const hit = cache.get(key);
    if (hit) return hit;

    // Rules no report has decided yet are played both ways; an army only
    // counts as a win if it wins every way, and its cost is the worst case.
    const outcomes = [];
    let rolled = false;
    let ambiguous = false;
    const play = (timing, order, seed) => {
      const r = run(player, timing, order, seed);
      outcomes.push(r);
      if (r.cultistRolls > 0) rolled = true;
      if (r.orderAmbiguous) ambiguous = true;
      return r.result === "victory";
    };
    let ok = true;
    for (const timing of TIMINGS) if (ok) ok = play(timing, "rank", 1);
    if (ok && ambiguous) for (const timing of TIMINGS) if (ok) ok = play(timing, "parity", 1);
    if (ok && rolled) {
      const orders = ambiguous ? ["rank", "parity"] : ["rank"];
      outer: for (const order of orders) {
        for (const timing of TIMINGS) {
          for (let i = 1; i < CULTIST_SEEDS; i++) {
            if (!play(timing, order, 7919 * (i + 1))) break outer;
          }
        }
      }
    }

    const win = outcomes.every((r) => r.result === "victory");
    const worst = outcomes.reduce((w, r) => (worse(r, w) ? r : w));
    const best = outcomes.reduce((b, r) => (worse(b, r) ? r : b));
    const value = {
      key,
      player: { ...player },
      win,
      worst,
      bloodLost: worst.bloodLost,
      unitsLost: worst.unitsLost,
      bloodLostBest: best.bloodLost,
      unitsLostBest: best.unitsLost,
      cultistActs: rolled,
      orderAmbiguous: ambiguous,
      battles: outcomes.length,
      committed: PLAYER_IDS.reduce((s, id) => s + (player[id] || 0) * PLAYER_UNITS[id].blood, 0),
      strength: PLAYER_IDS.reduce((s, id) => s + (player[id] || 0) * PLAYER_UNITS[id].strength, 0),
    };
    cache.set(key, value);
    return value;
  }
  evaluate.battles = () => battles;
  evaluate.armies = () => cache.size;
  return evaluate;
}

function worse(a, b) {
  if (a.result !== b.result) return a.result !== "victory";
  if (a.result !== "victory") return a.enemyHpFraction > b.enemyHpFraction;
  if (a.bloodLost !== b.bloodLost) return a.bloodLost > b.bloodLost;
  return a.unitsLost > b.unitsLost;
}

/**
 * Lower is better. Every win beats every defeat. Wins: primary objective,
 * then the other loss measure, then fewer units committed (committed units
 * rest after the battle). Defeats: less enemy HP left, then a stronger army.
 */
export function scoreOf(e, objective) {
  if (!e.win) return 1e12 + 1e10 * e.worst.enemyHpFraction - e.strength;
  const primary = objective === "units" ? e.unitsLost : e.bloodLost;
  const secondary = objective === "units" ? e.bloodLost : e.unitsLost;
  return primary * 1e7 + secondary * 1e3 + e.committed * 1e-3;
}

/**
 * @param {object} input
 * @param {Record<string, number>} input.enemy
 * @param {number} input.cap
 * @param {Record<string, number|null>} [input.available] units you can send per tier (null/undefined = unlimited)
 * @param {Record<string, boolean>} [input.enabled] tiers the optimizer may use
 * @param {"blood"|"units"} [input.objective]
 * @param {number} [input.timeMs]
 * @param {number} [input.seed]
 * @param {Record<string, number>} [input.start] an army to start from
 * @param {object} [input.engineOptions]
 * @param {(p: object) => void} [onProgress]
 */
export function optimize(input, onProgress = () => {}) {
  const { enemy, cap, objective = "blood", timeMs = 4000, seed = 1 } = input;
  const limit = {};
  for (const id of PLAYER_IDS) {
    const avail = input.available?.[id];
    const byCap = Math.floor(cap / PLAYER_UNITS[id].strength);
    const allowed = input.enabled?.[id] !== false;
    limit[id] = allowed ? Math.max(0, Math.min(byCap, avail == null ? Infinity : Math.floor(avail))) : 0;
  }
  const ids = PLAYER_IDS.filter((id) => limit[id] > 0);
  const evaluate = createEvaluator(enemy, input.engineOptions);
  const rand = seededRandom(seed);
  const ri = (n) => Math.floor(rand() * n);
  const st = (id) => PLAYER_UNITS[id].strength;
  const strengthOf = (x) => ids.reduce((s, id) => s + x[id] * st(id), 0);
  const empty = () => Object.fromEntries(ids.map((id) => [id, 0]));
  const score = (e) => scoreOf(e, objective);

  const started = Date.now();
  const deadline = started + timeMs;
  const elite = new Map(); // best distinct armies, wins and near-wins
  let best = null;
  let lastReport = 0;

  const consider = (x) => {
    const e = evaluate(x);
    if (!best || score(e) < score(best)) best = e;
    if (e.win || elite.size < 6) {
      elite.set(e.key, e);
      if (elite.size > 60) {
        const keep = [...elite.values()].sort((a, b) => score(a) - score(b)).slice(0, 30);
        elite.clear();
        for (const v of keep) elite.set(v.key, v);
      }
    }
    const now = Date.now();
    if (now - lastReport > 120) {
      lastReport = now;
      onProgress({
        fraction: Math.min(1, (now - started) / timeMs),
        armies: evaluate.armies(),
        battles: evaluate.battles(),
        best: summary(best),
      });
    }
    return e;
  };

  if (!ids.length) return finish();

  /** Adds units in the given order until no more fit. */
  function fill(x, order) {
    let room = cap - strengthOf(x);
    for (const id of order) {
      const add = Math.min(limit[id] - x[id], Math.floor(room / st(id)));
      if (add > 0) {
        x[id] += add;
        room -= add * st(id);
      }
    }
    return x;
  }

  function shuffled(list) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = ri(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /** A random army: random strength shares per tier, small "bait" groups, filled up. */
  function sample() {
    const x = empty();
    const share = ids.map(() => (rand() < 0.25 ? 0 : -Math.log(1 - rand())));
    const total = share.reduce((a, b) => a + b, 0) || 1;
    const budget = cap * (rand() < 0.75 ? 1 : 0.5 + rand() * 0.5);
    ids.forEach((id, i) => {
      x[id] = Math.min(limit[id], Math.floor((budget * share[i]) / total / st(id)));
    });
    for (const id of ids) if (rand() < 0.15) x[id] = Math.min(limit[id], 1 + ri(2));
    while (strengthOf(x) > cap) {
      const id = ids[ri(ids.length)];
      if (x[id] > 0) x[id]--;
    }
    return budget >= cap ? fill(x, shuffled(ids)) : x;
  }

  /** A nearby army: change one tier, trade between two, or zero/one a tier. */
  function neighbour(x) {
    const y = { ...x };
    const a = ids[ri(ids.length)];
    const b = ids[ri(ids.length)];
    const size = (n) => (rand() < 0.4 ? 1 + ri(3) : Math.max(1, Math.round(Math.max(n, 4) * rand() * 0.3)));
    const mv = rand();
    if (mv < 0.2) y[a] = Math.max(0, y[a] - size(y[a]));
    else if (mv < 0.35) y[a] = Math.min(limit[a], y[a] + size(y[a]));
    else if (mv < 0.85) {
      if (a === b || y[a] === 0) return null;
      const d = Math.min(y[a], size(y[a]));
      y[a] -= d;
      const room = cap - strengthOf(y);
      y[b] = Math.min(limit[b], y[b] + Math.floor(room / st(b)));
    } else if (mv < 0.93) y[a] = rand() < 0.5 ? 0 : Math.min(1, limit[a]);
    else fill(y, shuffled(ids));
    while (strengthOf(y) > cap) {
      const c = ids[ri(ids.length)];
      if (y[c] > 0) y[c]--;
    }
    return y;
  }

  // 1. Start points: the player's own army and structured fills.
  if (input.start) {
    const x = empty();
    for (const id of ids) x[id] = Math.min(limit[id], Math.max(0, Math.floor(input.start[id] || 0)));
    if (strengthOf(x) <= cap) consider(x);
  }
  consider(fill(empty(), [...ids].reverse()));
  consider(fill(empty(), ids));

  // 2. Broad sampling: a quarter of the budget, or until enough winners.
  const sampleUntil = started + timeMs * 0.25;
  while (Date.now() < sampleUntil) {
    consider(sample());
    if ([...elite.values()].filter((e) => e.win).length >= 30 && Date.now() > started + timeMs * 0.1) break;
  }

  // 3. Local search from elite armies; accept equal or better (plateau moves).
  while (Date.now() < deadline) {
    const pool = [...elite.values()].sort((p, q) => score(p) - score(q));
    const from = pool.length ? pool[Math.min(pool.length - 1, Math.floor(rand() ** 3 * pool.length))] : evaluate(sample());
    let x = from.player;
    let e = from;
    for (let stale = 0; stale < 150 && Date.now() < deadline; ) {
      const y = neighbour({ ...empty(), ...x });
      if (!y) continue;
      const f = consider(y);
      if (score(f) <= score(e)) {
        if (score(f) < score(e)) stale = 0;
        else stale++;
        x = y;
        e = f;
      } else stale++;
    }
    if (rand() < 0.1) consider(sample());
  }

  return finish();

  function finish() {
    const ranked = [...elite.values()].sort((p, q) => score(p) - score(q));
    return {
      best: summary(best),
      alternatives: ranked.filter((e) => e.win).slice(0, 8).map(summary),
      armies: evaluate.armies(),
      battles: evaluate.battles(),
      elapsedMs: Date.now() - started,
      limit,
    };
  }
}

function summary(e) {
  if (!e) return null;
  return {
    player: Object.fromEntries(Object.entries(e.player).filter(([, n]) => n > 0)),
    win: e.win,
    bloodLost: e.bloodLost,
    unitsLost: e.unitsLost,
    bloodLostBest: e.bloodLostBest,
    unitsLostBest: e.unitsLostBest,
    cultistActs: e.cultistActs,
    orderAmbiguous: e.orderAmbiguous,
    battles: e.battles,
    committed: e.committed,
    strength: e.strength,
    rounds: e.worst.rounds,
    losses: e.worst.losses,
    enemyHpFraction: e.worst.enemyHpFraction,
  };
}

/** Merges results from parallel searches into one ranking. */
export function mergeResults(results, objective = "blood") {
  const seen = new Map();
  let armies = 0;
  let battles = 0;
  for (const r of results) {
    armies += r.armies;
    battles += r.battles;
    for (const s of [r.best, ...r.alternatives]) if (s) seen.set(keyOf(s.player), s);
  }
  const sc = (s) => scoreOf({ ...s, worst: { enemyHpFraction: s.enemyHpFraction } }, objective);
  const ranked = [...seen.values()].sort((a, b) => sc(a) - sc(b));
  return { best: ranked[0] ?? null, alternatives: ranked.filter((s) => s.win).slice(0, 8), armies, battles };
}
