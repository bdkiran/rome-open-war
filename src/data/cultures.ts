import { TIERS, UNITS, type Tier, type UnitType } from "@/data/units.js";

/**
 * Cultures: how a faction's soldiers are equipped on the map (each has its
 * own helmet, shield and weapon on the army figure, see
 * tools/buildArmyModel.ts), and what its cities train (see ROSTERS below).
 */
export const CULTURES = ["roman", "hellenistic", "punic", "celtic", "thracian"] as const;

export type Culture = (typeof CULTURES)[number];

/** What each culture is called on screen (the start screen's faction list). */
export const CULTURE_NAMES: Record<Culture, string> = {
  roman: "Roman",
  hellenistic: "Hellenistic",
  punic: "Punic",
  celtic: "Celtic",
  thracian: "Thracian",
};

/** What each culture's soldiers carry, in a few words (for docs and tooltips). */
export const CULTURE_KITS: Record<Culture, string> = {
  roman: "Crested bronze helmet, curved rectangular shield, short sword",
  hellenistic: "Corinthian helmet with a coloured crest, round shield, long spear",
  punic: "Conical helmet, oval shield, spear",
  celtic: "Bare-headed, tall oval shield, long sword",
  thracian: "Forward-curving cap, crescent shield, curved blade",
};

/**
 * How a general's figure stands out on the map, by culture: a cloak a shade
 * darker than his colour on every one, and on his helmet a white crest across
 * it (replacing the culture's own crest) or a gold plume. A bronze cuirass
 * replaces armour in his colour where `bronze` is set, so his cloak carries the colour.
 */
export const GENERAL_LOOKS: Record<Culture, { headdress: "crest" | "plume"; bronze: boolean }> = {
  roman: { headdress: "crest", bronze: false },
  hellenistic: { headdress: "crest", bronze: true },
  punic: { headdress: "plume", bronze: false },
  celtic: { headdress: "plume", bronze: false },
  thracian: { headdress: "crest", bronze: false },
};

/** The units a culture trains: all but a general's bodyguard. */
export type RosterUnit = Exclude<UnitType, "bodyguard">;

/** What a culture calls a unit at each tier it can train. A tier with no name is one it never trains. */
export type RosterEntry = Partial<Record<Tier, string>>;

/** Militia are the same everywhere, by name too (the user's call). */
const MILITIA: RosterEntry = { 1: "Militia" };

/**
 * What each culture's cities train. Every culture has the same six units
 * with the same stats and prices; they differ in which tiers of a unit they
 * can train at all, and what they call them. A unit with only its higher
 * tiers comes late (it needs its building at that level); one with only its
 * basic tier never gets better. A city trains its owner's roster, whoever
 * founded it.
 *
 * Every level of a unit building, up to the last one worth having, must add
 * something to train: nobody should pay for a building that does nothing
 * (tests/rosters.test.ts). So cavalry, alone in the Stables, always starts
 * at basic.
 */
export const ROSTERS: Record<Culture, Record<RosterUnit, RosterEntry>> = {
  // Heavy infantry, better at every level; its horse never improve.
  roman: {
    militia: MILITIA,
    spearmen: { 2: "Triarii", 3: "Veteran triarii" },
    swordsmen: { 1: "Hastati", 2: "Principes", 3: "Veteran legionaries" },
    skirmishers: { 1: "Velites" },
    archers: { 1: "Allied archers", 2: "Auxiliary archers" },
    cavalry: { 1: "Equites" },
  },
  // Three elites at the end: the phalanx, the bow and the horse.
  hellenistic: {
    militia: MILITIA,
    spearmen: { 1: "Levy pikemen", 2: "Phalangites", 3: "Silver Shields" },
    swordsmen: { 1: "Thureophoroi", 2: "Thorakitai" },
    skirmishers: { 1: "Psiloi" },
    archers: { 2: "Toxotai", 3: "Cretan archers" },
    cavalry: { 1: "Light horse", 2: "Companions", 3: "Royal Companions" },
  },
  // Horsemen first and last: its only elites, behind infantry that needs a better Barracks for its swords.
  punic: {
    militia: MILITIA,
    spearmen: { 1: "Libyan spearmen", 2: "Sacred Band" },
    swordsmen: { 2: "Iberian swordsmen" },
    skirmishers: { 1: "Libyan javelinmen", 2: "Balearic slingers" },
    archers: { 1: "Levy archers" },
    cavalry: { 1: "Numidian riders", 2: "Punic horse", 3: "Noble horse" },
  },
  // Every unit from the first building; only its swordsmen become elite.
  celtic: {
    militia: MILITIA,
    spearmen: { 1: "Spear levy" },
    swordsmen: { 1: "Warband", 2: "Sworn swords", 3: "Champions" },
    skirmishers: { 1: "Javelin youths", 2: "Picked javelinmen" },
    archers: { 1: "Hunters" },
    cavalry: { 1: "Tribal riders", 2: "Mounted nobles" },
  },
  // Elite javelins, blades and riders; no line to hold behind them.
  thracian: {
    militia: MILITIA,
    spearmen: { 1: "Tribal spearmen" },
    swordsmen: { 2: "Falxmen", 3: "Chosen falxmen" },
    skirmishers: { 1: "Javelinmen", 2: "Peltasts", 3: "Royal peltasts" },
    archers: { 1: "Bowmen" },
    cavalry: { 1: "Light riders", 2: "Lancers", 3: "Royal riders" },
  },
};

/**
 * What mercenaries of each unit are called: famous hired soldiers of the age,
 * the same for whoever hires them and wherever.
 */
export const MERCENARY_NAMES: Record<Exclude<RosterUnit, "militia">, string> = {
  spearmen: "Hoplites",
  swordsmen: "Mamertines",
  skirmishers: "Agrianians",
  archers: "Syrian archers",
  cavalry: "Tarentine horse",
};

/** What mercenaries of a unit are called, or its plain name for one that's never for hire. */
export function mercenaryName(unit: UnitType): string {
  return unit === "militia" || unit === "bodyguard" ? UNITS[unit].name : MERCENARY_NAMES[unit];
}

/** What a regiment is called: mercenaries by their own name, the rest by their owner's culture's. */
export function regimentName(culture: Culture, regiment: { unit: UnitType; tier: Tier; mercenary?: boolean }): string {
  return regiment.mercenary ? mercenaryName(regiment.unit) : unitName(culture, regiment.unit, regiment.tier);
}

/** What a culture calls a unit at a tier it trains, or undefined if it never trains it (a bodyguard never is). */
function rosterName(culture: Culture, unit: UnitType, tier: Tier): string | undefined {
  return unit === "bodyguard" ? undefined : ROSTERS[culture][unit][tier];
}

/** Whether a culture can train a unit at a tier at all, whatever a city has built. */
export function inRoster(culture: Culture, unit: UnitType, tier: Tier): boolean {
  return rosterName(culture, unit, tier) !== undefined;
}

/** The units a culture can train to elite, for the start screen. */
export function eliteUnits(culture: Culture): UnitType[] {
  return (Object.keys(ROSTERS[culture]) as RosterUnit[]).filter((unit) => inRoster(culture, unit, 3));
}

/** "Spearmen", "Advanced spearmen" or "Elite spearmen": a unit and tier as the rules name them, whoever trains it. */
export function plainUnitName(unit: UnitType, tier: Tier): string {
  return tier === 1 ? UNITS[unit].name : `${TIERS[tier].name} ${UNITS[unit].name.toLowerCase()}`;
}

/**
 * What a culture calls a unit at a tier ("Principes"), or its plain name
 * ("Advanced swordsmen") for one outside its roster: a regiment it started
 * with or bought, or a general's bodyguard.
 */
export function unitName(culture: Culture, unit: UnitType, tier: Tier): string {
  return rosterName(culture, unit, tier) ?? plainUnitName(unit, tier);
}
