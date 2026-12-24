// Reads text copied from the game (select all on the page, copy, paste) and
// extracts what the simulator needs. Works with German and English clients.
//
// Layer page: every enemy card reads "<name>, <attack>, <HP>, <count>" in
// that order; the army strength line reads "Army Strength: 0 / 630".
// Nourishing Pits page: every unit card reads "<name>, Rank <n>, <ready>,
// <resting>".

import { ENEMY_UNITS, ENEMY_IDS, RACES, PLAYER_IDS, layerCap, layerOfLimit } from "../data/units.js";

const normalize = (s) => s.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
const intOf = (s) => {
  const t = s.replace(/[.,\s](?=\d{3}\b)/g, "");
  return /^\d+$/.test(t) ? Number(t) : null;
};

function nameIndex(entries) {
  const map = new Map();
  for (const [id, names] of entries) for (const n of names) map.set(normalize(n), id);
  return map;
}

const ENEMY_NAMES = nameIndex(
  ENEMY_IDS.map((id) => [id, [ENEMY_UNITS[id].name, ENEMY_UNITS[id].de, ENEMY_UNITS[id].name + "s"]])
);

const PLAYER_NAMES = nameIndex(
  PLAYER_IDS.map((id) => [
    id,
    Object.values(RACES).flatMap((r) => [r.units[id].name, r.units[id].de, r.units[id].name + "s"]),
  ])
);

const lines = (text) =>
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

/**
 * @returns {{ enemy: Record<string, number>, cap: number|null, layer: number|null, warnings: string[] } | null}
 */
export function parseLayerText(text) {
  const ls = lines(text);
  const enemy = {};
  const warnings = [];
  // Only the enemy part: stop where the player's own unit list starts.
  const ownStart = ls.findIndex((l) => /^(eigene einheiten|your units|own units)$/i.test(l));
  const scope = ownStart > 0 ? ls.slice(0, ownStart) : ls;
  for (let i = 0; i < scope.length; i++) {
    const id = ENEMY_NAMES.get(normalize(scope[i]));
    if (!id) continue;
    const nums = [];
    for (let j = i + 1; j < scope.length && nums.length < 3; j++) {
      const n = intOf(scope[j]);
      if (n !== null) nums.push(n);
      else if (ENEMY_NAMES.has(normalize(scope[j]))) break;
    }
    if (nums.length < 3) continue;
    const [atk, hp, count] = nums;
    const def = ENEMY_UNITS[id];
    if (atk !== def.atk || hp !== def.hp) {
      warnings.push(`${def.name}: the page shows ${atk} attack / ${hp} HP, the simulator uses ${def.atk} / ${def.hp}.`);
    }
    enemy[id] = (enemy[id] ?? 0) + count;
  }
  const capMatch = /(?:truppenstärke|army strength)\s*:?\s*[\d.,]+\s*\/\s*([\d.,]+)/i.exec(text);
  const cap = capMatch ? intOf(capMatch[1]) : null;
  if (!Object.keys(enemy).length) return null;
  const sum = layerCap(enemy);
  if (cap !== null && cap !== sum) {
    warnings.push(`The page shows an army strength limit of ${cap}, but the enemies read from it add up to ${sum}. Check the counts.`);
  }
  // The layer page does not name its layer; the limit identifies it.
  const named = /(?:ebene|layer)\s*#?\s*(\d+)/i.exec(text);
  const layer = (cap !== null ? layerOfLimit(cap) : null) ?? (named ? Number(named[1]) : layerOfLimit(sum));
  return { enemy, cap, layer, warnings };
}

/**
 * @returns {{ available: Record<string, number>, resting: Record<string, number> } | null}
 */
export function parsePitsText(text) {
  const ls = lines(text);
  const available = {};
  const resting = {};
  for (let i = 0; i < ls.length; i++) {
    const id = PLAYER_NAMES.get(normalize(ls[i]));
    if (!id || id in available) continue;
    const nums = [];
    for (let j = i + 1; j < Math.min(ls.length, i + 6) && nums.length < 2; j++) {
      if (/^(rang|rank)\s+[ivx]+$/i.test(ls[j])) continue;
      const n = intOf(ls[j]);
      if (n !== null) nums.push(n);
      else break;
    }
    if (nums.length) {
      available[id] = nums[0];
      if (nums.length > 1) resting[id] = nums[1];
    }
  }
  return Object.keys(available).length ? { available, resting } : null;
}

/** Tries both formats; returns which one matched. */
export function parseGameText(text) {
  const layer = parseLayerText(text);
  if (layer) return { kind: "layer", ...layer };
  const pits = parsePitsText(text);
  if (pits) return { kind: "pits", ...pits };
  return null;
}
