// Ancestral Ruins battle engine.
//
// The rules below reproduce every action of the recorded battle reports in
// test/fixtures/reports exactly (attacker, target, damage, units, remaining
// HP). Each rule names the evidence it rests on.
//
// The battle is deterministic except for the Undead Cultist, whose buff goes
// to a random ally. Pass a seeded `random` to make that reproducible.

import { PLAYER_UNITS, ENEMY_UNITS, typeMultiplier } from "../data/units.js";

export const DEFAULT_OPTIONS = Object.freeze({
  /** Round limit. A battle still running after it counts as a defeat. */
  maxRounds: 50,
  /**
   * Order of Wraith and Bonewing when both are alive with equal Speed. "rank":
   * the general rule (Wraith, rank 6, first). "parity": the community rule that
   * Bonewing goes first when your Bat Swarm and Banshee are both gone and the
   * number of living groups (yours, the Cultist, the Bloated Corpse) is odd
   * and at least 3. No recorded report decides it; the optimizer checks both.
   */
  bonewingWraithOrder: "rank",
  /** Function returning [0, 1). Only the Cultist uses it. */
  random: Math.random,
  /**
   * Optional (n, units) => index in [0, n) for the Cultist's pick among the
   * living allied groups `units`; replaces `random`. The optimizer uses it to
   * play every possible pick, the report replays to follow the recorded one.
   */
  choose: null,
  /** Record a full action log. */
  log: false,
});

const PLAYER = 0;
const ENEMY = 1;

// Half-up rounding as the client does it (40.5 -> 41, 178.5 -> 179). The
// epsilon absorbs binary floating-point noise such as 65.45000000000002.
const roundHalfUp = (x) => Math.floor(x + 0.5 + 1e-9);

function makeGroup(def, unit, side, count, index) {
  return {
    unit,
    def,
    side,
    index,
    n0: count,
    unitHp: def.hp,
    pool: count * def.hp,
    speed: def.speed,
    acted: false,
    revived: false,
    wailRound: 0,
    hitsTaken: 0, // Bone Giant stacks
    damageBuff: 0, // Undead Cultist stacks, +0.10 each
    splashLabel: 0, // type bonus of a Lich splash that did not happen; listed only
    alive: count > 0,
  };
}

const unitsOf = (g) => (g.pool <= 0 ? 0 : Math.ceil(g.pool / g.unitHp));
const has = (g, ability) => g.def.abilities.includes(ability);
const ignoresTypes = (g) => has(g, "spectralWrath") || has(g, "swarm") || has(g, "overkill");

/**
 * Attack order, re-evaluated before every attack: Speed (high first),
 * rearguard before vanguard, your units before enemy units, higher rank,
 * bigger group, then input order. Every tie in the recorded reports resolves
 * this way (e.g. Banshee before Wraith before Bonewing before Vampire Thrall
 * before Revenant at Speed 4).
 */
function attacksBefore(a, b, ctx) {
  if (a.speed !== b.speed) return a.speed > b.speed;
  const ar = a.def.position === "rearguard";
  const br = b.def.position === "rearguard";
  if (ar !== br) return ar;
  if (a.side !== b.side) return a.side === PLAYER;
  if (ctx.parityRound && isWraithBonewing(a, b)) {
    ctx.orderAmbiguous = true;
    if (ctx.parityRule) return a.unit === "bonewing";
  }
  if (a.def.rank !== b.def.rank) return a.def.rank > b.def.rank;
  const au = unitsOf(a);
  const bu = unitsOf(b);
  if (au !== bu) return au > bu;
  return a.index < b.index;
}

const isWraithBonewing = (a, b) =>
  (a.unit === "wraith" && b.unit === "bonewing") || (a.unit === "bonewing" && b.unit === "wraith");

/**
 * Target choice: vanguard first (rearguard only once the vanguard is gone),
 * except for units that go for the rearguard. Within the row: lowest Speed,
 * then most units, then lowest rank. Confirmed e.g. by Bat Swarm choosing a
 * Bone Giant group of 8 over a Bloated Corpse group of 6 (both Speed 1) and
 * the Vampire Thrall choosing the Bloated Corpse at 4 vs 4 units.
 */
function chooseTarget(attacker, foes) {
  const living = foes.filter((g) => g.alive);
  if (!living.length) return null;
  const rear = living.filter((g) => g.def.position === "rearguard");
  const van = living.filter((g) => g.def.position !== "rearguard");
  const goesRear = has(attacker, "deadlyWail") || has(attacker, "diveAttack");
  const row = goesRear && rear.length ? rear : van.length ? van : rear;
  return row.reduce((best, g) => (targetOrder(g, best) < 0 ? g : best));
}

/** Sorts groups of one row by who is hit first: lowest Speed, most units, lowest rank. */
function targetOrder(a, b) {
  return a.speed - b.speed || unitsOf(b) - unitsOf(a) || a.def.rank - b.def.rank;
}

/** Target of the Lich's splash: the slowest rearguard group; ties go to the bigger group, then the lower rank. */
function splashTarget(foes) {
  const rear = foes.filter((g) => g.alive && g.def.position === "rearguard");
  if (!rear.length) return null;
  return rear.reduce((best, g) => (targetOrder(g, best) < 0 ? g : best));
}

/**
 * Simulates one battle.
 *
 * @param {{ player: Record<string, number>, enemy: Record<string, number>, options?: Partial<typeof DEFAULT_OPTIONS> }} input
 */
export function simulateBattle({ player, enemy, options = {} }) {
  const opt = { ...DEFAULT_OPTIONS, ...options };
  const sides = [[], []];
  let index = 0;
  for (const [unit, count] of Object.entries(player)) {
    const def = PLAYER_UNITS[unit];
    if (!def) throw new Error(`Unknown player unit: ${unit}`);
    if (count > 0) sides[PLAYER].push(makeGroup(def, unit, PLAYER, count, index++));
  }
  for (const [unit, count] of Object.entries(enemy)) {
    const def = ENEMY_UNITS[unit];
    if (!def) throw new Error(`Unknown enemy unit: ${unit}`);
    if (count > 0) sides[ENEMY].push(makeGroup(def, unit, ENEMY, count, index++));
  }

  const log = opt.log ? [] : null;
  const all = () => sides[PLAYER].concat(sides[ENEMY]);
  const sideAlive = (s) => sides[s].some((g) => g.alive);
  let cultistRolls = 0;
  const orderCtx = { parityRule: opt.bonewingWraithOrder === "parity", parityRound: false, orderAmbiguous: false };
  let lifeDrainOpen = false;
  let round = 0;
  let roundLog = null;
  let firstAttackOfRound = true;

  const enemyHpStart = sides[ENEMY].reduce((s, g) => s + g.pool, 0);

  /** Applies damage and handles death, revival and death triggers. */
  function applyDamage(target, amount, killer, mods) {
    target.pool -= amount;
    if (target.pool > 0) return false;
    const overkill = -target.pool;
    target.pool = 0;
    if (has(target, "cheatedDeath") && !target.revived) {
      // The client restores the original unit count at 1 HP each.
      target.revived = true;
      target.unitHp = 1;
      target.pool = target.n0;
      mods?.push({ id: "cheatedDeath", side: target.side, stat: "health", value: target.n0 });
      return false;
    }
    target.alive = false;
    if (killer && has(target, "putridDetonation")) {
      // 20% of the group's starting HP, as reported (15 corpses -> 30).
      const blast = Math.round(0.2 * target.n0 * target.def.hp);
      mods?.push({ id: "putridDetonation", side: killer.side, stat: "health", value: -blast });
      killer.pool = Math.max(0, killer.pool - blast);
      if (killer.pool === 0 && killer.alive) killer.alive = false;
    }
    return overkill;
  }

  function attack(attacker) {
    const foes = sides[1 - attacker.side];
    const target = chooseTarget(attacker, foes);
    if (!target) return;
    const mods = log ? [] : null;
    const count = unitsOf(attacker);

    if (has(attacker, "lifeDrain") && round % 2 === 0) {
      lifeDrain(attacker, foes, count);
      return;
    }

    let m;
    if (has(target, "undeadResilience")) {
      m = 0.5; // replaces the type multiplier, whatever the attacker
      mods?.push({ id: "typeWeakness", side: attacker.side, value: -0.5, shield: true });
    } else if (ignoresTypes(attacker) || has(target, "swarm")) {
      // Spiderlings are typeless in both directions: Spiderlings deal neutral
      // damage and Occult Thralls hit them for exactly units x attack
      // (layer 61, round 4).
      m = 1;
    } else {
      m = typeMultiplier(attacker.def.type, target.def.type);
      if (m !== 1) mods?.push({ id: "typeWeakness", side: attacker.side, value: m - 1 });
    }
    const mul = (id, f, side = attacker.side) => {
      m *= f;
      mods?.push({ id, side, value: +(f - 1).toFixed(4) });
    };

    if (has(attacker, "quickStrike") && round === 1) mul("quickStrike", 1.25);
    if (attacker.def.position === "rearguard") {
      const aura = foes.some((g) => g.alive && has(g, "dreadParalysis"));
      if (aura) mul("dreadParalysis", 0.85);
    }
    // Uses the target's base Speed: a Wraith slowed from 4 to 2 by a Gargoyle
    // took no Killer Instinct bonus (layer 61, round 3, action 5).
    if (has(attacker, "killerInstinct") && target.def.speed < 3) mul("killerInstinct", 1.33);
    if (attacker.wailRound === round) {
      mul("deadlyWail", 0.75, target.side);
      // Used up by this attack: Bonewings hit after their own attack no longer
      // list it (layer 78, round 3, actions 5 and 6).
      attacker.wailRound = 0;
    }
    // +10% per group alive on the whole battlefield, itself included, despite
    // the client text ("for every fallen group"): layer 64, round 1, action 9
    // shows +130% with 13 groups alive and 2 fallen.
    if (has(attacker, "soulHarvest")) mul("soulHarvest", 1 + 0.1 * all().filter((g) => g.alive).length);
    if (has(attacker, "diveAttack") && firstAttackOfRound) mul("diveAttack", 1.2);
    if (has(attacker, "spectralWrath")) {
      const k = Math.floor(unitsOf(target) / Math.max(1, count)) - 1;
      if (k >= 1) mul("spectralWrath", 1 + 0.5 * k);
    }
    if (has(attacker, "giantsWrath") && attacker.hitsTaken > 0) mul("giantsWrath", 1 + 0.05 * attacker.hitsTaken);
    if (attacker.damageBuff > 0) mul("cultRitual", 1 + attacker.damageBuff);
    // The client also lists the target's active effects on the action.
    if (mods && target.wailRound === round && !has(attacker, "deadlyWail"))
      mods.push({ id: "deadlyWail", side: target.side, value: -0.25, onTarget: true });
    if (mods && target.damageBuff > 0)
      mods.push({ id: "cultRitual", side: target.side, value: +target.damageBuff.toFixed(2), onTarget: true });
    if (mods && target.splashLabel)
      mods.push({ id: "typeWeakness", side: target.side, value: target.splashLabel, onTarget: true, listedOnly: true });

    const damage = roundHalfUp(count * attacker.def.atk * m);
    const before = unitsOf(target);
    firstAttackOfRound = false;
    if (has(attacker, "giantsWrath")) attacker.hitsTaken = 0;

    // Direct-attack reactions happen whether or not the target survives.
    if (has(target, "giantsWrath")) target.hitsTaken++;
    if (has(target, "auraOfDread")) {
      attacker.speed -= 2;
      mods?.push({ id: "auraOfDread", side: attacker.side, stat: "speed", value: -2 });
    }
    if (has(attacker, "deadlyWail")) {
      target.wailRound = round;
      // The client lists the debuff it applies on the Banshee's own action.
      mods?.push({ id: "deadlyWail", side: target.side, value: -0.25, applied: true });
    }

    const overkill = applyDamage(target, damage, attacker, mods);
    log && roundLog.push(entry(attacker, target, damage, before, mods));

    // The Cultist buffs a random ally (itself included) whenever it survives a
    // hit - not at the end of the round as the client text says. Layers 63
    // and 64: the buff appears right after the surviving hit, and no second
    // buff follows at the end of the round although the Cultist lives on.
    if (target.alive && has(target, "cultRitual")) cultistBuff(target);

    if (overkill !== false && overkill > 0 && has(attacker, "overkill") && attacker.alive) {
      const next = chooseTarget(attacker, foes);
      if (next) {
        const b2 = unitsOf(next);
        const m2 = log ? [] : null;
        if (has(next, "giantsWrath")) next.hitsTaken++;
        applyDamage(next, overkill, attacker, m2);
        log && roundLog.push(entry(attacker, next, overkill, b2, m2, "overkill"));
      }
    }

    if (has(attacker, "lichSplash") && target.def.position !== "rearguard") {
      const slowest = splashTarget(foes);
      attacker.splashLabel = 0;
      if (slowest && overkill === false) {
        // No kill, no splash. The client still lists the type bonus the splash
        // would have had whenever the Lich is hit afterwards; it changes no
        // damage (layer 72, round 2, actions 8 and 9: +50% from the Banshees).
        // That it is a leftover of the splash is inferred: on layer 71 the
        // splash happened and the next hit on the Lich lists nothing.
        attacker.splashLabel = typeMultiplier(attacker.def.type, slowest.def.type) - 1;
      } else if (slowest) {
        // The unit card: 50% of the damage dealt. That is the full hit, excess
        // included: on layer 71 (round 2, action 7) a hit of 20 destroyed the
        // last Ghoul (at most 5 HP left) and 10 hit the Banshees. No report
        // shows half of an odd number; rounding down is the player tools' rule.
        // The client lists the type modifier of the splash
        // target (+50%), but the damage does not include it.
        const splash = Math.floor(damage * 0.5);
        const type = typeMultiplier(attacker.def.type, slowest.def.type);
        const splashMods = type === 1 ? [] : [{ id: "typeWeakness", side: attacker.side, value: type - 1, listedOnly: true }];
        const b3 = unitsOf(slowest);
        applyDamage(slowest, splash, null, null);
        log && roundLog.push(entry(attacker, slowest, splash, b3, splashMods, "lichSplash"));
      }
    }
  }

  /**
   * The Blood Witch's turn in every second round (layer 74, round 2, action 7):
   * no normal attack; instead every enemy rearguard group takes 25% of units x
   * attack, with type advantage (Broodmother 63, the others 42 from 12
   * Witches). The groups are hit in the usual target order: Wraith and
   * Broodmother (Speed 2), Lich (3), Spiderlings and Bonewing (4).
   *
   * Three details are still open and set `lifeDrainOpen`: whether she attacks
   * normally when no enemy rearguard is left (here she does nothing), whether a
   * living Revenant weakens the damage (here it does, as with her normal
   * attack), and whether a Cultist that survives it hands out its buff (here
   * it does not).
   */
  function lifeDrain(attacker, foes, count) {
    firstAttackOfRound = false;
    const rear = foes.filter((g) => g.alive && g.def.position === "rearguard").sort(targetOrder);
    const aura = foes.some((g) => g.alive && has(g, "dreadParalysis"));
    if (!rear.length || aura) lifeDrainOpen = true;
    for (const g of rear) {
      const type = has(g, "swarm") ? 1 : typeMultiplier(attacker.def.type, g.def.type);
      const mods = log ? [] : null;
      if (mods) {
        if (type !== 1) mods.push({ id: "typeWeakness", side: attacker.side, value: type - 1 });
        mods.push({ id: "lifeDrain", side: attacker.side, value: -0.75 });
        if (aura) mods.push({ id: "dreadParalysis", side: attacker.side, value: -0.15 });
        if (g.wailRound === round) mods.push({ id: "deadlyWail", side: g.side, value: -0.25, onTarget: true });
        if (g.damageBuff > 0) mods.push({ id: "cultRitual", side: g.side, value: +g.damageBuff.toFixed(2), onTarget: true });
      }
      const damage = roundHalfUp(count * attacker.def.atk * 0.25 * type * (aura ? 0.85 : 1));
      const before = unitsOf(g);
      applyDamage(g, damage, null, null);
      if (g.alive && has(g, "cultRitual")) lifeDrainOpen = true;
      log && roundLog.push(entry(attacker, g, damage, before, mods, "lifeDrain"));
    }
  }

  function cultistBuff(cultist) {
    const allies = sides[cultist.side].filter((g) => g.alive);
    if (!allies.length) return;
    cultistRolls++;
    const index = opt.choose
      ? opt.choose(allies.length, allies.map((g) => g.unit))
      : Math.floor(opt.random() * allies.length);
    const pick = allies[Math.min(allies.length - 1, index)];
    pick.damageBuff += 0.1;
    log &&
      roundLog.push({
        type: "buff",
        side: cultist.side === PLAYER ? "player" : "enemy",
        source: cultist.unit,
        target: pick.unit,
        value: 0.1,
        total: +pick.damageBuff.toFixed(2),
      });
  }

  function entry(attacker, target, damage, before, mods, via) {
    return {
      type: "attack",
      via: via ?? null,
      attacker: { side: attacker.side === PLAYER ? "player" : "enemy", unit: attacker.unit },
      target: { side: target.side === PLAYER ? "player" : "enemy", unit: target.unit },
      damage,
      unitsBefore: before,
      unitsAfter: unitsOf(target),
      hpAfter: target.pool,
      killed: !target.alive,
      modifiers: mods ?? [],
    };
  }

  let result = "defeat";
  for (round = 1; round <= opt.maxRounds; round++) {
    roundLog = log ? [] : null;
    firstAttackOfRound = true;
    for (const g of all()) g.acted = false;
    {
      // Round-start condition of the community Wraith/Bonewing rule.
      const alive = (side, unit) => sides[side].some((g) => g.alive && g.unit === unit);
      const groups =
        sides[PLAYER].filter((g) => g.alive).length + (alive(ENEMY, "cultist") ? 1 : 0) + (alive(ENEMY, "bloatedCorpse") ? 1 : 0);
      orderCtx.parityRound = !alive(PLAYER, "t1") && !alive(PLAYER, "t4") && groups >= 3 && groups % 2 === 1;
    }

    for (;;) {
      if (!sideAlive(PLAYER) || !sideAlive(ENEMY)) break;
      let next = null;
      for (const g of all()) if (g.alive && !g.acted && (!next || attacksBefore(g, next, orderCtx))) next = g;
      if (!next) break;
      next.acted = true;
      attack(next);
    }

    if (sideAlive(PLAYER) && sideAlive(ENEMY)) {
      // End of round: Broodmother spawns.
      for (const side of [PLAYER, ENEMY]) {
        for (const g of sides[side].slice()) {
          if (!g.alive) continue;
          if (has(g, "broodSpawn")) spawnSpiderlings(side);
        }
      }
    }

    log && log.push({ round, actions: roundLog });
    if (!sideAlive(ENEMY) || !sideAlive(PLAYER)) {
      result = sideAlive(PLAYER) && !sideAlive(ENEMY) ? "victory" : "defeat";
      break;
    }
  }
  const rounds = Math.min(round, opt.maxRounds);

  function spawnSpiderlings(side) {
    const def = ENEMY_UNITS.spiderling;
    let brood = sides[side].find((g) => g.unit === "spiderling" && g.alive);
    if (!brood) {
      brood = makeGroup(def, "spiderling", side, 0, index++);
      brood.alive = true;
      sides[side].push(brood);
    }
    brood.n0 += 10;
    brood.pool += 10 * def.hp;
    log && roundLog.push({ type: "spawn", side: side === PLAYER ? "player" : "enemy", unit: "spiderling", count: 10 });
  }

  const losses = {};
  const survivors = {};
  for (const g of sides[PLAYER]) {
    const left = result === "victory" ? unitsOf(g) : 0;
    survivors[g.unit] = left;
    losses[g.unit] = g.n0 - left;
  }
  let bloodLost = 0;
  let unitsLost = 0;
  for (const [unit, n] of Object.entries(losses)) {
    bloodLost += n * PLAYER_UNITS[unit].blood;
    unitsLost += n;
  }
  // Remaining enemy HP, Spiderlings included, relative to the starting
  // formation. Used to rank defeats by how close they came.
  const enemyHpLeft = sides[ENEMY].reduce((s, g) => s + g.pool, 0);

  return {
    result,
    rounds,
    losses,
    survivors,
    bloodLost,
    unitsLost,
    cultistRolls,
    orderAmbiguous: orderCtx.orderAmbiguous,
    lifeDrainOpen,
    enemyHpFraction: enemyHpStart > 0 ? Math.min(1, enemyHpLeft / enemyHpStart) : 0,
    log,
  };
}

/** Deterministic PRNG (mulberry32) for reproducible Cultist rolls. */
export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
