import type { Culture } from "@/data/cultures.js";

/**
 * Generals: named commanders who ride with an army in a bodyguard regiment of
 * their own (UNITS.bodyguard in data/units.ts). An army without one gains one
 * by winning a battle that counts; he has three stats (Command, Authority,
 * Loyalty), learns traits or raises a stat by winning more, and may die
 * in battle by chance, or when his bodyguard is cut down. See systems/generals.ts.
 */
export type GeneralTrait =
  | "swift" | "besieger" | "wary" | "scarred"
  // From deeds (DEED_TRAITS), and Old from age: each a one-time change to his stats.
  | "renowned" | "veteran" | "timid" | "butcher" | "just" | "idle" | "ambitious" | "honoured" | "resentful" | "old"
  // From the event deck (data/generalEvents.ts).
  | EventTrait;

/** The traits event cards give (data/generalEvents.ts), each a one-time change to his stats (GENERALS.eventTraits). */
export type EventTrait = "drunkard" | "pious" | "popular" | "corrupt" | "learned";

/** The traits a general earns from what he does (see GENERALS.deeds), each a one-time change to his stats. */
export type DeedTrait = "renowned" | "veteran" | "timid" | "butcher" | "just" | "idle" | "ambitious" | "honoured" | "resentful";

/** The traits a general can learn from a hard win (Scarred comes only from a wound). */
export const GENERAL_TRAITS: readonly GeneralTrait[] = ["swift", "besieger", "wary"];

/** A general's three stats (0 to GENERALS.statCap), on his card. */
export type GeneralStat = "command" | "authority" | "loyalty";

export const GENERALS = {
  /** Riders in a full bodyguard, the most it can hold. */
  bodyguardSize: 60,
  /** Riders a bodyguard gets back at the start of each of its owner's turns, free, while in its own territory. */
  bodyguardRefill: 6,
  /** Gold a turn to keep a general and his bodyguard, whatever its strength. */
  wages: 6,
  /** The most generals a faction can have, for each city it holds. */
  perCity: 1,
  /**
   * Chance that a winning army without a general gains one in an even fight,
   * while every general slot its faction has is free. It's scaled by the
   * share of slots still free, then by the odds (see grantChance in
   * systems/generals.ts): beating a weaker enemy gives `grantFloor` of it up
   * to all of it, and winning against the odds climbs to a certainty.
   */
  grantChance: 0.7,
  /** The share of the grant chance even a win over a much weaker enemy earns. */
  grantFloor: 0.5,
  /**
   * A beaten enemy weaker than this share of the winners' strength earns
   * nothing: stragglers don't make generals. Above 0.1, since battle strengths
   * are capped at ten to one.
   */
  minFoe: 0.15,
  /** Winning against an enemy this many times your strength makes a general for certain (while a slot is free). */
  underdogFullAt: 1.5,
  /**
   * Chance that a general learns a trait he doesn't have when his side wins,
   * by how hard the win was: the first bracket whose `odds` (the beaten
   * side's strength as a share of the winners') the battle reached. Beating
   * stragglers under `minFoe` teaches nothing.
   */
  traitChances: [
    { odds: 0.8, chance: 0.5 },
    { odds: 0.5, chance: 0.25 },
    { odds: 0.25, chance: 0.1 },
    { odds: 0.15, chance: 0.05 },
  ],
  /**
   * Chance, each round he's on the line, that a general falls in the battle,
   * his bodyguard with him: about 5% over a battle of usual length. He also
   * dies if his bodyguard is cut down.
   */
  fallPerRound: 0.0098,
  /**
   * Added to the morale of every unit on his side while a general is on the
   * line: `moraleBase` plus `moralePerCommand` for each point of his Command
   * (the best general's on the line; several don't add up). The median new
   * general (Command 2) gives 0.1, as every general did before stats.
   */
  moraleBase: 0.09,
  moralePerCommand: 0.005,
  /** Taken off the morale of every unit still fighting on his side when a general falls. */
  deathShock: 0.25,
  /**
   * Times a general can be struck down in battle (the per-round roll): each
   * but the last only wounds him, and he's carried off the field with his
   * bodyguard, riders kept; the last kills him. Wounds never heal.
   */
  hitPoints: 2,
  /**
   * Riders a general gets away with when the pursuit would cut his bodyguard
   * down and he has a hit point to spare: the rout wounds him instead, as a
   * blow in battle does.
   */
  routEscapeRiders: 10,
  /** The most any stat reaches. */
  statCap: 10,
  /** What a new general rolls for each stat, both ends included. */
  newStats: { command: [1, 3], authority: [1, 3], loyalty: [5, 8] } as Record<GeneralStat, readonly [number, number]>,
  /**
   * Command: per point, his side's melee blows deal this much more, and it
   * takes this much less when defending. At 10 he's worth what Fierce and
   * Stubborn together were (15% each); the median new general's 2 is worth
   * about what the average general's traits were.
   */
  meleePerCommand: 0.015,
  defencePerCommand: 0.015,
  /** Authority: points of order per point in a city of his faction his army stands in. */
  orderPerAuthority: 1,
  /** Authority: his regiments gain an extra experience point from a battle for every this many points (Drillmaster gave 1). */
  authorityPerDrill: 5,
  /** Scarred, the first time he's wounded: his Command and Authority change by this much. */
  scarred: { command: -1, authority: 1 } as Partial<Record<GeneralStat, number>>,
  /** Swift: movement points added to each of his army's regiments every turn, never above `swiftCap`. */
  swift: 3,
  swiftCap: 16,
  /** Besieger: when his army storms a city, the walls' bonus is this much lower (never below 0). */
  besieger: 0.15,
  /** Wary: his beaten army loses this share of the usual losses while it flees. */
  wary: 0.6,
  /**
   * Traits from deeds: what each takes, its chance when it does, and the
   * one-time change to his stats. A general earns each at most once.
   * - renowned: a win over a beaten side at least `atOdds` times the winners' strength;
   * - veteran: his `wins`-th win;
   * - timid: his `flights`-th flight (his army routed, or withdrew from an attack);
   * - butcher: his army took a city its faction enslaved or exterminated;
   * - just: his army took a city its faction occupied;
   * - idle: `turns` turns in a row in a city of his faction, without a battle;
   * - ambitious: `turns` turns in a row outside his faction's land, with `wins` wins in that time;
   * - honoured: he held a triumph (GENERALS.triumph);
   * - resentful: `turns` turns in a row in an army led by a younger general (passed over).
   */
  deeds: {
    renowned: { atOdds: 1.2, chance: 0.5, change: { command: 1, authority: 1 } },
    veteran: { wins: 5, chance: 1, change: { command: 1 } },
    timid: { flights: 3, chance: 1, change: { command: -2 } },
    butcher: { chance: 0.5, change: { command: 1, authority: -2 } },
    just: { chance: 0.25, change: { authority: 1 } },
    idle: { turns: 30, chance: 1, change: { command: -1 } },
    ambitious: { turns: 5, wins: 2, chance: 1, change: { loyalty: -2, authority: 1 } },
    honoured: { chance: 1, change: { loyalty: 2 } },
    resentful: { turns: 6, chance: 1, change: { loyalty: -1 } },
  },
  /**
   * A triumph: at the end of his owner's turn, a general whose army stands in
   * its capital, with a win to his name and at least `minTraits` traits, holds
   * one, once in his life. He's Honoured, and every city of his faction gains
   * `order`, fading over `fadeTurns` turns (systems/generals.ts, holdTriumphs).
   */
  triumph: { minTraits: 2, order: 10, fadeTurns: 8 },
  /**
   * Rebellion: at the end of his owner's turn, a general leading an army with
   * Loyalty under `disloyalAt` may take it over to the Rebels, and the city
   * it stands in if it's his faction's. His chance a turn: `perPoint` for each
   * point of Loyalty under disloyalAt, raised by `perAuthority` for each point
   * of Authority and by 1/`farTiles` for each tile from his capital
   * (systems/generals.ts, rebellionChance). Rare by design: a few a game.
   */
  rebellion: { disloyalAt: 6, perPoint: 0.01, perAuthority: 0.1, farTiles: 20 },
  /** A new general's age, both ends included (he ages a year every GAME_SETUP.turnsPerYear turns). */
  newAge: [25, 40] as readonly [number, number],
  /** From this age he's Old (`old`: his stats change once) and may die of old age each turn. */
  oldAge: 55,
  old: { command: -1, authority: 1 } as Partial<Record<GeneralStat, number>>,
  /**
   * His chance of dying of old age at the start of each of his owner's turns:
   * `base` at oldAge, `perYear` more for each year past it. Families keep
   * factions' generals from thinning out (`family`; docs/DECISIONS.md,
   * "Generals earn names; they age").
   */
  oldAgeDeath: { base: 0.04, perYear: 0.02 },
  /**
   * A young man of a faction's family comes of age as a general: at the start
   * of each of its turns while it has a general's place free, with `chance`,
   * at an age in `age`. He joins the army in its capital (systems/generals.ts,
   * familyComesOfAge). A faction raises generals otherwise only from wins.
   */
  family: { chance: 0.05, age: [18, 25] as readonly [number, number] },
  /** What each trait from the event deck does to his stats, once (undone if a card takes it away). */
  eventTraits: {
    drunkard: { command: -1 },
    pious: { authority: 1 },
    popular: { authority: 1, loyalty: -1 },
    corrupt: { loyalty: -1 },
    learned: { command: 1 },
  } as Record<EventTrait, Partial<Record<GeneralStat, number>>>,
} as const;

/** Each trait's name, and what it does in a few words (for the army card's tooltips). */
export const TRAIT_INFO: Record<GeneralTrait, { name: string; effect: string }> = {
  swift: { name: "Swift", effect: `His army moves ${GENERALS.swift} points further a turn (at most ${GENERALS.swiftCap}).` },
  besieger: { name: "Besieger", effect: `Walls count ${pct(GENERALS.besieger)} less when his army storms a city.` },
  wary: { name: "Wary", effect: `His army loses ${pct(1 - GENERALS.wary)} fewer men when it flees.` },
  scarred: { name: "Scarred", effect: "Wounded in battle: 1 less Command, 1 more Authority." },
  renowned: { name: "Renowned", effect: `Won against the odds: ${change(GENERALS.deeds.renowned.change)}.` },
  veteran: { name: "Veteran", effect: `${GENERALS.deeds.veteran.wins} victories: ${change(GENERALS.deeds.veteran.change)}.` },
  timid: { name: "Timid", effect: `Fled ${GENERALS.deeds.timid.flights} times: ${change(GENERALS.deeds.timid.change)}.` },
  butcher: { name: "Butcher", effect: `Enslaved or slaughtered a city: ${change(GENERALS.deeds.butcher.change)}.` },
  just: { name: "Just", effect: `Spared a city he took: ${change(GENERALS.deeds.just.change)}.` },
  idle: { name: "Idle", effect: `${GENERALS.deeds.idle.turns} turns idle in a city: ${change(GENERALS.deeds.idle.change)}.` },
  ambitious: { name: "Ambitious", effect: `Long away, winning: ${change(GENERALS.deeds.ambitious.change)}.` },
  honoured: { name: "Honoured", effect: `Held a triumph: ${change(GENERALS.deeds.honoured.change)}.` },
  resentful: { name: "Resentful", effect: `Passed over for a younger man: ${change(GENERALS.deeds.resentful.change)}.` },
  drunkard: { name: "Drunkard", effect: `Fond of wine: ${change(GENERALS.eventTraits.drunkard)}.` },
  pious: { name: "Pious", effect: `Keeps the gods: ${change(GENERALS.eventTraits.pious)}.` },
  popular: { name: "Popular", effect: `His soldiers' darling: ${change(GENERALS.eventTraits.popular)}.` },
  corrupt: { name: "Corrupt", effect: `Dips into the pay chest: ${change(GENERALS.eventTraits.corrupt)}.` },
  learned: { name: "Learned", effect: `Has studied the great campaigns: ${change(GENERALS.eventTraits.learned)}.` },
  old: { name: "Old", effect: `Past ${GENERALS.oldAge}: ${change(GENERALS.old)}; may die of old age any year.` },
};

/** "+1 Command, −2 Authority". */
export function change(by: Partial<Record<GeneralStat, number>>): string {
  const names: Record<GeneralStat, string> = { command: "Command", authority: "Authority", loyalty: "Loyalty" };
  return (Object.keys(names) as GeneralStat[]).filter((k) => by[k]).map((k) => `${by[k]! > 0 ? "+" : "−"}${Math.abs(by[k]!)} ${names[k]}`).join(", ");
}

function pct(share: number): string {
  return `${Math.round(share * 100)}%`;
}

/** Names a new general is picked from, by his faction's culture. */
export const GENERAL_NAMES: Record<Culture, readonly string[]> = {
  roman: [
    "Marcellus", "Fabius", "Scipio", "Paullus", "Flaminius", "Varro", "Sempronius", "Fulvius", "Claudius",
    "Cornelius", "Valerius", "Manlius", "Aemilius", "Postumius", "Atilius", "Minucius", "Junius", "Livius",
  ],
  hellenistic: [
    "Philopoemen", "Antigonus", "Demetrius", "Ptolemy", "Seleucus", "Lysimachus", "Cleomenes", "Aratus",
    "Nicanor", "Theodotus", "Molon", "Achaeus", "Xenon", "Perseus", "Leonnatus", "Pyrrhus", "Eumenes", "Nearchus",
  ],
  punic: [
    "Hanno", "Hasdrubal", "Mago", "Himilco", "Bomilcar", "Hamilcar", "Maharbal", "Gisco", "Carthalo",
    "Adherbal", "Syphax", "Masinissa", "Bostar", "Hampsicora", "Juba", "Gala", "Mathos", "Hiempsal",
  ],
  celtic: [
    "Brennus", "Vercassivellaunus", "Indibilis", "Mandonius", "Britomarus", "Aneroestes", "Concolitanus",
    "Ducarius", "Boiorix", "Viridomarus", "Allucius", "Istolatios", "Caturix", "Teutobod", "Ariovistus",
    "Cassivellaunus", "Comontorius", "Litavicus",
  ],
  thracian: [
    "Seuthes", "Cotys", "Teres", "Sitalces", "Rhoemetalces", "Dromichaetes", "Burebista", "Oroles", "Rubobostes",
    "Scilurus", "Ateas", "Palacus", "Abrupolis", "Amadocus", "Kersebleptes", "Zalmodegikos", "Medocus", "Bithys",
  ],
};

/** A faction's ruling family: young men who come of age as generals take these names first. */
export interface FactionFamily {
  /** How the log places each of them: "of the Barcid house", "son of Aratus". */
  kin: string;
  members: string[];
}
