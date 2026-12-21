// Converts saved in-game battle report pages (German client, "Kampfberichte")
// into neutral JSON fixtures that hold battle data only.
//
// The saved pages also contain account and session data; none of it is copied.
// Usage: node tools/parse-reports.mjs <reports-folder> <output-folder>

import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
import { join, basename } from "node:path";

// German in-game names -> engine ids. Player units are identified by their
// portrait file, which is the same for both races apart from the suffix.
const ENEMY_BY_IMAGE = {
  "enemyUnit_1.jpg": "skeleton",
  "enemyUnit_2.jpg": "zombie",
  "enemyUnit_3.jpg": "cultist",
  "enemyUnit_4.jpg": "bonewing",
  "enemyUnit_5.jpg": "bloatedCorpse",
  "enemyUnit_6.jpg": "wraith",
  "enemyUnit_7.jpg": "revenant",
  "enemyUnit_8.jpg": "boneGiant",
  "enemyUnit_9.jpg": "broodmother",
  "enemyUnit_10.jpg": "lich",
  "spider.jpg": "spiderling",
};

const MODIFIER_BY_NAME = {
  "Schwäche": "typeWeakness",
  "Schnellschlag": "quickStrike",
  "Killerinstinkt": "killerInstinct",
  "Tödliches Wehklagen": "deadlyWail",
  "Seelenernte": "soulHarvest",
  "Schreckensstarre": "dreadParalysis",
  "Faulige Detonation": "putridDetonation",
  "Spektralzorn": "spectralWrath",
  "Sturzflug": "diveAttack",
  "Zorn des Giganten": "giantsWrath",
  "Von der Schippe gesprungen": "cheatedDeath",
  "Seuchenstärkung": "cultRitual",
  "Lebensraub": "lifeDrain",
};

const decode = (s) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&rarr;/g, "→")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .trim();

const toInt = (s) => {
  const n = Number(decode(s).replace(/\./g, "").replace(/,/g, ""));
  if (!Number.isFinite(n)) throw new Error(`Not a number: ${s}`);
  return n;
};

function unitFromImage(src) {
  const file = basename(src);
  const tier = /^Tier(\d)_Frame-A_\d\.jpg$/.exec(file);
  if (tier) return { side: "player", unit: `t${tier[1]}` };
  const enemy = ENEMY_BY_IMAGE[file];
  if (enemy) return { side: "enemy", unit: enemy };
  throw new Error(`Unknown unit image: ${file}`);
}

function parseTable(section, withBlood) {
  const rows = [];
  const rowRe = /<tr>([\s\S]*?)<\/tr>/g;
  let m;
  while ((m = rowRe.exec(section))) {
    const row = m[1];
    const img = /class="unitIcon"[\s\S]*?src="([^"]+)"/.exec(row);
    if (!img) continue;
    const nums = [...row.matchAll(/class="num[^"]*">\s*([^<]*?)\s*</g)].map((x) => toInt(x[1]));
    const { unit } = unitFromImage(img[1]);
    const entry = { unit, sent: nums[0], remaining: nums[1], lost: nums[2] };
    if (withBlood) entry.bloodLost = nums[3];
    rows.push(entry);
  }
  return rows;
}

function parseModifiers(block) {
  const mods = [];
  for (const pill of block.split('class="modPill"').slice(1)) {
    const side = /idDot (p|e)/.exec(pill)?.[1] === "p" ? "player" : "enemy";
    const icon = /BF_Icon_([A-Z_]+)_40x40/.exec(pill)?.[1]?.toLowerCase() ?? null;
    const name = /class="modName">([^<]*)</.exec(pill);
    const val = /class="modVal">([^<]*)</.exec(pill);
    const german = name ? decode(name[1]) : null;
    mods.push({
      id: german ? MODIFIER_BY_NAME[german] ?? `unknown:${german}` : null,
      side,
      stat: icon,
      value: val ? decode(val[1]) : null,
    });
  }
  return mods;
}

function parseReport(html, file) {
  const floor = /Ebene #(\d+)/.exec(html);
  if (!floor) throw new Error(`${file}: no floor number`);
  const result = /class="brTitle (won|lost)"/.exec(html)?.[1];
  const sections = html.split('class="brSectionTitle"');
  const own = sections.find((s) => /^>\s*Deine Einheiten/.test(s));
  const foe = sections.find((s) => /^>\s*Gegnerische Einheiten/.test(s));
  const log = sections.find((s) => /^>\s*Kampfberichte/.test(s));
  if (!own || !foe || !log) throw new Error(`${file}: missing sections`);

  const rounds = [];
  for (const roundHtml of log.split('class="brRound"').slice(1)) {
    const no = toInt(/class="brRoundHead">\s*Runde\s*(\d+)/.exec(roundHtml)[1]);
    const actions = [];
    for (const a of roundHtml.split('class="brAction"').slice(1)) {
      const actionNo = toInt(/Aktion #(\d+)/.exec(a)[1]);
      // One action can hold several events, each with its own line: the Lich's
      // attack and its splash (layer 71, round 2, action 7).
      const lines = a.split('class="brActionLine"').slice(1);
      const announced = toInt(/class="brActionEvents">\s*(\d+)/.exec(a)[1]);
      if (lines.length !== announced) throw new Error(`${file}: round ${no}, action ${actionNo}: ${lines.length} of ${announced} events read`);
      lines.forEach((line, i) => {
        const imgs = [...line.matchAll(/class="brEntityImg (p|e)"[\s\S]*?src="([^"]+)"/g)];
        const names = [...line.matchAll(/class="brEntityName">([^<]*)</g)].map((x) => decode(x[1]));
        const pills = Object.fromEntries(
          [...line.matchAll(/class="pl">([^<]*)<\/span>\s*<span class="pv">([^<]*)</g)].map((x) => [decode(x[1]), decode(x[2])])
        );
        const units = /^(\d+)\s*→\s*(\d+)$/.exec(pills["Einheiten"] ?? "");
        if (imgs.length !== 2 || !units) throw new Error(`${file}: unreadable action ${actionNo} in round ${no}`);
        actions.push({
          no: actionNo,
          ...(i > 0 && { event: i + 1 }),
          attacker: { ...unitFromImage(imgs[0][2]), name: names[0] },
          target: { ...unitFromImage(imgs[1][2]), name: names[1] },
          damage: toInt(pills["Schaden"]),
          unitsBefore: +units[1],
          unitsAfter: +units[2],
          hpAfter: toInt(pills["Lebensenergie"]),
          killed: /class="brKill"/.test(line.split('class="brMeta"')[0].split('class="brArrow"')[1] ?? ""),
          modifiers: parseModifiers(line.split('class="brMods"')[1] ?? ""),
        });
      });
    }
    rounds.push({ no, actions });
  }

  return {
    floor: +floor[1],
    result: result === "won" ? "victory" : "defeat",
    player: parseTable(own.split('class="brSectionTitle"')[0], true),
    enemy: parseTable(foe, false),
    rounds,
  };
}

const [, , src, out] = process.argv;
if (!src || !out) {
  console.error("Usage: node tools/parse-reports.mjs <reports-folder> <output-folder>");
  process.exit(2);
}
mkdirSync(out, { recursive: true });
for (const f of readdirSync(src).filter((x) => /\.(txt|html?)$/i.test(x)).sort()) {
  const report = parseReport(readFileSync(join(src, f), "utf8"), f);
  const name = `floor-${String(report.floor).padStart(3, "0")}.json`;
  writeFileSync(join(out, name), JSON.stringify(report, null, 2) + "\n");
  const n = report.rounds.reduce((s, r) => s + r.actions.filter((a) => !a.event).length, 0);
  console.log(`${f} -> ${name}: ${report.result}, ${report.rounds.length} rounds, ${n} actions`);
}
