// All tuning and definitions for When the Mountain Calls in one place:
// the nine regions, the enemy roster, the gear, and the game's numbers.
// Nothing here is copied from another roguelike; every name, number and
// behaviour was written for this mountain.

export const MAP_W = 56;
export const MAP_H = 28;

export const TUNING = {
  playerHp: 30,
  sightBase: 6,
  sightLantern: 9,
  sightDark: 3,
  sightStorm: -1,
  hitChance: 0.9,
  enemyHitChance: 0.8,
  hungerEvery: 100, // turns between hunger pangs
  hungerDamage: 2,
  trapDamage: 4,
  gateDamage: 5, // crossing the cursed gate without a ward-stone
  chasmDamage: 6, // wind shoving you toward the chasm
  windEvery: 4, // turns between gusts on the Ridge (and everywhere in the storm)
  stormWindEvery: 6,
  restHealEvery: 3, // waiting heals 1 HP per this many waits
};

/** The nine regions of the pass, in the order the adventurer crosses them. */
export const REGIONS = [
  {
    name: 'Trailhead Meadows',
    blurb: 'Grass, wildflowers, and the last warm sun.',
    floor: '.',
    decor: '"',
    decorChance: 0.06,
    enemies: [['wolf', 2]],
    items: ['ration', 'ration', 'bandage'],
    windy: false, icy: false, dark: false,
  },
  {
    name: 'Pinewood',
    blurb: 'Tall pines shut out the sky. Crows watch from above.',
    floor: '.',
    decor: 'T',
    decorChance: 0.05,
    enemies: [['crow', 3], ['wolf', 1]],
    items: ['spear', 'bandage', 'torch'],
    windy: false, icy: false, dark: false,
  },
  {
    name: 'Old Shrine',
    blurb: 'A broken shrine. Someone carved the truth here.',
    floor: '.',
    decor: '#',
    decorChance: 0.02,
    enemies: [['warden', 1], ['crow', 2]],
    items: ['torch', 'smoke', 'bandage'],
    windy: false, icy: false, dark: false,
    clue: true,
  },
  {
    name: 'Scree Slope',
    blurb: 'Loose stone underfoot. The ground itself bites.',
    floor: '.',
    decor: ',',
    decorChance: 0.04,
    enemies: [['goat', 2], ['wolf', 1]],
    items: ['ember', 'pitons', 'smoke'],
    windy: false, icy: false, dark: false,
    traps: 4,
  },
  {
    name: 'Icefall',
    blurb: 'Frozen waterfalls. Every step slides.',
    floor: ',',
    decor: '*',
    decorChance: 0.03,
    enemies: [['wraith', 2], ['crow', 1]],
    items: ['lantern', 'bandage', 'ration'],
    windy: false, icy: true, dark: false,
  },
  {
    name: 'Hollow Caves',
    blurb: 'Dark as a held breath. Something rustles.',
    floor: '.',
    decor: '%',
    decorChance: 0.03,
    enemies: [['bat', 4], ['warden', 1]],
    items: ['wardstone', 'rope', 'smoke', 'ration'],
    windy: false, icy: false, dark: true,
  },
  {
    name: 'Windy Ridge',
    blurb: 'A knife-edge ridge. The wind wants you off it.',
    floor: '.',
    decor: '^',
    decorChance: 0.02,
    enemies: [['crow', 2], ['goat', 1], ['wolf', 1]],
    items: ['silverblade', 'bandage', 'torch'],
    windy: true, icy: false, dark: false,
    chasm: true,
  },
  {
    name: 'Cursed Gate',
    blurb: 'Black stone, cold as a grave. The gate tests the unwarded.',
    floor: '.',
    decor: '#',
    decorChance: 0.02,
    enemies: [['warden', 1], ['wraith', 1]],
    items: ['chainmail', 'ration', 'smoke'],
    windy: false, icy: false, dark: false,
    gate: true,
  },
  {
    name: 'The Summit',
    blurb: 'The top of the world. The mountain is listening.',
    floor: '.',
    decor: '*',
    decorChance: 0.03,
    enemies: [['wraith', 1], ['wolf', 2]],
    items: ['bandage', 'torch'],
    windy: true, icy: false, dark: false,
  },
];

/** Enemy roster. speed: 1 = every turn, 0.5 = every other turn. */
export const ENEMIES = {
  wolf: {
    glyph: 'w', name: 'Wolf', hp: 6, dmg: 2, speed: 1, armor: 0,
    color: '#c98f4e',
    desc: 'Fast, hunts in packs. A doorway makes it one-on-one; a torch routs it.',
  },
  crow: {
    glyph: 'c', name: 'Crow', hp: 4, dmg: 1, speed: 1, armor: 0, ranged: true,
    color: '#8a8fa8',
    desc: 'Pecks from two tiles away and keeps its distance. Corner it, or ignore it.',
  },
  warden: {
    glyph: 'W', name: 'Stone Warden', hp: 16, dmg: 3, speed: 0.5, armor: 1,
    color: '#b8b0a0',
    desc: 'Slow, thick-skinned, guards its post. Lure it onto a spike pit, or pierce it.',
  },
  bat: {
    glyph: 'b', name: 'Cave Bat', hp: 3, dmg: 1, speed: 1, armor: 0,
    color: '#7a6a9a',
    desc: 'Swarm the dark. A lantern keeps them at bay.',
  },
  wraith: {
    glyph: 'i', name: 'Ice Wraith', hp: 10, dmg: 2, speed: 1, armor: 0, freeze: 0.25,
    color: '#9fd8e8',
    desc: 'Slides on the ice and freezes what it touches. Fight it on solid ground.',
  },
  goat: {
    glyph: 'g', name: 'Mountain Goat', hp: 6, dmg: 2, speed: 1, armor: 0, charge: true,
    color: '#d8d0c0',
    desc: 'Charges in a straight line. Step aside and it overshoots.',
  },
  wyrm: {
    glyph: 'B', name: 'The Pale Wyrm', hp: 36, dmg: 4, speed: 1, armor: 1, regen: 2,
    color: '#e8e0f0',
    desc: 'The beast of the summit. It heals every wound — only fire holds it.',
  },
  wardenElite: {
    glyph: 'W', name: 'Relic Warden', hp: 24, dmg: 4, speed: 0.5, armor: 2,
    color: '#e8c860',
    desc: 'Ancient guardian of the relic. Its hide turns ordinary blades.',
  },
};

/** Weapons: damage, and what makes each one a decision. */
export const WEAPONS = {
  fists: { name: 'Bare hands', dmg: 3, desc: 'You start with nothing but grit.' },
  cudgel: { name: 'Cudgel', dmg: 4, desc: 'A sturdy branch. Better than fists.' },
  spear: { name: 'Hunting Spear', dmg: 5, pierce: 2, desc: 'Pierces armour — the Warden’s hide means nothing to it.' },
  silverblade: { name: 'Silvered Blade', dmg: 6, desc: 'Cold silver. The finest edge in the pass.' },
  ember: { name: 'Ember Brand', dmg: 5, fire: true, desc: 'A burning brand. Fire stops the Wyrm healing and breaks the curse.' },
};

/** Armour: flat damage reduction, minimum 1 damage taken. */
export const ARMORS = {
  none: { name: 'Travelling clothes', def: 0 },
  leather: { name: 'Leather Jerkin', def: 1, desc: 'Turns a scratch into a bruise.' },
  chainmail: { name: 'Chainmail', def: 2, desc: 'Heavy, but it turns real blows.' },
};

/** Items: consumables, tools and quest gear. */
export const ITEMS = {
  bandage: { glyph: '+', name: 'Bandage', color: '#f0f0f0', use: 'heal 8 HP', key: '1', desc: 'Press 1 to bind a wound (+8 HP).' },
  smoke: { glyph: 'o', name: 'Smoke Bomb', color: '#a0a0b0', use: 'enemies lose you (4 turns)', key: '2', desc: 'Press 2: smoke — nearby foes wander, blind, for 4 turns.' },
  torch: { glyph: '!', name: 'Torch', color: '#ffb040', use: 'wolves flee (3 turns)', key: '3', desc: 'Press 3: flame — wolves within 3 tiles flee for 3 turns.' },
  ration: { glyph: '%', name: 'Ration', color: '#d8a860', use: 'heal 6 HP, sates hunger', key: '4', desc: 'Press 4 to eat (+6 HP, hunger reset).' },
  lantern: { glyph: 'L', name: 'Lantern', color: '#ffe080', passive: true, desc: 'Light reaches far — and bats keep their distance.' },
  rope: { glyph: '~', name: 'Climbing Rope', color: '#c0a080', passive: true, desc: 'Cross the chasm on the Ridge safely.' },
  pitons: { glyph: 'x', name: 'Climbing Pitons', color: '#b0b8c0', passive: true, desc: 'Step over spike pits unharmed.' },
  wardstone: { glyph: 'O', name: 'Ward-Stone', color: '#80d0ff', passive: true, desc: 'The Cursed Gate cannot sear the warded.' },
  cudgel: { glyph: '/', name: 'Cudgel', color: '#c09060', weapon: 'cudgel', desc: 'A sturdy branch. Walk over it to take it up.' },
  spear: { glyph: '/', name: 'Hunting Spear', color: '#d8d0a0', weapon: 'spear', desc: 'Pierces armour. Walk over it to take it up.' },
  silverblade: { glyph: '/', name: 'Silvered Blade', color: '#e8e8f0', weapon: 'silverblade', desc: 'The finest edge in the pass. Walk over it to take it up.' },
  ember: { glyph: '/', name: 'Ember Brand', color: '#ff8040', weapon: 'ember', desc: 'A burning brand. Walk over it to take it up.' },
  leather: { glyph: ']', name: 'Leather Jerkin', color: '#a08050', armor: 'leather', desc: 'Walk over it to wear it.' },
  chainmail: { glyph: ']', name: 'Chainmail', color: '#b8c0d0', armor: 'chainmail', desc: 'Walk over it to wear it.' },
};

/** Quest types: one per seed. gear = the item the clue names, gearRegion = where it lies. */
export const QUESTS = {
  relic: {
    name: 'Recover the Relic',
    short: 'Recover the Storm Bell',
    target: 'Storm Bell',
    gear: 'spear',
    gearRegion: 1, // Pinewood
    gearNote: 'the Hunting Spear in the Pinewood (Region 2)',
    clue: 'The Storm Bell rests on the Summit, behind the Relic Warden. Its hide turns ordinary blades — take the Hunting Spear from the Pinewood (Region 2), or lure the Warden onto the spike pits of the Scree Slope.',
    intro: 'The Storm Bell was lost on the Summit generations ago. Bring it home.',
  },
  curse: {
    name: 'Break the Curse',
    short: 'Break the Summit Curse',
    target: 'Cursed Idol',
    gear: 'ember',
    gearRegion: 3, // Scree Slope
    gearNote: 'the Ember Brand on the Scree Slope (Region 4)',
    clue: 'The Cursed Idol on the Summit can only be burned away. Take the Ember Brand from the Scree Slope (Region 4) — stand beside the Idol and press E to set it alight.',
    intro: 'A curse sits on the Summit like a stone on a chest. Burn the Idol that holds it.',
  },
  beast: {
    name: 'Drive Out the Beast',
    short: 'Drive out the Pale Wyrm',
    target: 'The Pale Wyrm',
    gear: 'ember',
    gearRegion: 3, // Scree Slope
    gearNote: 'the Ember Brand on the Scree Slope (Region 4)',
    clue: 'The Pale Wyrm nests on the Summit and heals every wound — only fire holds it. Take the Ember Brand from the Scree Slope (Region 4), and strike it until it flees.',
    intro: 'The Pale Wyrm has claimed the Summit. Wound it until it flees — fire stops it healing.',
  },
};

export const QUEST_ORDER = ['relic', 'curse', 'beast'];
