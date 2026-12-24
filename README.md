<p align="center">
  <img src="assets/brand/arch-favicon.svg" alt="Ancestral Ruins Simulator Logo" width="128" />
</p>

<h1 align="center">BiteFight - Ancestral Ruins Simulator</h1>

<p align="center">
  <b>Find the army that clears a layer with the least Blood Essence lost.</b><br>
  <b>Free and open source, checked against real battle reports, runs in your browser.</b>
</p>

<p align="center">
  <a href="https://github.com/BerndHagen/BiteFight-Ancestral-Ruins-Simulator/releases/latest"><img src="https://img.shields.io/github/v/release/BerndHagen/BiteFight-Ancestral-Ruins-Simulator?style=flat-square&label=Release&color=c42e43" alt="Latest release"></a>&nbsp;&nbsp;
  <a href="https://github.com/BerndHagen/BiteFight-Ancestral-Ruins-Simulator/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/BerndHagen/BiteFight-Ancestral-Ruins-Simulator/ci.yml?branch=main&style=flat-square&label=Tests" alt="Test status"></a>&nbsp;&nbsp;
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="License: MIT"></a>&nbsp;&nbsp;
  <img src="https://img.shields.io/badge/Platform-Web%20%C2%B7%20Offline-9f9f9f?style=flat-square" alt="Platform: web and offline">&nbsp;&nbsp;
  <img src="https://img.shields.io/badge/JavaScript-no%20dependencies-F7DF1E?style=flat-square&logo=javascript&logoColor=white" alt="JavaScript without dependencies">&nbsp;&nbsp;
  <a href="https://github.com/BerndHagen/BiteFight-Ancestral-Ruins-Simulator/issues"><img src="https://img.shields.io/github/issues/BerndHagen/BiteFight-Ancestral-Ruins-Simulator?style=flat-square&label=Issues&color=orange" alt="Open issues"></a>
</p>

**Ancestral Ruins Simulator** is a battle simulator and army optimizer for the **Ancestral Ruins** in BiteFight (Crimson Sanctum). Enter a layer's enemy formation and the units you have ready; it finds the army that wins with the least Blood Essence lost and shows the whole battle, action by action.

A lost battle in the Ruins costs every unit you sent, and the right army is hard to guess: large stacks feed the Wraith's Spectral Wrath, Bonewings go for your slowest rearguard, Bloated Corpses explode on whoever kills them. The simulator plays each battle by the game's own rules, so you can try armies without paying for mistakes.

**[Open the simulator](https://berndhagen.github.io/BiteFight-Ancestral-Ruins-Simulator/)** in your browser or **[download it for offline use](https://github.com/BerndHagen/BiteFight-Ancestral-Ruins-Simulator/releases/latest)** as a single file.

## Features

**Planning**

- **Army optimizer** that plays tens of thousands of battles and looks for the least Blood Essence or the fewest units lost
- **Your limits:** the search respects the units you have ready, the layer's army strength cap and any unit you want to keep out
- **Your own armies:** change any count and see the result at once, next to the recommended army

**Battle log**

- **Every action** with attacker, target, damage, units before and after, HP left and every modifier that applied
- **Losses per unit:** what you send, what you lose, what returns and what it costs in Blood Essence

**Convenience**

- **Paste from the game:** the layer page and the Nourishing Pits page fill in the counts, from the German or English client
- **Vampires and Werewolves** with their own unit names and portraits
- **Share a link** that opens the same layer and army
- **Private:** everything you enter stays in your browser, and the page makes no network requests

## Table of Contents

1. [Getting Started](#getting-started)
   - [Use It Online or Offline](#use-it-online-or-offline)
   - [Plan a Battle](#plan-a-battle)
2. [Accuracy](#accuracy)
   - [Checked Against Real Battles](#checked-against-real-battles)
   - [Not Yet Confirmed](#not-yet-confirmed)
   - [Send a Battle Report](#send-a-battle-report)
3. [Battle Rules in Short](#battle-rules-in-short)
4. [For Developers](#for-developers)
   - [Run from Source](#run-from-source)
   - [Project Structure](#project-structure)
5. [License](#license)
6. [Screenshots](#screenshots)

## Getting Started

### Use It Online or Offline

- **Online:** open [berndhagen.github.io/BiteFight-Ancestral-Ruins-Simulator](https://berndhagen.github.io/BiteFight-Ancestral-Ruins-Simulator/).
- **Offline:** download `Ancestral-Ruins-Simulator-<version>.html` from the [latest release](https://github.com/BerndHagen/BiteFight-Ancestral-Ruins-Simulator/releases/latest) and open it in your browser. One file, no installation, no internet needed.

### Plan a Battle

1. **Enemy formation.** Open the layer in the Ancestral Ruins, press <kbd>Ctrl</kbd>+<kbd>A</kbd>, <kbd>Ctrl</kbd>+<kbd>C</kbd>, then use **Paste from game**. Or type the counts.
2. **Units ready.** Do the same with the Nourishing Pits page and **Paste units ready**. Leave a field empty for no limit; untick **Use** to keep a unit out of the search.
3. **Find best army** (<kbd>Ctrl</kbd>+<kbd>Enter</kbd>). The search uses several CPU cores at once and takes 3 to 20 seconds, depending on the **Search** setting. **Send this army** copies the result into **Send**.
4. **Check the battle log** and set the same army in the game. **Copy link** shares the layer and army.

## Accuracy

### Checked Against Real Battles

The engine replays **29 real battle reports (layers 42 to 81), 707 of 707 actions exactly**: attacker, target, damage, units before and after, HP left and every listed modifier, with the same survivors and Blood Essence lost. These reports run as automated tests on every change ([test/replay.test.mjs](test/replay.test.mjs)).

Apart from the Undead Cultist's random pick, a battle has no chance in it, so results are exact rather than estimates. When the Cultist gets to act, the optimizer plays every possible pick and only accepts armies that win in all of them.

The reports also showed where the game's own ability texts are misleading: the Cultist's buff fires whenever it survives a hit (not at the end of the round), and the Necromancer's Soul Harvest counts every group still alive (not the fallen ones).

Every layer works the same way; layers differ only in their enemy formation. A stress test plays thousands of random battles of every size and unit mix to keep the engine consistent everywhere, but numbers are only proven for the layers with a recorded report. A layer 2 battle report from the Italian client, shared on the official forum, matches every action it shows.

### Not Yet Confirmed

- **Tier 8** (Rotmaw / Hellmaw), marked *unverified* in the simulator: only its army strength (30) is visible before layer 90; the rest comes from player tools ([ruins-helper.site](https://ruins-helper.site/) and its German port on [feuser.biz](https://www.feuser.biz/bitefight-wiki/ruinen-der-vorzeit/ruinen-der-vorzeit-strategie-tool)).
- **Life Drain in rare situations** (Tier 7, Blood Witch / Blood Moon Oracle): layer 74 confirms the ability, but not how it plays with a Revenant alive, with no enemy rearguard left, or on an Undead Cultist that survives it. The simulator says so when a battle gets there.
- **Wraith vs. Bonewing order** once your Bat Swarm and Banshee are gone: a community rule no report covers yet. The optimizer accepts only armies that win under both orders.
- **Rounding of the Lich's splash** when its hit deals an odd amount of damage. The simulator rounds down; the difference is 1 damage.
- **Giant's Wrath reset and Aura of Dread stacking** did not occur in the recorded reports; they follow the game text and the player tools.
- **English names** of Tier 7 and 8, of Life Drain and of some werewolf units, until confirmed in the English client.

### Send a Battle Report

Have a battle report with Tier 8, or one the simulator gets wrong? [Open a battle report issue](https://github.com/BerndHagen/BiteFight-Ancestral-Ruins-Simulator/issues/new?template=battle-report.yml). Every report becomes a test.

## Battle Rules in Short

- **Order:** every group attacks once per round. Higher Speed goes first; on equal Speed rearguard before vanguard, then your units before the enemy's, then higher rank, then the bigger group.
- **Target:** attacks hit the vanguard first, the rearguard only when no vanguard is left (except Banshee / Phantom Stalker and Bonewing). Within the row: lowest Speed, then most units, then lowest rank.
- **Damage:** units × attack × all modifiers multiplied, rounded half up.
- **Types:** Brute beats Occult, Occult beats Monstrosity, Monstrosity beats Brute (×1.5 / ×0.5).
- **Army strength cap:** 10 × layer + 10 (20 on layer 1, 820 on layer 81), the same as the army strength of the enemy formation.

The full rule set, with what each rule rests on, is on the page under **Rules & accuracy** and in [src/engine/battle.js](src/engine/battle.js).

## For Developers

### Run from Source

Plain JavaScript modules, no dependencies. Requires [Node.js](https://nodejs.org/) 20 or newer.

```sh
git clone https://github.com/BerndHagen/BiteFight-Ancestral-Ruins-Simulator.git
cd BiteFight-Ancestral-Ruins-Simulator
node tools/serve.mjs
```

Then open `http://127.0.0.1:8137/`.

| Command | Result |
|---------|--------|
| `npm test` | Battle-report replays and tests of the importer, optimizer and saved state |
| `node tools/build.mjs` | The single-file build, `dist/index.html` |
| `node tools/parse-reports.mjs <folder> test/fixtures/reports` | Turns saved in-game report pages into test fixtures; only battle data is kept |

### Project Structure

```text
index.html               The page
src/app/                 Interface, importer, saved state and links
src/data/                Units, abilities and where each value comes from
src/engine/              Battle engine and optimizer
styles/                  Stylesheet
assets/                  Game images, background and logo
test/                    Tests, with the battle reports in test/fixtures/reports
tools/                   Build, local server and report parser
```

## License

The code is under the [MIT License](LICENSE). The game images in `assets/` are © Gameforge Productions GmbH and are **not** covered by that license; see [NOTICE.md](NOTICE.md).

This is a fan-made tool. It is not affiliated with or endorsed by Gameforge.

## Screenshots

Click a picture to see it in full size. Both show the enemy formation of layer 74 with example numbers of units ready.

<table>
  <tr>
    <th>Simulator - Battle Plan</th>
    <th>Simulator - Battle Log</th>
  </tr>
  <tr>
    <td><a href="docs/simulator-planner.png"><img src="docs/simulator-planner.png" alt="Layer 74 with the enemy formation, the units ready and the recommended army" width="450"></a></td>
    <td><a href="docs/simulator-battle-log.png"><img src="docs/simulator-battle-log.png" alt="The battle log of layer 74, listing every action of each round with damage and modifiers" width="450"></a></td>
  </tr>
</table>
