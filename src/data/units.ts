import { EXPERIENCE } from "@/data/experience.js";
import { GENERALS } from "@/data/generals.js";

/**
 * Unit types, each a set of battle stats (see systems/combat.ts for how a
 * battle is fought). Two tiers: three power units, dearer, that counter each
 * other and the cheap lines (swordsmen break spearmen, skirmishers and
 * militia; archers shoot down swordsmen, spearmen and militia; cavalry run
 * down archers and skirmishers), and two cheap counters, each poor at
 * everything but its target (spearmen stop cavalry, skirmishers stop
 * archers). The counters come from a few general stats, never
 * a bonus against one named unit: a bonus against mounted units or units on
 * foot, armor-piercing blows (worth more against heavy armor), missiles and
 * their range, shields, and the charge. Militia are large, cheap regiments of
 * poor fighters.
 */
export type UnitType = "militia" | "spearmen" | "swordsmen" | "skirmishers" | "cavalry" | "archers" | "bodyguard";

export interface UnitDef {
  name: string;
  /**
   * Movement points per turn. A plains step costs 2, rough ground 3 and
   * mountains 4 (see data/terrain.ts), so 12 points is 6 tiles of open
   * ground, 4 of forest, hills or desert, or 3 of mountains.
   */
  movement: number;
  /** Losses dealt in each melee round, over the target's armor. */
  attack: number;
  /** Divides the melee losses the unit takes. Missiles and armor-piercing blows get past it. */
  armor: number;
  /**
   * The share of its melee attack (0 to 1) that pierces armor: it strikes as
   * if the target wore only COMBAT.piercingArmor. Never worse than a plain
   * blow, and worth more the heavier the target's armor.
   */
  armorPiercing: number;
  /** Added to attack in melee against mounted units: spearmen's anti-cavalry. */
  bonusVsMounted: number;
  /** Added to attack in melee against units on foot. */
  bonusVsInfantry: number;
  /** Added to attack in the first melee round, when attacking on open ground. */
  charge: number;
  /** Losses dealt by each shot before the lines meet, over COMBAT.piercingArmor: missiles ignore armor. */
  missiles: number;
  /**
   * Rounds the unit shoots before the lines meet: archers 2, skirmishers' one
   * throw of javelins 1. The lines meet once the longest range in the battle
   * has been shot, so a battle without missile troops starts in melee.
   */
  range: number;
  /** The share of missiles (arrows and javelins) the unit's shields block. */
  shield: number;
  /** Horsemen: they close fast, so only the first round of missiles reaches them, at reduced effect. */
  mounted: boolean;
  /** Gold to train one soldier. Each soldier also costs one person from the city. */
  goldPerSoldier: number;
  /** Gold per turn to keep one soldier of this type. */
  upkeep: number;
  /**
   * Soldiers in a newly trained regiment, and the most one can hold.
   * Training always happens in whole regiments.
   */
  regimentSize: number;
  /**
   * Morale: the share of its soldiers a regiment will lose before it runs, at
   * basic tier (TIERS adds to it). Each unit on a side breaks on its own once
   * it has lost its morale's share of the soldiers it brought (less any
   * shaking from other units breaking: systems/combat.ts), so a loose mob
   * runs early and elites hold. A side that can't flee never breaks.
   */
  morale: number;
  /**
   * The building that trains it, whose level is the best tier the city can
   * train (see TIERS). Spearmen and swordsmen share the Barracks, archers and
   * skirmishers the Archery range. Militia need
   * none and come in one tier.
   */
  building: "barracks" | "archeryRange" | "stables" | null;
}

export const UNITS: Record<UnitType, UnitDef> = {
  // A basic regiment costs 99 / 180 / 189 / 160 / 216 / 216 gold and about 2.8 / 4.6 / 4.2 / 4.8 / 4.8 / 5.1 gold a turn in upkeep.
  militia: {
    name: "Militia", movement: 12, attack: 8.5, armor: 8, armorPiercing: 0, bonusVsMounted: 0, bonusVsInfantry: 0, charge: 0, missiles: 0, range: 0, shield: 0, mounted: false,
    goldPerSoldier: 0.45, upkeep: 0.01275, regimentSize: 220, morale: 0.3, building: null,
  },
  // Cheap counter to horsemen: a long two-handed spear line, shields slung (raised only in open order,
  // so arrows hurt them); poor at everything else.
  spearmen: {
    name: "Spearmen", movement: 12, attack: 21, armor: 23.5, armorPiercing: 0, bonusVsMounted: 89, bonusVsInfantry: 0, charge: 0, missiles: 0, range: 0, shield: 0.08, mounted: false,
    goldPerSoldier: 1, upkeep: 0.0255, regimentSize: 180, morale: 0.7, building: "barracks",
  },
  // Power unit, assault infantry: short swords get inside armor and break the cheap lines; no shields, so arrows hurt.
  swordsmen: {
    name: "Swordsmen", movement: 12, attack: 34, armor: 29.5, armorPiercing: 0.36, bonusVsMounted: 0, bonusVsInfantry: 0, charge: 0,
    missiles: 0, range: 0, shield: 0, mounted: false,
    goldPerSoldier: 1.35, upkeep: 0.0298828125, regimentSize: 140, morale: 0.7, building: "barracks",
  },
  // Cheap counter to archers: big shields turn arrows, one throw of javelins
  // hits shooters hard; poor at everything else.
  skirmishers: {
    name: "Skirmishers", movement: 12, attack: 12, armor: 18.5, armorPiercing: 0, bonusVsMounted: 0, bonusVsInfantry: 0, charge: 0,
    missiles: 37, range: 1, shield: 0.72, mounted: false,
    goldPerSoldier: 1, upkeep: 0.0298828125, regimentSize: 160, morale: 0.7, building: "archeryRange",
  },
  // Power unit, shooters: two rounds of arrows wear down infantry before contact; helpless once caught.
  archers: {
    name: "Archers", movement: 12, attack: 12, armor: 12, armorPiercing: 0, bonusVsMounted: 0, bonusVsInfantry: 0, charge: 0, missiles: 69.5, range: 2, shield: 0, mounted: false,
    goldPerSoldier: 1.35, upkeep: 0.0298828125, regimentSize: 160, morale: 0.7, building: "archeryRange",
  },
  // Power unit, shock and speed: a charge and a bonus against men on foot run down shooters; spears stop them.
  cavalry: {
    name: "Cavalry", movement: 16, attack: 57, armor: 20.5, armorPiercing: 0, bonusVsMounted: 0, bonusVsInfantry: 35.5, charge: 30,
    missiles: 0, range: 0, shield: 0, mounted: true,
    goldPerSoldier: 1.8, upkeep: 1.275 / 30, regimentSize: 120, morale: 0.7, building: "stables",
  },
  // A general's own riders (see data/generals.ts): never trained or hired, and
  // paid as a flat wage (GENERALS.wages) rather than per soldier.
  bodyguard: {
    name: "Bodyguard", movement: 16, attack: 80, armor: 40, armorPiercing: 0, bonusVsMounted: 0, bonusVsInfantry: 0, charge: 30, missiles: 0, range: 0, shield: 0, mounted: true,
    goldPerSoldier: 0, upkeep: 0, regimentSize: GENERALS.bodyguardSize, morale: 0.8, building: null,
  },
};

/** A regiment's quality: basic, advanced or elite. Militia are always basic. */
export type Tier = 1 | 2 | 3;

/**
 * Tiers of the line units. Better soldiers have every stat
 * multiplied by `stats`, so they deal more losses and take fewer: a regiment
 * fights like `stats` times as many basic soldiers. They cost more gold and
 * upkeep, but take no more people: elites are slightly worse per gold, much
 * better per person. `morale` is added to the unit's: elites are slower to break. A tier needs its unit's building at that level.
 */
export const TIERS: Record<Tier, { name: string; stats: number; cost: number; morale: number }> = {
  1: { name: "Basic", stats: 1, cost: 1, morale: 0 },
  2: { name: "Advanced", stats: 1.3, cost: 1.5, morale: 0.1 },
  3: { name: "Elite", stats: 1.6, cost: 2.1, morale: 0.2 },
};

/** A regiment's morale: the share of its soldiers it loses before it runs (see UnitDef.morale). */
export function morale(unit: UnitType, tier: Tier = 1): number {
  return UNITS[unit].morale + TIERS[tier].morale;
}

/** A unit's battle stats at a tier. */
export interface UnitStats {
  attack: number;
  armor: number;
  armorPiercing: number;
  bonusVsMounted: number;
  bonusVsInfantry: number;
  charge: number;
  missiles: number;
  range: number;
  shield: number;
  mounted: boolean;
}

/**
 * A unit's battle stats: its own, times the tier's multiplier, plus the flat
 * attack and armor of its experience level.
 */
export function unitStats(unit: UnitType, tier: Tier, level = 0): UnitStats {
  const def = UNITS[unit];
  const k = TIERS[tier].stats;
  return {
    attack: def.attack * k + level * EXPERIENCE.attackPerLevel,
    armor: def.armor * k + level * EXPERIENCE.armorPerLevel,
    armorPiercing: def.armorPiercing,
    bonusVsMounted: def.bonusVsMounted * k,
    bonusVsInfantry: def.bonusVsInfantry * k,
    charge: def.charge * k,
    missiles: def.missiles * k,
    range: def.range,
    shield: def.shield,
    mounted: def.mounted,
  };
}

/** "Spearmen", "Advanced spearmen" or "Elite spearmen". */
export function unitName(unit: UnitType, tier: Tier): string {
  return tier === 1 ? UNITS[unit].name : `${TIERS[tier].name} ${UNITS[unit].name.toLowerCase()}`;
}

/** Soldiers in a full regiment of a unit type. */
export function regimentSize(unit: UnitType): number {
  return UNITS[unit].regimentSize;
}

/** The units that can be trained or hired, from cheapest to most expensive. A general's bodyguard is neither. */
export const UNIT_TYPES: UnitType[] = ["militia", "spearmen", "swordsmen", "skirmishers", "archers", "cavalry"];

/** Every unit, a general's bodyguard included: for listing forces. */
export const ALL_UNITS: UnitType[] = [...UNIT_TYPES, "bodyguard"];

/** The trained line units, each with its own building: everything but militia. */
export const LINE_UNITS = UNIT_TYPES.filter((t) => UNITS[t].building !== null);

export const ARMY_RULES = {
  /** Most regiments that can stand together on one tile. */
  maxRegiments: 10,
  /** People each soldier takes from the city that trains them. */
  populationPerSoldier: 1,
  /** Training can't take a city's population below this. */
  minCityPopulation: 400,
  /** Orders a city's recruitment queue can hold (training and retraining share it). */
  recruitQueueSize: 6,
} as const;

/**
 * Mercenaries: basic regiments hired for gold by an army standing anywhere in
 * a city's territory (or in an empty city of yours), from the soldiers for
 * hire there. They join at once (but can't move until next turn) and take no
 * people. Each territory's supply drains as they're hired or topped up, and
 * slowly refills (see systems/mercenaries.ts).
 */
export const MERCENARIES = {
  /** Hiring costs this times the gold of training the same basic regiment. */
  goldMultiplier: 2,
  /** Their upkeep is this times a trained regiment's. Topping them up costs `goldMultiplier` times training's gold. */
  upkeepMultiplier: 2,
  /** Soldiers for hire in each territory when it's full: two regiments of spearmen, or three of cavalry. Militia aren't for hire. */
  supply: 440,
  /** Soldiers added back to each territory's supply every round, up to `supply`. */
  refillPerTurn: 40,
} as const;
