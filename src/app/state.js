// Application state: defaults, local persistence and shareable links.

import { PLAYER_IDS, ENEMY_IDS, UNLOCK_LAYER } from "../data/units.js";

const STORAGE_KEY = "ancestral-ruins-simulator/v1";

export const EXAMPLE_LAYER = {
  layer: 62,
  enemy: { skeleton: 12, zombie: 4, cultist: 14, bonewing: 16, bloatedCorpse: 13, wraith: 10, revenant: 10, boneGiant: 7, broodmother: 2, lich: 0 },
};

export const DEPTHS = {
  quick: { label: "Quick", ms: 2500 },
  normal: { label: "Normal", ms: 7000 },
  thorough: { label: "Thorough", ms: 20000 },
};

export function defaultState() {
  return {
    race: "vampire",
    layer: 1,
    enemy: Object.fromEntries(ENEMY_IDS.map((id) => [id, 0])),
    gameCap: null, // cap as shown in the game, if entered or imported
    // Units ready to send. null = not entered, treated as unlimited.
    available: Object.fromEntries(PLAYER_IDS.map((id) => [id, null])),
    // Tiers that unlock later stay out of the search until ticked.
    enabled: Object.fromEntries(PLAYER_IDS.map((id) => [id, !UNLOCK_LAYER[id]])),
    send: Object.fromEntries(PLAYER_IDS.map((id) => [id, 0])),
    objective: "blood",
    depth: "normal",
  };
}

const int = (v, min = 0, max = 1e6) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
};

/** Accepts anything and returns a valid state. */
export function sanitize(raw) {
  const d = defaultState();
  if (!raw || typeof raw !== "object") return d;
  const s = { ...d };
  s.race = raw.race === "werewolf" ? "werewolf" : "vampire";
  s.layer = int(raw.layer ?? d.layer, 1, 999);
  for (const id of ENEMY_IDS) s.enemy[id] = int(raw.enemy?.[id] ?? 0, 0, 9999);
  s.gameCap = raw.gameCap == null || raw.gameCap === "" ? null : int(raw.gameCap, 0, 1e6);
  for (const id of PLAYER_IDS) {
    const a = raw.available?.[id];
    s.available[id] = a == null || a === "" ? null : int(a, 0, 1e6);
    s.enabled[id] = typeof raw.enabled?.[id] === "boolean" ? raw.enabled[id] : d.enabled[id];
    s.send[id] = int(raw.send?.[id] ?? 0, 0, 1e6);
  }
  s.objective = raw.objective === "units" ? "units" : "blood";
  s.depth = raw.depth in DEPTHS ? raw.depth : "normal";
  return s;
}

export function load() {
  const fromLink = readLink(location.hash);
  if (fromLink) return { state: fromLink, fromLink: true };
  try {
    return { state: sanitize(JSON.parse(localStorage.getItem(STORAGE_KEY))), fromLink: false };
  } catch {
    return { state: defaultState(), fromLink: false };
  }
}

export function save(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage may be unavailable (private mode, file:// in some browsers).
  }
}

// Link format: #l=62&r=v&e=12.4.14...&s=41.37.14...&a=387.108...&u=1.1.0...&o=blood
export function makeLink(state) {
  const p = new URLSearchParams();
  p.set("l", state.layer);
  p.set("r", state.race === "werewolf" ? "w" : "v");
  p.set("e", ENEMY_IDS.map((id) => state.enemy[id] || 0).join("."));
  p.set("s", PLAYER_IDS.map((id) => state.send[id] || 0).join("."));
  p.set("a", PLAYER_IDS.map((id) => (state.available[id] == null ? "" : state.available[id])).join("."));
  p.set("u", PLAYER_IDS.map((id) => (state.enabled[id] ? 1 : 0)).join("."));
  if (state.gameCap != null) p.set("c", state.gameCap);
  p.set("o", state.objective);
  return `${location.origin}${location.pathname}#${p.toString()}`;
}

export function readLink(hash) {
  if (!hash || hash.length < 3) return null;
  const p = new URLSearchParams(hash.slice(1));
  if (!p.has("e")) return null;
  const list = (k) => (p.get(k) ?? "").split(".");
  const e = list("e");
  const s = list("s");
  const a = list("a");
  // Links made before 1.6.3 lack the Use ticks: the tiers the army sends are used.
  const u = p.has("u") ? list("u") : null;
  const d = defaultState();
  return sanitize({
    layer: p.get("l"),
    race: p.get("r") === "w" ? "werewolf" : "vampire",
    enemy: Object.fromEntries(ENEMY_IDS.map((id, i) => [id, e[i]])),
    send: Object.fromEntries(PLAYER_IDS.map((id, i) => [id, s[i]])),
    available: Object.fromEntries(PLAYER_IDS.map((id, i) => [id, a[i]])),
    enabled: Object.fromEntries(PLAYER_IDS.map((id, i) => [id, u ? u[i] === "1" : d.enabled[id] || Number(s[i]) > 0])),
    gameCap: p.get("c"),
    objective: p.get("o"),
  });
}
