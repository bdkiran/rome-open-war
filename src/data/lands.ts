import type { Tier, UnitType } from "@/data/units.js";

/**
 * The lands of the map, each with its own soldiers for hire. A city's land is
 * set by the scenario and never changes, whoever holds the city: the people
 * for hire around it stay who they are.
 */
export const LAND_IDS = ["italy", "iberia", "north", "greece", "danube", "east", "africa"] as const;

export type Land = (typeof LAND_IDS)[number];

/** Mercenaries a land offers: a unit, at the tier it's listed under, and what they're called. */
export interface MercenaryTroop {
  unit: Exclude<UnitType, "militia" | "bodyguard">;
  name: string;
}

/**
 * Who is for hire in each land: one unit at each tier, three different units.
 * The elite is what the land is famous for. A name that's also in a culture's
 * roster has "Mercenary" in front.
 */
export const LANDS: Record<Land, { name: string; troops: Record<Tier, MercenaryTroop> }> = {
  italy: {
    name: "Italy and Sicily",
    troops: {
      1: { unit: "spearmen", name: "Hoplites" },
      2: { unit: "swordsmen", name: "Mamertines" },
      3: { unit: "cavalry", name: "Tarentine horse" },
    },
  },
  iberia: {
    name: "Iberia",
    troops: {
      1: { unit: "cavalry", name: "Iberian horse" },
      2: { unit: "skirmishers", name: "Mercenary Balearic slingers" },
      3: { unit: "swordsmen", name: "Celtiberians" },
    },
  },
  north: {
    name: "The north",
    troops: {
      1: { unit: "swordsmen", name: "Gallic swordsmen" },
      2: { unit: "cavalry", name: "Gallic horse" },
      3: { unit: "spearmen", name: "Gaesatae" },
    },
  },
  greece: {
    name: "Greece and Macedon",
    troops: {
      1: { unit: "spearmen", name: "Hoplites" },
      2: { unit: "skirmishers", name: "Agrianians" },
      3: { unit: "archers", name: "Mercenary Cretan archers" },
    },
  },
  danube: {
    name: "The Danube and the steppe",
    troops: {
      1: { unit: "skirmishers", name: "Triballi" },
      2: { unit: "archers", name: "Steppe archers" },
      3: { unit: "cavalry", name: "Steppe riders" },
    },
  },
  east: {
    name: "The east",
    troops: {
      1: { unit: "cavalry", name: "Cappadocian horse" },
      2: { unit: "archers", name: "Syrian archers" },
      3: { unit: "swordsmen", name: "Galatians" },
    },
  },
  africa: {
    name: "Africa and Egypt",
    troops: {
      1: { unit: "cavalry", name: "Gaetulian horse" },
      2: { unit: "archers", name: "Nubian archers" },
      3: { unit: "skirmishers", name: "Moorish javelinmen" },
    },
  },
};

/** What a land has for hire, basic first. */
export function troopsOf(land: Land): (MercenaryTroop & { tier: Tier })[] {
  return ([1, 2, 3] as const).map((tier) => ({ ...LANDS[land].troops[tier], tier }));
}
