// Unit catalogue for the Ancestral Ruins.
//
// Every value carries its provenance. "game" means read from the game client
// (unit cards in the Nourishing Pits, the layer formation page or a battle
// report). "community" means taken from player tools or forum posts and not
// yet confirmed in the client. The interface marks community values.
//
// Vampire and werewolf units share every stat and ability; only names and
// portraits differ (confirmed on the official forum and by identical T1-T6
// cards on both sides).

export const TYPES = /** @type {const} */ (["brute", "occult", "monstrosity"]);

// Brute beats Occult, Occult beats Monstrosity, Monstrosity beats Brute.
// Confirmed by every typed hit in the recorded battle reports.
const BEATS = { brute: "occult", occult: "monstrosity", monstrosity: "brute" };

/** @returns {number} 1.5 for an advantage, 0.5 for a disadvantage, otherwise 1 */
export function typeMultiplier(attackerType, targetType) {
  if (attackerType === targetType) return 1;
  if (BEATS[attackerType] === targetType) return 1.5;
  if (BEATS[targetType] === attackerType) return 0.5;
  return 1;
}

export const TYPE_LABELS = { brute: "Brute", occult: "Occult", monstrosity: "Monstrosity" };
export const POSITION_LABELS = { vanguard: "Vanguard", rearguard: "Rearguard" };

/**
 * Ability ids used by the engine. Text is the in-game wording translated to
 * English where the client text is known.
 */
export const ABILITIES = {
  quickStrike: {
    name: "Quick Strike",
    text: "Deals 25% extra damage in the first round.",
    source: "game",
  },
  undeadResilience: {
    name: "Undead Resilience",
    text: "This group always takes 50% less damage, regardless of the attacker's type.",
    source: "game",
  },
  killerInstinct: {
    name: "Killer Instinct",
    text: "Deals 33% more damage to targets with a Speed below 3.",
    source: "game",
  },
  deadlyWail: {
    name: "Deadly Wail",
    text:
      "Always attacks the rearguard if possible, bypassing the vanguard. Reduces the attack of the group it hits by 25% for 1 round.",
    source: "game",
  },
  soulHarvest: {
    name: "Soul Harvest",
    text:
      "Gains +10% attack for every group alive on the battlefield, both sides, itself included. (The game text says \"for every fallen group\"; the battle reports show living groups.)",
    source: "game",
  },
  auraOfDread: {
    name: "Aura of Dread",
    text: "When attacked, reduces the attacking group's Speed by 2 until the end of the battle.",
    source: "game",
  },
  // German client: "Lebensraub", "Fügt jede zweite Runde der gegnerischen
  // Nachhut 25 % seines Angriffs als Schaden zu." Layer 74, round 2 shows it.
  lifeDrain: {
    name: "Life Drain",
    text:
      "Every second round, deals 25% of its attack as damage to every enemy rearguard group instead of making its normal attack. Type advantage applies.",
    source: "game",
  },
  overkill: {
    name: "Overkill",
    text: "Community model: ignores type weaknesses; excess damage from a kill carries over once per round to the next target.",
    source: "community",
  },
  // Enemy abilities
  cheatedDeath: {
    name: "Cheated Death",
    text: "The first time this group is defeated in a battle, all zombies are revived with 1 HP each.",
    source: "game",
  },
  cultRitual: {
    name: "Plague Empowerment",
    text:
      "Whenever it survives a hit, a random allied group (itself included) deals 10% more damage for the rest of the battle; stacks. (The game text says \"at the end of the round\"; the battle reports show it fires when hit.)",
    source: "game",
  },
  diveAttack: {
    name: "Dive Attack",
    text:
      "Always attacks the rearguard if possible, bypassing the vanguard. Deals 20% more damage if it is the first to attack in the round.",
    source: "game",
  },
  putridDetonation: {
    name: "Putrid Detonation",
    text: "When destroyed, deals 20% of its own group's HP as damage to the attacking group.",
    source: "game",
  },
  spectralWrath: {
    name: "Spectral Wrath",
    text:
      "If the target group has at least twice as many units, gains +50% attack for every doubling. Ignores unit types.",
    source: "game",
  },
  dreadParalysis: {
    name: "Dread Paralysis",
    text: "While this unit lives, your rearguard deals 15% less damage.",
    source: "game",
  },
  giantsWrath: {
    name: "Giant's Wrath",
    text: "Gains a cumulative 5% attack bonus for every attack it suffers, until it attacks.",
    source: "game",
  },
  broodSpawn: {
    name: "Brood",
    text: "Spawns 10 Spiderlings at the end of every round. Each has 1 attack, 1 HP and a Speed of 6.",
    source: "game",
  },
  // German client, unit card: "Wenn diese Einheit eine Meute an der Front
  // vernichtet, werden zusätzlich 50 % des verursachten Schadens der
  // langsamsten Meute aus deiner Nachhut zugefügt." The card shows no name for
  // the ability; "Death Splash" is ours.
  lichSplash: {
    name: "Death Splash",
    text:
      "When this unit destroys a vanguard group, 50% of the damage dealt is also inflicted on the slowest group in your rearguard.",
    source: "game",
  },
  swarm: {
    name: "Swarm",
    text: "Ignores unit types, and attacks on it ignore unit types too.",
    source: "game",
  },
};

const tier = (rank, stats) => ({ rank, side: "player", ...stats });

/** Player units, identical for both races. */
export const PLAYER_UNITS = {
  t1: tier(1, {
    atk: 8, hp: 2, speed: 5, strength: 2, blood: 10, recruitMinutes: 3,
    position: "rearguard", type: "brute", abilities: ["quickStrike"], source: "game",
  }),
  t2: tier(2, {
    atk: 3, hp: 5, speed: 2, strength: 3, blood: 15, recruitMinutes: 5,
    position: "vanguard", type: "brute", abilities: ["undeadResilience"], source: "game",
  }),
  t3: tier(3, {
    atk: 6, hp: 6, speed: 4, strength: 4, blood: 20, recruitMinutes: 10,
    position: "vanguard", type: "occult", abilities: ["killerInstinct"], source: "game",
  }),
  t4: tier(4, {
    atk: 7, hp: 4, speed: 4, strength: 7, blood: 35, recruitMinutes: 15,
    position: "rearguard", type: "monstrosity", abilities: ["deadlyWail"], source: "game",
  }),
  t5: tier(5, {
    atk: 9, hp: 5, speed: 2, strength: 10, blood: 50, recruitMinutes: 20,
    position: "rearguard", type: "occult", abilities: ["soulHarvest"], source: "game",
  }),
  t6: tier(6, {
    atk: 12, hp: 12, speed: 3, strength: 15, blood: 75, recruitMinutes: 30,
    position: "vanguard", type: "monstrosity", abilities: ["auraOfDread"], source: "game",
  }),
  // Tier 7 unlocks after layer 70. Army strength 18 is shown in the client.
  // Every value is read from its unit card; layer 74 shows Life Drain.
  t7: tier(7, {
    atk: 14, hp: 8, speed: 3, strength: 18, blood: 90, recruitMinutes: 45,
    position: "rearguard", type: "occult", abilities: ["lifeDrain"], source: "game",
  }),
  // Tier 8 unlocks after layer 90. Army strength 30 is shown in the client.
  t8: tier(8, {
    atk: 30, hp: 90, speed: 1, strength: 30, blood: 150, recruitMinutes: null,
    position: "vanguard", type: "monstrosity", abilities: ["overkill"], source: "community",
    verifiedFields: ["strength"],
  }),
};

export const UNLOCK_LAYER = { t7: 70, t8: 90 };

/** Names and portraits per race. German names are the client's names. */
export const RACES = {
  vampire: {
    label: "Vampire",
    units: {
      t1: { name: "Bat Swarm", de: "Fledermausschwarm" },
      t2: { name: "Ghoul", de: "Ghul" },
      t3: { name: "Vampire Thrall", de: "Vampirsklave" },
      t4: { name: "Banshee", de: "Banshee" },
      t5: { name: "Necromancer", de: "Totenbeschwörer" },
      t6: { name: "Gargoyle", de: "Gargoyle" },
      t7: { name: "Blood Witch", de: "Bluthexerin" },
      t8: { name: "Rotmaw", de: "Moderrachen" },
    },
  },
  werewolf: {
    label: "Werewolf",
    units: {
      t1: { name: "Dire Wolf", de: "Schreckenswolf" },
      t2: { name: "Ravager", de: "Verwüster" },
      t3: { name: "Night Stalker", de: "Nachtpirscher" },
      t4: { name: "Phantom Stalker", de: "Phantomschrecken" },
      t5: { name: "Feral Shaman", de: "Wolfsschamane" },
      t6: { name: "Grave Claw", de: "Grabesklaue" },
      t7: { name: "Blood Moon Oracle", de: "Blutmond-Orakel" },
      t8: { name: "Hellmaw", de: "Höllenschlund" },
    },
  },
};

const foe = (rank, stats) => ({ rank, side: "enemy", ...stats });

/** Enemy units of the Ancestral Ruins. Army strength decides the layer cap. */
export const ENEMY_UNITS = {
  skeleton: foe(1, {
    name: "Skeleton", de: "Skelett", atk: 3, hp: 4, speed: 3, strength: 1,
    position: "vanguard", type: "brute", abilities: [], source: "game",
  }),
  zombie: foe(2, {
    name: "Zombie", de: "Zombie", atk: 2, hp: 7, speed: 2, strength: 2,
    position: "vanguard", type: "brute", abilities: ["cheatedDeath"], source: "game",
  }),
  cultist: foe(3, {
    name: "Undead Cultist", de: "Untoter Kultist", atk: 5, hp: 1, speed: 1, strength: 3,
    position: "rearguard", type: "occult", abilities: ["cultRitual"], source: "game",
  }),
  bonewing: foe(4, {
    name: "Bonewing", de: "Knochenschwinge", atk: 6, hp: 3, speed: 4, strength: 5,
    position: "rearguard", type: "occult", abilities: ["diveAttack"], source: "game",
  }),
  bloatedCorpse: foe(5, {
    name: "Bloated Corpse", de: "Aufgeblähter Kadaver", atk: 1, hp: 10, speed: 1, strength: 6,
    position: "vanguard", type: "monstrosity", abilities: ["putridDetonation"], source: "game",
  }),
  wraith: foe(6, {
    name: "Wraith", de: "Grabesschrecken", atk: 7, hp: 2, speed: 4, strength: 10,
    position: "rearguard", type: "occult", abilities: ["spectralWrath"], source: "game",
  }),
  revenant: foe(7, {
    name: "Revenant", de: "Wiedergänger", atk: 8, hp: 12, speed: 4, strength: 12,
    position: "vanguard", type: "brute", abilities: ["dreadParalysis"], source: "game",
  }),
  boneGiant: foe(8, {
    name: "Bone Giant", de: "Knochenkoloss", atk: 10, hp: 25, speed: 1, strength: 20,
    position: "vanguard", type: "monstrosity", abilities: ["giantsWrath"], source: "game",
  }),
  broodmother: foe(9, {
    name: "Broodmother", de: "Brutmutter", atk: 9, hp: 18, speed: 2, strength: 25,
    position: "rearguard", type: "monstrosity", abilities: ["broodSpawn"], source: "game",
  }),
  // First met on layer 71. Type, row, Speed, attack, HP and the ability are
  // read from its unit card, and the layer 71 to 73 reports agree. The card
  // does not show the army strength; it follows from the limit of layer 74:
  // 750, of which the other enemies make up 690 and two Liches the rest.
  lich: foe(10, {
    name: "Lich", de: "Lich", atk: 40, hp: 25, speed: 3, strength: 30,
    position: "rearguard", type: "occult", abilities: ["lichSplash"], source: "game",
  }),
  // Spawned by the Broodmother; never part of a layer's starting formation.
  spiderling: foe(11, {
    name: "Spiderling", de: "Spinnenbrut", atk: 1, hp: 1, speed: 6, strength: 0,
    position: "rearguard", type: "monstrosity", abilities: ["swarm"], source: "game",
    summoned: true,
  }),
};

export const PLAYER_IDS = Object.keys(PLAYER_UNITS);
export const ENEMY_IDS = Object.keys(ENEMY_UNITS).filter((id) => !ENEMY_UNITS[id].summoned);

/** True when a stat or the way an ability plays out is not confirmed in the game. */
export const isUnverified = (def) =>
  def.source === "community" || def.abilities.some((a) => ABILITIES[a].source === "community");

/**
 * The army strength limit of a layer: 20 on layer 1 and 10 more on every
 * further one. All 29 recorded reports (layers 42 to 81), the layer 2 report
 * and the limits shown on layers 62 and 74 agree.
 */
export const layerLimit = (layer) => 10 * (layer + 1);

/** The layer a limit belongs to, or null when no layer has that limit. */
export const layerOfLimit = (limit) => (Number.isInteger(limit / 10) && limit >= 20 ? limit / 10 - 1 : null);

/** The army strength of an enemy formation; a complete one equals the layer's limit. */
export function layerCap(enemy) {
  let sum = 0;
  for (const [id, count] of Object.entries(enemy)) sum += (ENEMY_UNITS[id]?.strength ?? 0) * (count || 0);
  return sum;
}

export function unitName(id, race = "vampire") {
  return RACES[race]?.units[id]?.name ?? ENEMY_UNITS[id]?.name ?? id;
}
