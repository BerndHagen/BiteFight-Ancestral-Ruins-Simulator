// Ancestral Ruins Simulator - user interface.

import {
  PLAYER_UNITS, ENEMY_UNITS, PLAYER_IDS, ENEMY_IDS, RACES, ABILITIES, TYPE_LABELS, POSITION_LABELS,
  UNLOCK_LAYER, layerCap, isUnverified,
} from "../data/units.js";
import { VALIDATION } from "../data/validation.js";
import { simulateBattle, seededRandom } from "../engine/battle.js";
import { createEvaluator, mergeResults } from "../engine/optimizer.js";
import { parseGameText } from "./import.js";
import { load, save, makeLink, EXAMPLE_LAYER, DEPTHS, defaultState } from "./state.js";
import { startAmbience } from "./ambience.js";

// ---------------------------------------------------------------- helpers

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const fmt = new Intl.NumberFormat("en-US");
const n = (v) => fmt.format(Math.round(v));
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** Resolves an asset path; the single-file build maps paths to data URIs. */
const asset = (path) => globalThis.__ASSETS__?.[path] ?? path;
// Spiderlings use the Broodmother's portrait, as in the game.
const ENEMY_PORTRAIT = { spiderling: "broodmother" };

let state = defaultState();

const unitDef = (id) => PLAYER_UNITS[id] ?? ENEMY_UNITS[id];
const nameOf = (id, side) => (side === "player" ? RACES[state.race].units[id].name : ENEMY_UNITS[id].name);

function portrait(id, side, size = "") {
  const cls = `portrait ${side} ${size}`;
  if (side === "player") {
    return `<img class="${cls}" src="${asset(`assets/units/${state.race}/${id}.jpg`)}" alt="" loading="lazy">`;
  }
  return `<img class="${cls}" src="${asset(`assets/enemies/${ENEMY_PORTRAIT[id] ?? id}.jpg`)}" alt="" loading="lazy">`;
}

const typeIcon = (type) =>
  `<img class="icon" src="${asset(`assets/icons/type-${type}.png`)}" alt="${TYPE_LABELS[type]}" data-tip="${TYPE_LABELS[type]}">`;

const rowBadge = (pos) =>
  pos === "vanguard"
    ? `<span class="row-badge van" data-tip="Vanguard: is attacked first and shields the rearguard.">Van</span>`
    : `<span class="row-badge rear" data-tip="Rearguard: can only be attacked once no vanguard is left, except by units that go for the rearguard. Acts before the vanguard on equal Speed.">Rear</span>`;

function abilityTip(def) {
  return def.abilities
    .map((a) => {
      const ab = ABILITIES[a];
      const note = ab.source === "community" ? " (how it plays out is not yet confirmed in the game)" : "";
      return `<b>${esc(ab.name)}</b>: ${esc(ab.text)}${note}`;
    })
    .join("<br>");
}

const communityBadge = (text) => `<span class="badge community" data-tip="${esc(text)}">unverified</span>`;

const stepButtons = (label) =>
  [-10, -1, 1, 10].map((n) => {
    const cls = `${n < 0 ? "minus" : "plus"}${Math.abs(n)}`;
    const text = `${n > 0 ? "+" : ""}${n}`;
    return `<button type="button" class="step-btn ${cls}" data-qty="${n}" tabindex="-1" title="${text}" aria-label="${esc(label)} ${text}"></button>`;
  });

/** A count field between the game's -10 / -1 and +1 / +10 buttons. */
function qtyField(input, label) {
  const [m10, m1, p1, p10] = stepButtons(label);
  return `<span class="qty">${m10}${m1}${input}${p1}${p10}</span>`;
}

// ---------------------------------------------------------------- tables

function buildEnemyRows() {
  $("#enemy-rows").innerHTML = ENEMY_IDS.map((id) => {
    const d = ENEMY_UNITS[id];
    const ab = d.abilities.length ? esc(ABILITIES[d.abilities[0]].name) : "No ability";
    const badge = d.source === "community" ? communityBadge("Only the army strength is unconfirmed; it comes from player tools. Everything else is confirmed by the unit card and the battle reports.") : "";
    return `<div class="gt-row" role="row" data-enemy="${id}">
      <span role="cell" class="unit-cell">${portrait(id, "enemy")}
        <span class="unit-text"><span class="unit-name">${esc(d.name)}</span>
        <span class="ability-line"><span class="ability" tabindex="0" data-tip="${esc(abilityTip(d) || "No passive ability.")}">${ab}</span>${badge}</span></span></span>
      <span role="cell" class="c">${typeIcon(d.type)}</span>
      <span role="cell">${rowBadge(d.position)}</span>
      <span role="cell" class="r num">${d.atk}</span>
      <span role="cell" class="r num">${d.hp}</span>
      <span role="cell" class="r num">${d.speed}</span>
      <span role="cell" class="r num">${d.strength}</span>
      <span role="cell" class="r">${qtyField(`<input type="number" min="0" max="9999" inputmode="numeric" class="count" data-enemy-count="${id}" data-stepper="game" aria-label="${esc(d.name)} count">`, d.name)}</span>
    </div>`;
  }).join("");
}

const UNVERIFIED_UNIT = {
  t7: "All stats are confirmed in the game. How Life Drain plays out on every second round is not: no battle report shows it yet.",
  t8: "Only the army strength is confirmed in the game. Attack, HP, Speed, Blood Essence cost and the ability come from player tools.",
};

function buildArmyRows() {
  $("#army-rows").innerHTML = PLAYER_IDS.map((id) => {
    const d = PLAYER_UNITS[id];
    const name = RACES[state.race].units[id].name;
    const unlock = UNLOCK_LAYER[id] ? `<span class="unlock">Unlocks after layer ${UNLOCK_LAYER[id]}</span>` : "";
    const badge = isUnverified(d) ? communityBadge(UNVERIFIED_UNIT[id]) : "";
    return `<div class="gt-row" role="row" data-unit="${id}">
      <span role="cell" class="unit-cell">${portrait(id, "player")}
        <span class="unit-text"><span class="unit-name">${esc(name)} <span class="tier">T${d.rank}</span></span>
        <span class="ability-line"><span class="ability" tabindex="0" data-tip="${esc(abilityTip(d))}">${esc(ABILITIES[d.abilities[0]].name)}</span>${badge}</span>${unlock}</span></span>
      <span role="cell" class="c">${typeIcon(d.type)}</span>
      <span role="cell">${rowBadge(d.position)}</span>
      <span role="cell" class="r num">${d.atk}</span>
      <span role="cell" class="r num">${d.hp}</span>
      <span role="cell" class="r num">${d.speed}</span>
      <span role="cell" class="r num">${d.strength}</span>
      <span role="cell" class="r num">${d.blood}</span>
      <span role="cell" class="r"><input type="number" min="0" inputmode="numeric" class="count ready" data-ready="${id}" placeholder="any" aria-label="${esc(name)} units ready"></span>
      <span role="cell" class="c"><input type="checkbox" data-use="${id}" aria-label="Optimizer may use ${esc(name)}"></span>
      <span role="cell" class="r">${qtyField(`<input type="number" min="0" inputmode="numeric" class="count send" data-send="${id}" data-stepper="game" aria-label="${esc(name)} units to send">`, name)}</span>
    </div>`;
  }).join("");
}

/** Writes state into the inputs without disturbing the one being edited. */
function syncInputs() {
  const set = (el, v) => {
    if (document.activeElement !== el) el.value = v;
  };
  for (const id of ENEMY_IDS) {
    set($(`[data-enemy-count="${id}"]`), state.enemy[id] ?? 0);
    $(`[data-enemy="${id}"]`).classList.toggle("dim", !state.enemy[id]);
  }
  for (const id of PLAYER_IDS) {
    set($(`[data-ready="${id}"]`), state.available[id] ?? "");
    $(`[data-use="${id}"]`).checked = state.enabled[id];
    set($(`[data-send="${id}"]`), state.send[id] ?? 0);
    $(`[data-unit="${id}"]`).classList.toggle("dim", !state.send[id] && !state.enabled[id]);
  }
  set($("#layer"), state.layer);
  set($("#game-cap"), state.gameCap ?? "");
  $("#objective").value = state.objective;
  $("#depth").value = state.depth;
  for (const b of $$("[data-race]")) b.setAttribute("aria-checked", String(b.dataset.race === state.race));
}

// ---------------------------------------------------------------- derived values

const enemyEntries = () => Object.fromEntries(ENEMY_IDS.filter((id) => state.enemy[id] > 0).map((id) => [id, state.enemy[id]]));
const sendEntries = () => Object.fromEntries(PLAYER_IDS.filter((id) => state.send[id] > 0).map((id) => [id, state.send[id]]));
const capOf = () => layerCap(state.enemy);
const strengthOf = (army) => Object.entries(army).reduce((s, [id, c]) => s + c * PLAYER_UNITS[id].strength, 0);
const bloodOf = (army) => Object.entries(army).reduce((s, [id, c]) => s + c * PLAYER_UNITS[id].blood, 0);

function updateTotals() {
  const cap = capOf();
  $("#cap-value").textContent = n(cap);
  const warn = $("#cap-warning");
  if (state.gameCap != null && cap > 0 && state.gameCap !== cap) {
    warn.hidden = false;
    warn.textContent = `The game shows ${n(state.gameCap)}, but the enemy counts add up to ${n(cap)}. Check the counts; the simulator uses ${n(Math.min(cap, state.gameCap))}.`;
  } else warn.hidden = true;

  const army = sendEntries();
  const used = strengthOf(army);
  const limit = effectiveCap();
  const meter = $("#strength-meter");
  meter.setAttribute("aria-valuemax", String(limit));
  meter.setAttribute("aria-valuenow", String(used));
  meter.classList.toggle("over", limit > 0 && used > limit);
  $("i", meter).style.width = `${limit ? Math.min(100, (used / limit) * 100) : 0}%`;
  $("#strength-used").textContent = `${n(used)} / ${n(limit)}`;
  $("#committed").textContent = n(bloodOf(army));
}

const effectiveCap = () => (state.gameCap != null && state.gameCap > 0 ? Math.min(capOf(), state.gameCap) || state.gameCap : capOf());

// ---------------------------------------------------------------- results

let current = null; // { player, eval, battle }
let recommended = null; // { player, e, battle }
// The last optimizer run: its merged result and the inputs it searched with.
// The result is always shown against those inputs, never against inputs
// edited later, and is marked outdated once the inputs differ.
let lastSearch = null; // { merged, snapshot, key }
let logView = "current";

/** Exact evaluation of one army, Cultist outcomes included. */
function evaluateArmy(player, enemy = enemyEntries()) {
  const e = createEvaluator(enemy)(player);
  const battle = simulateBattle({ player, enemy, options: { log: true, random: seededRandom(1) } });
  return { e, battle };
}

function refreshCurrent() {
  const army = sendEntries();
  const enemy = enemyEntries();
  if (!Object.keys(enemy).length || !Object.keys(army).length) {
    current = null;
    $("#current").innerHTML = `<div class="result-empty"><h3>Your army</h3><p>${
      !Object.keys(enemy).length ? "Enter the enemy formation first." : "Enter units under <b>Send</b> to see how your own army does. The prediction updates as you type."
    }</p></div>`;
  } else {
    const { e, battle } = evaluateArmy(army);
    current = { player: army, e, battle };
    $("#current").innerHTML = resultCard("Your army", e);
  }
  if (logView === "current") renderLog();
}

function resultCard(title, e, { actions = "", cap = effectiveCap(), enemy = state.enemy } = {}) {
  const over = e.strength > cap;
  const win = e.win;
  const range = (best, worst, unit = "") =>
    e.cultistActs && best !== worst ? `${n(best)}–${n(worst)}${unit}` : `${n(worst)}${unit}`;
  const rows = PLAYER_IDS.filter((id) => e.player[id] > 0)
    .map((id) => {
      const sent = e.player[id];
      const lost = e.worst.losses[id] ?? sent;
      return `<tr><td class="unit-cell">${portrait(id, "player", "xs")}<span>${esc(nameOf(id, "player"))}</span></td>
        <td class="r num">${n(sent)}</td><td class="r num ${lost ? "loss" : ""}">${n(lost)}</td><td class="r num">${n(sent - lost)}</td>
        <td class="r num">${n(lost * PLAYER_UNITS[id].blood)}</td></tr>`;
    })
    .join("");
  const notes = [];
  if (over) notes.push(`<p class="warning">This army needs ${n(e.strength)} army strength; the layer allows ${n(cap)}. The game will not let you send it.</p>`);
  if (e.cultistActs && e.win)
    notes.push(`<p class="note">The Undead Cultist gets to act, and its buff goes to a random enemy. This army wins ${e.allPicksChecked ? "with every possible pick" : `in all ${n(e.battles)} outcomes checked`}; the worst case is shown${
      e.bloodLostBest !== e.bloodLost ? `, the best case loses ${n(e.bloodLostBest)} Blood Essence` : ""
    }. Kill it in round 1 (Banshees go for it first) for an exact result.</p>`);
  else if (e.cultistActs)
    notes.push(`<p class="note">The Undead Cultist gets to act, and its buff goes to a random enemy. This army loses in at least one possible outcome. Kill the Cultist in round 1 (Banshees go for it first) for an exact result.</p>`);
  if (e.orderAmbiguous)
    notes.push(`<p class="note">Wraith and Bonewing meet at equal Speed in a situation no recorded report covers. Both possible attack orders were checked; the worse one is shown.</p>`);
  const community = PLAYER_IDS.filter((id) => e.player[id] > 0 && isUnverified(PLAYER_UNITS[id]));
  if ((enemy.lich ?? 0) > 0 && state.gameCap !== layerCap(enemy))
    notes.push(`<p class="note">The Lich's army strength (${ENEMY_UNITS.lich.strength}) comes from player tools, so the limit of ${n(cap)} may be off. Enter the limit the game shows under <b>In-game cap</b> to check it. The battle itself is not affected.</p>`);
  if (community.length)
    notes.push(`<p class="note">Includes ${community.map((id) => nameOf(id, "player")).join(", ")}, whose stats or abilities are not yet fully confirmed in the game. Treat the result as an estimate.</p>`);

  return `<div class="result-head">
      <h3>${esc(title)}</h3>
      <span class="verdict ${win ? "win" : "loss"}">${win ? `Victory in ${e.worst.rounds} round${e.worst.rounds === 1 ? "" : "s"}` : "Defeat"}</span>
    </div>
    <div class="tiles">
      <div class="tile"><span class="tile-label"><img src="${asset("assets/icons/blood-essence.png")}" alt="">Blood lost</span><strong class="${e.bloodLost ? "loss" : "win"}">${range(e.bloodLostBest, e.bloodLost)}</strong></div>
      <div class="tile"><span class="tile-label">Units lost</span><strong>${range(e.unitsLostBest, e.unitsLost)}</strong></div>
      <div class="tile"><span class="tile-label"><img src="${asset("assets/icons/army-strength.png")}" alt="">Strength</span><strong class="${over ? "loss" : ""}">${n(e.strength)} <small>/ ${n(cap)}</small></strong></div>
      <div class="tile"><span class="tile-label" data-tip="Blood Essence value of all units sent. Survivors return, but rest before the next battle.">Blood sent</span><strong>${n(e.committed)}</strong></div>
    </div>
    <table class="mini-table"><thead><tr><th>Unit</th><th class="r">Send</th><th class="r">Lost</th><th class="r">Return</th><th class="r">Blood lost</th></tr></thead><tbody>${rows}</tbody></table>
    ${notes.join("")}
    ${actions ? `<div class="card-actions">${actions}</div>` : ""}`;
}

function renderRecommended({ merged, snapshot }) {
  const { cap, enemy } = snapshot;
  const box = $("#recommended");
  box.hidden = false;
  box.classList.remove("stale");
  const best = merged.best;
  $('[data-log="recommended"]').disabled = !best;
  if (!best) {
    box.innerHTML = `<div class="result-empty"><h3>Recommended army</h3><p>No units available to search with.</p></div>`;
    return;
  }
  const { e, battle } = evaluateArmy(best.player, enemy);
  recommended = { player: best.player, e, battle };
  const notFound = !e.win
    ? `<p class="warning">No winning army was found with the units you have ready and an army strength of ${n(cap)}. Shown is the strongest attempt. Recruit more units, allow more tiers, or try a longer search.</p>`
    : "";
  const optimal = e.win && e.bloodLost === 0 && e.unitsLost === 0 ? `<p class="note ok">Nothing is lost, so no army can do better.</p>` : "";
  const alts = merged.alternatives.filter((a) => a.win);
  const ladder = distinctLadder(alts).filter((a) => keyOf(a.player) !== keyOf(best.player)).slice(0, 5);
  const altHtml = ladder.length
    ? `<details class="alternatives"><summary>Other winning armies (${ladder.length})</summary>
        <table class="mini-table alt-table"><thead><tr><th>Army</th><th class="r">Blood lost</th><th class="r">Units lost</th><th class="r">Strength</th><th></th></tr></thead><tbody>
        ${ladder
          .map(
            (a, i) => `<tr><td class="army-chips">${armyChips(a.player)}</td><td class="r num">${n(a.bloodLost)}</td><td class="r num">${n(a.unitsLost)}</td><td class="r num">${n(a.strength)}</td>
              <td class="r"><button type="button" class="btn small" data-alt="${i}">Send</button></td></tr>`
          )
          .join("")}</tbody></table></details>`
    : "";
  box.innerHTML =
    resultCard("Recommended army", e, {
      cap,
      enemy,
      actions: `<button type="button" class="btn primary small" id="apply-best">Send this army</button><button type="button" class="btn small" data-show-log="recommended">Show battle</button>`,
    }) + notFound + optimal + altHtml;
  box.querySelector("#apply-best").addEventListener("click", () => applyArmy(best.player));
  box.querySelector("[data-show-log]").addEventListener("click", () => setLogView("recommended", true));
  $$("[data-alt]", box).forEach((b) => b.addEventListener("click", () => applyArmy(ladder[+b.dataset.alt].player)));
  setLogView("recommended");
}

const keyOf = (p) => PLAYER_IDS.map((id) => p[id] || 0).join(",");

/** One army per distinct loss level, the cheapest of each. */
function distinctLadder(list) {
  const seen = new Map();
  for (const a of list) {
    const k = `${a.bloodLost}|${a.unitsLost}`;
    if (!seen.has(k) || seen.get(k).committed > a.committed) seen.set(k, a);
  }
  return [...seen.values()].sort((a, b) => a.bloodLost - b.bloodLost || a.unitsLost - b.unitsLost);
}

const armyChips = (player) =>
  PLAYER_IDS.filter((id) => player[id] > 0)
    .map((id) => `<span class="chip" data-tip="${esc(nameOf(id, "player"))}">${portrait(id, "player", "xxs")}${n(player[id])}</span>`)
    .join("");

function applyArmy(player) {
  for (const id of PLAYER_IDS) state.send[id] = player[id] || 0;
  persist();
  syncInputs();
  updateTotals();
  refreshCurrent();
  setLogView("current");
  status(`Army set: ${PLAYER_IDS.filter((id) => player[id] > 0).map((id) => `${player[id]} ${nameOf(id, "player")}`).join(", ")}.`);
}

// ---------------------------------------------------------------- battle log

const MOD_LABELS = {
  quickStrike: "Quick Strike",
  dreadParalysis: "Dread Paralysis",
  killerInstinct: "Killer Instinct",
  soulHarvest: "Soul Harvest",
  diveAttack: "Dive Attack",
  spectralWrath: "Spectral Wrath",
  giantsWrath: "Giant's Wrath",
  cultRitual: "Plague Empowerment",
};

function modChip(m) {
  const pct = (v) => `${v > 0 ? "+" : "−"}${Math.round(Math.abs(v) * 100)}%`;
  let text;
  let tone = m.value > 0 ? "up" : "down";
  switch (m.id) {
    case "typeWeakness":
      if (m.listedOnly) {
        text = `${m.onTarget ? "Lich's splash type" : "Type"} ${pct(m.value)} listed by the game, not applied`;
        tone = "info";
        break;
      }
      text = m.shield ? `Undead Resilience ${pct(m.value)}` : m.value > 0 ? `Type advantage ${pct(m.value)}` : `Type disadvantage ${pct(m.value)}`;
      break;
    case "deadlyWail":
      text = m.applied ? "Deadly Wail: target −25% this round" : "Weakened by Deadly Wail −25%";
      tone = "down";
      break;
    case "auraOfDread":
      text = "Aura of Dread: attacker Speed −2";
      tone = "down";
      break;
    case "cheatedDeath":
      text = `Cheated Death: ${m.value} revived at 1 HP`;
      tone = "info";
      break;
    case "putridDetonation":
      text = `Putrid Detonation ${m.value} HP to attacker`;
      tone = "down";
      break;
    default:
      text = `${MOD_LABELS[m.id] ?? m.id} ${pct(m.value)}`;
  }
  return `<span class="mod ${tone}">${esc(text)}</span>`;
}

function renderLog() {
  const box = $("#battle-log");
  const src = logView === "recommended" ? recommended : current;
  if (!src) {
    box.innerHTML = `<p class="muted empty-log">${
      logView === "recommended" ? "Run <b>Find best army</b> to see the recommended battle." : "The battle of your army appears here round by round."
    }</p>`;
    return;
  }
  const b = src.battle;
  const unit = (side, id) =>
    `<span class="who ${side}">${portrait(id, side, "xs")}<span>${esc(nameOf(id, side))}</span></span>`;
  const rounds = b.log
    .map((r) => {
      let no = 0;
      const rows = r.actions
        .map((a) => {
          if (a.type === "spawn")
            return `<li class="event"><span class="act-no"></span><span class="event-text">End of round: the Broodmother spawns ${a.count} Spiderlings.</span></li>`;
          if (a.type === "buff")
            return `<li class="event"><span class="act-no"></span><span class="event-text">Plague Empowerment: the Cultist survived the hit, so ${esc(nameOf(a.target, a.side))} (random pick) now deals +${Math.round(a.total * 100)}% damage.</span></li>`;
          // As in the game, the Lich's splash belongs to the action before it.
          const sameAction = a.via === "lichSplash";
          if (!sameAction) no++;
          const via = a.via ? `<span class="via">${esc({ lifeDrain: "splash", overkill: "overkill", lichSplash: "splash" }[a.via] ?? a.via)}</span>` : "";
          return `<li class="action ${a.attacker.side}">
            <span class="act-no">${sameAction ? "" : no}</span>
            ${unit(a.attacker.side, a.attacker.unit)}<span class="arrow" aria-label="attacks">→</span>${unit(a.target.side, a.target.unit)}
            <span class="dmg num" data-tip="Damage">${n(a.damage)}${via}</span>
            <span class="units num" data-tip="Units before → after">${n(a.unitsBefore)} → ${n(a.unitsAfter)}${a.killed ? ' <span class="kill" aria-label="destroyed">☠</span>' : ""}</span>
            <span class="hp num" data-tip="HP left in the group">${n(a.hpAfter)} HP</span>
            <span class="mods">${a.modifiers.map(modChip).join("")}</span>
          </li>`;
        })
        .join("");
      return `<section class="round"><h3>Round ${r.round}</h3><ol>${rows}</ol></section>`;
    })
    .join("");
  const end = b.result === "victory"
    ? `<p class="log-end win">Victory after ${b.rounds} round${b.rounds === 1 ? "" : "s"}.</p>`
    : `<p class="log-end loss">Defeat${b.rounds >= 50 ? " (round limit reached)" : ""}. Every unit sent is lost.</p>`;
  const cultist = src.e.cultistActs ? `<p class="note">One possible outcome: the Undead Cultist's buff targets are random.</p>` : "";
  box.innerHTML = cultist + rounds + end;
}

function setLogView(view, scroll = false) {
  logView = view === "recommended" && recommended ? "recommended" : "current";
  for (const b of $$("[data-log]")) b.setAttribute("aria-checked", String(b.dataset.log === logView));
  renderLog();
  if (scroll) $(".log-panel").scrollIntoView({ behavior: "smooth", block: "start" });
}

// ---------------------------------------------------------------- optimizer

let workers = [];
let searchStarted = 0;

function workerFactory() {
  const inline = document.getElementById("worker-source");
  if (inline) {
    const url = URL.createObjectURL(new Blob([inline.textContent], { type: "text/javascript" }));
    return () => new Worker(url);
  }
  return () => new Worker("src/app/worker.js", { type: "module" });
}
const newWorker = workerFactory();

function runOptimizer() {
  if (workers.length) return;
  const enemy = enemyEntries();
  if (!Object.keys(enemy).length) return status("Enter the enemy formation first.", "warn");
  const snapshot = searchSnapshot();
  const key = searchKey();
  const count = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
  const timeMs = DEPTHS[state.depth].ms;
  const input = { ...snapshot, timeMs, start: sendEntries() };
  const progress = new Array(count).fill(null);
  const results = [];
  searchStarted = performance.now();
  $("#optimize").disabled = true;
  $("#cancel").hidden = false;
  $("#progress").hidden = false;
  status("");
  const finishOne = () => {
    if (results.length < count) return;
    stopWorkers();
    const merged = mergeResults(results, snapshot.objective);
    const secs = ((performance.now() - searchStarted) / 1000).toFixed(1);
    lastSearch = { merged, snapshot, key };
    renderRecommended(lastSearch);
    markStale();
    status(`Searched ${n(merged.armies)} armies (${n(merged.battles)} battles) on ${count} thread${count > 1 ? "s" : ""} in ${secs} s.`);
  };
  for (let i = 0; i < count; i++) {
    const w = newWorker();
    workers.push(w);
    w.onmessage = (ev) => {
      const m = ev.data;
      if (m.type === "progress") {
        progress[i] = m.progress;
        showProgress(progress);
      } else if (m.type === "done") {
        results.push(m.result);
        finishOne();
      } else if (m.type === "error") {
        stopWorkers();
        status(`The search failed: ${m.message}`, "warn");
      }
    };
    w.onerror = (err) => {
      stopWorkers();
      status(`The search could not start: ${err.message || "worker error"}.`, "warn");
    };
    w.postMessage({ type: "optimize", input: { ...input, seed: 1000 + i * 7919 } });
  }
}

function showProgress(list) {
  const done = list.filter(Boolean);
  if (!done.length) return;
  const frac = done.reduce((s, p) => s + p.fraction, 0) / list.length;
  const armies = done.reduce((s, p) => s + p.armies, 0);
  const bests = done.map((p) => p.best).filter(Boolean);
  const wins = bests.filter((b) => b.win);
  const key = state.objective === "units" ? "unitsLost" : "bloodLost";
  const best = wins.sort((a, b) => a[key] - b[key])[0];
  $("#progress i").style.width = `${Math.min(100, frac * 100)}%`;
  $("#progress-text").textContent = `${n(armies)} armies tested · ${
    best ? `best so far wins with ${n(best.bloodLost)} Blood Essence lost (${n(best.unitsLost)} units)` : "no winning army yet"
  }`;
}

function stopWorkers() {
  for (const w of workers) w.terminate();
  workers = [];
  $("#optimize").disabled = false;
  $("#cancel").hidden = true;
  $("#progress").hidden = true;
}

function status(text, tone = "") {
  const el = $("#status");
  el.textContent = text;
  el.className = `status ${tone}`;
}

// ---------------------------------------------------------------- import

const IMPORT_HELP = {
  layer:
    "In the game, open the layer in the Ancestral Ruins so you see the enemy formation. Press Ctrl+A, then Ctrl+C, and paste here. German and English clients work.",
  pits:
    "In the game, open the Nourishing Pits. Press Ctrl+A, then Ctrl+C, and paste here. The units ready per tier are filled in.",
};

function openImport(kind) {
  const dlg = $("#import-dialog");
  $("#import-title").textContent = kind === "pits" ? "Paste units ready" : "Paste enemy formation";
  $("#import-help").textContent = IMPORT_HELP[kind];
  $("#import-text").value = "";
  $("#import-result").textContent = "";
  dlg.showModal();
  $("#import-text").focus();
}

function applyImport() {
  const text = $("#import-text").value;
  const r = parseGameText(text);
  const out = $("#import-result");
  if (!r) {
    out.className = "status warn";
    out.textContent = "Nothing recognised. Copy the whole page (Ctrl+A, Ctrl+C) and paste it again.";
    return;
  }
  if (r.kind === "layer") {
    for (const id of ENEMY_IDS) state.enemy[id] = r.enemy[id] ?? 0;
    if (r.cap != null) state.gameCap = r.cap;
    const layer = /(?:ebene|layer)\s*#?\s*(\d+)/i.exec(text);
    if (layer) state.layer = +layer[1];
    out.className = "status ok";
    out.textContent = `Imported ${Object.keys(r.enemy).length} enemy groups${r.cap != null ? `, army strength cap ${n(r.cap)}` : ""}.${r.warnings.length ? " " + r.warnings.join(" ") : ""}`;
  } else {
    for (const id of PLAYER_IDS) if (id in r.available) state.available[id] = r.available[id];
    out.className = "status ok";
    out.textContent = `Imported units ready for ${Object.keys(r.available).length} tiers.`;
  }
  changed();
  setTimeout(() => $("#import-dialog").close(), r.warnings?.length ? 2500 : 700);
}

// ---------------------------------------------------------------- number fields

/** Wraps number inputs with up/down buttons (the native ones cannot be placed). */
function enhanceNumberInputs(root = document) {
  for (const input of root.querySelectorAll('input[type="number"]:not([data-stepper])')) {
    input.dataset.stepper = "1";
    const wrap = document.createElement("span");
    wrap.className = "num-field";
    input.replaceWith(wrap);
    wrap.append(input);
    wrap.insertAdjacentHTML(
      "beforeend",
      `<span class="num-step" aria-hidden="true"><button type="button" tabindex="-1" data-step="1"></button><button type="button" tabindex="-1" data-step="-1"></button></span>`
    );
  }
}

/** The game's -10/-1/+1/+10 buttons; Page Up / Page Down do ±10 from the keyboard. */
function setupQtyButtons() {
  const change = (input, n) => {
    const max = input.max === "" ? Infinity : Number(input.max);
    input.value = String(Math.min(max, Math.max(0, (Number(input.value) || 0) + n)));
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  document.addEventListener("mousedown", (e) => {
    if (e.target.closest?.(".step-btn")) e.preventDefault(); // keep the focus where it is
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.(".step-btn");
    if (b) change(b.parentElement.querySelector("input"), Number(b.dataset.qty));
  });
  document.addEventListener("keydown", (e) => {
    if (!e.target.closest?.(".qty") || (e.key !== "PageUp" && e.key !== "PageDown")) return;
    e.preventDefault();
    change(e.target, e.key === "PageUp" ? 10 : -10);
  });
}

function setupSteppers() {
  let timer = 0;
  const stop = () => {
    clearTimeout(timer);
    timer = 0;
  };
  const step = (input, dir) => {
    if (dir > 0) input.stepUp();
    else input.stepDown();
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  document.addEventListener("pointerdown", (e) => {
    const button = e.target.closest?.(".num-step button");
    if (!button || e.button !== 0) return;
    e.preventDefault(); // keep the focus where it is
    stop();
    const input = button.closest(".num-field").querySelector("input");
    const dir = Number(button.dataset.step);
    step(input, dir);
    // Hold to repeat, like the native spin buttons.
    const repeat = (delay) => {
      timer = setTimeout(() => {
        step(input, dir);
        repeat(60);
      }, delay);
    };
    repeat(400);
  });
  for (const type of ["pointerup", "pointercancel", "blur"]) window.addEventListener(type, stop, true);
  document.addEventListener("pointerout", (e) => {
    if (e.target.closest?.(".num-step button")) stop();
  });
}

// ---------------------------------------------------------------- tooltip

function setupTooltips() {
  const tip = $("#tooltip");
  let anchor = null;
  const show = (el) => {
    anchor = el;
    tip.innerHTML = el.dataset.tip; // trusted: built from the unit catalogue and escaped
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    const t = tip.getBoundingClientRect();
    let left = r.left + r.width / 2 - t.width / 2;
    left = Math.max(8, Math.min(left, innerWidth - t.width - 8));
    let top = r.top - t.height - 8;
    if (top < 8) top = r.bottom + 8;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  };
  const hide = () => {
    anchor = null;
    tip.hidden = true;
  };
  document.addEventListener("pointerover", (e) => {
    const el = e.target.closest?.("[data-tip]");
    if (el && el !== anchor) show(el);
    else if (!el && anchor) hide();
  });
  document.addEventListener("focusin", (e) => {
    const el = e.target.closest?.("[data-tip]");
    if (el) show(el);
  });
  document.addEventListener("focusout", hide);
  document.addEventListener("scroll", hide, true);
  document.addEventListener("keydown", (e) => e.key === "Escape" && hide());
}

// ---------------------------------------------------------------- rules

function renderRules() {
  const abilityRows = (ids, side) =>
    ids
      .map((id) => {
        const d = unitDef(id);
        const name = side === "player" ? `${RACES.vampire.units[id].name} / ${RACES.werewolf.units[id].name}` : d.name;
        // The table shows type, row and ability; the Lich's open army strength is not in it.
        const confirmed = !isUnverified(d) || ["type", "position", "abilities"].every((f) => d.verifiedFields?.includes(f));
        const ab = d.abilities.map((a) => `<b>${esc(ABILITIES[a].name)}.</b> ${esc(ABILITIES[a].text)}`).join(" ");
        return `<tr><td>${esc(name)}</td><td>${TYPE_LABELS[d.type]}</td><td>${POSITION_LABELS[d.position]}</td><td>${ab || "None"}</td><td>${
          confirmed ? '<span class="badge game">game</span>' : '<span class="badge community">unverified</span>'
        }</td></tr>`;
      })
      .join("");
  $("#rules-body").innerHTML = `
  <div class="rules-grid">
    <div>
      <h3>Accuracy</h3>
      <p>The engine replays <b>all ${VALIDATION.reports} recorded battle reports</b> (layers ${VALIDATION.firstLayer} to ${VALIDATION.lastLayer}) <b>action by action: ${VALIDATION.actions} of ${VALIDATION.actions} actions match</b> in attacker, target, damage, units, remaining HP and listed modifiers, and every battle ends with the same survivors and Blood Essence lost. These reports are part of the automated tests.</p>
      <p>Apart from the Undead Cultist's random pick, a battle has no chance in it. The same armies always produce the same battle, so the simulator gives exact numbers, not estimates. When the Cultist gets to act, the optimizer plays every possible pick and only accepts armies that win in all of them.</p>
      <p>Every layer works the same way; layers differ only in their enemy formation. Layers outside ${VALIDATION.firstLayer}–${VALIDATION.lastLayer} use the same rules; a layer 2 report from the Italian client (shared on the forum, 2 Sep 2026) matches every action it shows.</p>
      <h3>How a battle runs</h3>
      <ul>
        <li><b>Order.</b> Every unit group attacks once per round: higher Speed first; on equal Speed the rearguard before the vanguard, then your units before the enemy's, then the higher rank, then the bigger group.</li>
        <li><b>Target.</b> The enemy vanguard first; the rearguard only once no vanguard is left. Banshees/Phantom Stalkers and Bonewings go for the rearguard. Within the row: lowest Speed, then most units, then lowest rank.</li>
        <li><b>Damage</b> = units × attack × every modifier, multiplied together, rounded half up. Units left = HP left ÷ HP per unit, rounded up. Excess damage is lost.</li>
        <li><b>Types.</b> Brute beats Occult, Occult beats Monstrosity, Monstrosity beats Brute: ×1.5 with the advantage, ×0.5 against it. Undead Resilience replaces the type multiplier with ×0.5. Wraiths and Spiderlings ignore types.</li>
        <li><b>Layer cap.</b> Your army strength may not exceed the army strength of the enemy formation.</li>
        <li><b>Defeat</b> costs every unit sent. After a victory the survivors return.</li>
      </ul>
      <h3>Found in the reports</h3>
      <ul>
        <li>Killer Instinct checks the target's base Speed; a Wraith slowed to 2 by Aura of Dread takes no bonus.</li>
        <li>Spiderlings are rearguard and typeless in both directions.</li>
        <li>Zombies return with their original count at 1 HP each and still attack in that round.</li>
        <li>Putrid Detonation deals 20% of the corpses' starting HP to the group that destroyed them.</li>
        <li>The Undead Cultist's buff fires whenever it survives a hit, not at the end of the round as the game text says (layers 63 and 64).</li>
        <li>Soul Harvest counts every group still alive, both sides, not the fallen ones as the game text says: 13 groups alive gave +130% (layer 64).</li>
        <li>A Spiderling acts before a Bonewing at equal Speed even when they are the last two enemy groups (layer 61, round 4); a community tool assumed the opposite.</li>
        <li>When the Lich destroys a vanguard group, half the damage of the hit also strikes your slowest rearguard group. The whole hit counts, not just the HP the group had left: a hit of 20 on the last Ghoul gave 10. The game lists a type bonus on the splash but does not add it to the damage (layer 71, round 2). Without a kill there is no splash, yet the game lists a type bonus when the Lich is hit next; it changes nothing either (layers 72 and 73, round 2).</li>
      </ul>
    </div>
    <div>
      <h3>Not yet confirmed</h3>
      <ul>
        <li><b>Life Drain of the Blood Witch / Blood Moon Oracle.</b> All stats are confirmed by the unit card, which says: 25% of its attack as damage to the enemy rearguard every second round. It does not say whether the normal attack still happens in those rounds. The simulator follows the player tools (ruins-helper.site and its German port on feuser.biz): no normal attack, and 25% of units × attack with type advantage to every enemy rearguard group. The layer 71 to 73 reports show no Life Drain in round 1; all three recorded Witches fell before their second turn.</li>
        <li><b>Tier 8, Rotmaw / Hellmaw.</b> Only the army strength (30) is visible in the game before layer 90. Everything else comes from the same player tools: ignores types, excess damage carries over once.</li>
        <li><b>Lich: army strength.</b> Its unit card confirms everything else but does not show the army strength. The value of 30 comes from the player tools; the layer 72 report proves at least 27. It only affects the army strength limit, not the battle. Also open: how the splash is rounded when the damage is odd. The simulator rounds down.</li>
        <li><b>Wraith and Bonewing at equal Speed</b> once your Bat Swarm and Banshee are gone: a community tool says the order then depends on how many groups are alive. No report covers it, so the optimizer accepts only armies that win under both orders.</li>
        <li><b>Giant's Wrath reset and Aura of Dread stacking</b> did not occur in the recorded reports; they follow the game text and the community tools.</li>
        <li><b>English names</b> of Tier 7/8, of Life Drain and of some werewolf units are translations until confirmed in the English client.</li>
      </ul>
      <p>Have a battle report that disagrees, or one with a Blood Witch acting in round 2, or Tier 8? Open an issue on the project page with the report; each new report becomes a test.</p>
    </div>
  </div>
  <h3>Your units</h3>
  <div class="table-scroll"><table class="rules-table"><thead><tr><th>Unit (vampire / werewolf)</th><th>Type</th><th>Row</th><th>Ability</th><th>Source</th></tr></thead><tbody>${abilityRows(PLAYER_IDS, "player")}</tbody></table></div>
  <h3>Enemies</h3>
  <div class="table-scroll"><table class="rules-table"><thead><tr><th>Unit</th><th>Type</th><th>Row</th><th>Ability</th><th>Source</th></tr></thead><tbody>${abilityRows([...ENEMY_IDS, "spiderling"], "enemy")}</tbody></table></div>`;
}

// ---------------------------------------------------------------- wiring

let pending = 0;
function changed() {
  persist();
  syncInputs();
  updateTotals();
  markStale();
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(refreshCurrent);
}

function persist() {
  save(state);
}

function wire() {
  document.addEventListener("input", (e) => {
    const t = e.target;
    const v = t.value === "" ? null : Math.max(0, Math.floor(Number(t.value) || 0));
    if (t.dataset.enemyCount) state.enemy[t.dataset.enemyCount] = v ?? 0;
    else if (t.dataset.ready) state.available[t.dataset.ready] = v;
    else if (t.dataset.send) state.send[t.dataset.send] = v ?? 0;
    else if (t.id === "layer") state.layer = Math.max(1, v ?? 1);
    else if (t.id === "game-cap") state.gameCap = v;
    else return;
    changed();
  });
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.use) state.enabled[t.dataset.use] = t.checked;
    else if (t.id === "objective") state.objective = t.value;
    else if (t.id === "depth") state.depth = t.value;
    else return;
    changed();
  });
  $$("[data-race]").forEach((b) =>
    b.addEventListener("click", () => {
      state.race = b.dataset.race;
      buildArmyRows();
      enhanceNumberInputs($("#army-rows"));
      changed();
      if (lastSearch) renderRecommended(lastSearch);
      markStale();
    })
  );
  $$("[data-log]").forEach((b) => b.addEventListener("click", () => setLogView(b.dataset.log)));
  $$("[data-open-import]").forEach((b) => b.addEventListener("click", () => openImport(b.dataset.openImport)));
  $("#import-apply").addEventListener("click", applyImport);
  $("#example-enemy").addEventListener("click", () => {
    Object.assign(state.enemy, EXAMPLE_LAYER.enemy);
    state.layer = EXAMPLE_LAYER.layer;
    state.gameCap = null;
    changed();
  });
  $("#clear-enemy").addEventListener("click", () => {
    for (const id of ENEMY_IDS) state.enemy[id] = 0;
    state.gameCap = null;
    changed();
  });
  $("#clear-send").addEventListener("click", () => {
    for (const id of PLAYER_IDS) state.send[id] = 0;
    changed();
  });
  $("#optimize").addEventListener("click", runOptimizer);
  $("#cancel").addEventListener("click", () => {
    stopWorkers();
    status("Search cancelled.");
  });
  $("#copy-link").addEventListener("click", async () => {
    const link = makeLink(state);
    try {
      await navigator.clipboard.writeText(link);
      status("Link copied. It opens this layer and army.");
    } catch {
      prompt("Copy this link:", link);
    }
  });
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      runOptimizer();
    } else if (e.key === "Escape" && workers.length) {
      stopWorkers();
      status("Search cancelled.");
    }
  });
  // Leaving an emptied count, send or layer field shows its stored value
  // (0, or 1 for the layer). "Ready" stays empty: there empty means "any".
  document.addEventListener("focusout", (e) => {
    const t = e.target;
    if (t.value !== "" || !t.matches?.('input[type="number"]')) return;
    if (t.dataset.enemyCount) t.value = String(state.enemy[t.dataset.enemyCount] ?? 0);
    else if (t.dataset.send) t.value = String(state.send[t.dataset.send] ?? 0);
    else if (t.id === "layer") t.value = String(state.layer);
  });
  // Select the whole number on focus for quick overtyping.
  document.addEventListener("focusin", (e) => {
    if (e.target.matches?.("input[type=number]")) requestAnimationFrame(() => e.target.select());
  });
}

/** Everything the optimizer's answer depends on, copied at search start. */
function searchSnapshot() {
  return {
    enemy: enemyEntries(),
    cap: effectiveCap(),
    available: { ...state.available },
    enabled: { ...state.enabled },
    objective: state.objective,
  };
}
const searchKey = () => {
  const s = searchSnapshot();
  return JSON.stringify([ENEMY_IDS.map((id) => s.enemy[id] || 0), s.cap, PLAYER_IDS.map((id) => [s.available[id], s.enabled[id]]), s.objective]);
};

/** The recommendation belongs to the enemy formation it was searched for. */
function markStale() {
  const box = $("#recommended");
  if (!lastSearch || box.hidden) return;
  const stale = lastSearch.key !== searchKey();
  box.classList.toggle("stale", stale);
  let banner = $(".stale-banner", box);
  if (stale && !banner) {
    box.insertAdjacentHTML("afterbegin", `<p class="stale-banner">The enemy formation, cap, units ready or goal changed since this search started; the result still shows the old situation. Run <b>Find best army</b> again.</p>`);
  } else if (!stale && banner) banner.remove();
}

function init() {
  const loaded = load();
  state = loaded.state;
  $("#depth").innerHTML = Object.entries(DEPTHS)
    .map(([k, d]) => `<option value="${k}">${d.label} (${Math.round(d.ms / 1000)} s)</option>`)
    .join("");
  buildEnemyRows();
  buildArmyRows();
  enhanceNumberInputs();
  renderRules();
  wire();
  setupTooltips();
  setupSteppers();
  setupQtyButtons();
  startAmbience(document.querySelector(".ambience"));
  syncInputs();
  updateTotals();
  refreshCurrent();
  if (loaded.fromLink) {
    history.replaceState(null, "", location.pathname);
    status("Loaded from link.");
  }
}

init();
