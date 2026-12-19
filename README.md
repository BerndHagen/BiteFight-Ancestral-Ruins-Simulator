# Ancestral Ruins Simulator

A battle simulator and army optimizer for the **Ancestral Ruins** in BiteFight (Crimson Sanctum). Enter a layer's enemy formation and the units you have ready; it finds the army that wins with the least Blood Essence lost and shows the whole battle, action by action.

**Use it online:** https://berndhagen.github.io/BiteFight-Ancestral-Ruins-Simulator/
**Use it offline:** download `Ancestral-Ruins-Simulator-<version>.html` from the [latest release](../../releases/latest) and open it in your browser. One file, no installation, no internet needed.

![The simulator with layer 62, a recommended army and the battle log](docs/screenshot.png)

## Why

A lost battle in the Ruins costs every unit you sent, and the right army is hard to guess: large stacks feed the Wraith's Spectral Wrath, Bonewings go for your slowest rearguard, Bloated Corpses explode on whoever kills them. The simulator plays each battle exactly the way the game does, so you can try armies without paying for mistakes.

## Accuracy

The engine replays **19 real battle reports (layers 42 to 71), 448 of 448 actions exactly**: attacker, target, damage, units before and after, HP left and every listed modifier, with the same survivors and Blood Essence lost. These reports run as automated tests on every change ([test/replay.test.mjs](test/replay.test.mjs)).

Apart from the Undead Cultist's random pick, a battle has no chance in it, so results are exact rather than estimates. When the Cultist gets to act, the optimizer plays every possible pick and only accepts armies that win in all of them.

The reports also showed where the game's own ability texts are misleading: the Cultist's buff fires whenever it survives a hit (not at the end of the round), and the Necromancer's Soul Harvest counts every group still alive (not the fallen ones).

Every layer works the same way; layers differ only in their enemy formation. A stress test plays thousands of random battles of every size and unit mix to keep the engine consistent everywhere, but numbers are only proven for the layers with a recorded report. A layer 2 battle report from the Italian client, shared on the official forum, matches every action it shows.

Not yet confirmed in the game, and marked *unverified* in the interface:

- **Life Drain**, the ability of Tier 7 (Blood Witch / Blood Moon Oracle): her stats are confirmed by the unit card, but no report shows the ability yet. The card does not say whether she still makes her normal attack in those rounds; the simulator follows the player tools ([ruins-helper.site](https://ruins-helper.site/) and its German port on [feuser.biz](https://www.feuser.biz/bitefight-wiki/ruinen-der-vorzeit/ruinen-der-vorzeit-strategie-tool)) and leaves it out.
- **Tier 8** (Rotmaw / Hellmaw): only its army strength (30) is visible before layer 90; the rest comes from the same tools.
- **Lich** (met on layer 71): type, row, Speed and the splash are confirmed, and 40 attack fits (39 would too). Its exact HP and army strength come from player tools, and the splash has been seen only once.
- **Wraith vs. Bonewing order** once your Bat Swarm and Banshee are gone: a community rule no report covers yet. The optimizer accepts only armies that win under both orders.
- English names of Tier 7/8, of Life Drain and of some werewolf units, until confirmed in the English client.

**Have a battle report?** Especially one where a Blood Witch acts in round 2, or with Tier 8 or several Liches, or one the simulator gets wrong: [open a battle report issue](../../issues/new?template=battle-report.yml). Every report becomes a test.

## How to use

1. **Enemy formation.** Open the layer in the Ancestral Ruins, press <kbd>Ctrl</kbd>+<kbd>A</kbd>, <kbd>Ctrl</kbd>+<kbd>C</kbd>, then *Paste from game*. German and English clients are recognised. Or type the counts.
2. **Units ready.** Same with the Nourishing Pits page and *Paste units ready*. Leave a field empty for no limit; untick *Use* to keep a unit out of the search.
3. **Find best army** (<kbd>Ctrl</kbd>+<kbd>Enter</kbd>). The search runs on all CPU cores and plays tens of thousands of battles. *Send this army* copies the result into *Send*.
4. Check the **battle log** and set the same army in the game. *Copy link* shares the layer and army.

Everything you enter stays in your browser (local storage). The page makes no network requests.

## Battle rules in short

- Every group attacks once per round: higher Speed first; on equal Speed rearguard before vanguard, then your units before the enemy's, then higher rank, then the bigger group.
- Attacks hit the vanguard first, the rearguard only when no vanguard is left (except Banshee/Phantom Stalker and Bonewing). Within the row: lowest Speed, then most units, then lowest rank.
- Damage = units × attack × all modifiers multiplied, rounded half up. Brute beats Occult, Occult beats Monstrosity, Monstrosity beats Brute (×1.5 / ×0.5).
- The army strength cap of a layer equals the army strength of its enemy formation.

The full rule set, with what each rule rests on, is on the page under *Rules & accuracy* and in [src/engine/battle.js](src/engine/battle.js).

## Development

Plain JavaScript modules, no dependencies, Node.js 20 or newer.

```sh
npm test                    # battle-report replays, importer, optimizer
node tools/serve.mjs        # http://127.0.0.1:8137/
node tools/build.mjs        # dist/index.html, the single-file build
```

Saved in-game report pages can be turned into test fixtures with `node tools/parse-reports.mjs <folder> test/fixtures/reports`; only battle data is kept.

## License

The code is under the [MIT License](LICENSE). The game images in `assets/` are © Gameforge Productions GmbH and are **not** covered by that license; see [NOTICE.md](NOTICE.md).

This is a fan-made tool. It is not affiliated with or endorsed by Gameforge.
