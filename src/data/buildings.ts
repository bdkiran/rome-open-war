/**
 * City buildings. The government building is the city's level (1 to 3): other
 * buildings can be built up to that level, and advancing it needs people.
 */
export type BuildingType =
  | "government"
  | "barracks"
  | "archeryRange"
  | "stables"
  | "walls"
  | "farms"
  | "market"
  | "mine"
  | "port"
  | "roads"
  | "temple";

export interface BuildingLevel {
  name: string;
  /** Gold, paid when construction starts. */
  cost: number;
  /** Turns of work to finish. */
  turns: number;
  /** The city level it needs, if not the same as this building level. */
  cityLevel?: number;
}

export interface BuildingDef {
  name: string;
  /** What the building does, for the city panel. */
  purpose: string;
  /** Levels 1 to 3, in order. */
  levels: readonly BuildingLevel[];
}

export const MAX_CITY_LEVEL = 3;

/** Buildings a city's construction queue can hold. */
export const CONSTRUCTION_QUEUE_SIZE = 5;

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  government: {
    name: "Government",
    purpose: "Advances the city: raises how many people it can hold, and unlocks the next level of every building.",
    levels: [
      { name: "Council hall", cost: 0, turns: 0 },
      { name: "Forum", cost: 1000, turns: 4 },
      { name: "Senate", cost: 2400, turns: 6 },
    ],
  },
  barracks: {
    name: "Barracks",
    purpose: "Trains spearmen and swordsmen: basic, then advanced, then elite.",
    levels: [
      { name: "Barracks", cost: 360, turns: 2 },
      { name: "Drill ground", cost: 700, turns: 3 },
      { name: "Legion camp", cost: 1100, turns: 4 },
    ],
  },
  archeryRange: {
    name: "Archery range",
    purpose: "Trains archers and skirmishers: basic, then advanced, then elite.",
    levels: [
      { name: "Archery range", cost: 360, turns: 2 },
      { name: "Bowyers' yard", cost: 700, turns: 3 },
      { name: "Marksmen's school", cost: 1100, turns: 4 },
    ],
  },
  stables: {
    name: "Stables",
    purpose: "Trains cavalry: basic, then advanced, then elite.",
    levels: [
      { name: "Stables", cost: 450, turns: 2 },
      { name: "Horse farm", cost: 800, turns: 3 },
      { name: "Riding school", cost: 1300, turns: 4 },
    ],
  },
  walls: {
    name: "Walls",
    purpose: "Strengthen the garrison when the city is attacked.",
    levels: [
      { name: "Palisade", cost: 360, turns: 2 },
      { name: "Stone walls", cost: 800, turns: 3 },
      { name: "Great walls", cost: 1400, turns: 4 },
    ],
  },
  farms: {
    name: "Farms",
    purpose: "Faster population growth, and gold from every plains tile in the city's land.",
    levels: [
      { name: "Fields", cost: 260, turns: 2 },
      { name: "Farmsteads", cost: 600, turns: 3 },
      { name: "Estates", cost: 1100, turns: 4 },
    ],
  },
  market: {
    name: "Market",
    purpose: "Much more gold from the city's trade. Lets it train scouts.",
    levels: [
      { name: "Market square", cost: 260, turns: 2 },
      { name: "Trade hall", cost: 600, turns: 3 },
      { name: "Great market", cost: 1000, turns: 4 },
    ],
  },
  mine: {
    name: "Mine",
    purpose: "Gold from every hills and mountain tile in the city's land. Needs hills or mountains to dig.",
    levels: [
      { name: "Quarry", cost: 340, turns: 2 },
      { name: "Mine", cost: 800, turns: 3 },
      { name: "Deep mines", cost: 1400, turns: 4 },
    ],
  },
  port: {
    name: "Port",
    purpose: "Boats to carry an army over the sea (its level is their best tier), trade by sea with your other ports in range, a little gold from fishing, and faster growth the more of the city's reach is sea. Needs sea.",
    levels: [
      { name: "Jetty", cost: 260, turns: 2 },
      { name: "Harbour", cost: 500, turns: 3 },
      { name: "Great harbour", cost: 900, turns: 4 },
    ],
  },
  roads: {
    name: "Roads",
    purpose: "Builds the city's half of the roads to its bordering cities: faster movement on them for every army, and trade with your cities at the other end that have roads.",
    levels: [
      { name: "Tracks", cost: 260, turns: 2 },
      { name: "Roads", cost: 600, turns: 3 },
      { name: "Paved roads", cost: 1000, turns: 4 },
    ],
  },
  temple: {
    name: "Temple",
    purpose: "Calms the city: +5 / +10 / +15 order. No upkeep.",
    levels: [
      { name: "Shrine", cost: 300, turns: 2 },
      { name: "Temple", cost: 700, turns: 3 },
      { name: "Great temple", cost: 1200, turns: 4 },
    ],
  },
};

/** The order buildings are shown in. */
export const BUILDING_ORDER: readonly BuildingType[] = [
  "government",
  "barracks",
  "archeryRange",
  "stables",
  "walls",
  "temple",
  "farms",
  "market",
  "mine",
  "port",
  "roads",
];

/**
 * The most people a city can hold at each level (index = level), whatever
 * its land supports: it can't grow past this until its government is raised.
 * At the top level only the land limits it. Each limit is above the
 * population the next level needs, so a city can always grow enough to
 * advance.
 */
export const LEVEL_POPULATION_LIMIT = [0, 8000, 20000, Infinity] as const;

/** People a city needs before its government can be raised to each level (index = level). */
export const LEVEL_POPULATION = [0, 0, 6000, 15000] as const;

/** What each building level adds (index = level; 0 = not built). */
export const BUILDING_EFFECTS = {
  /** Extra defense for the city's garrison, added to the city and terrain bonuses. */
  wallsDefense: [0, 0.15, 0.3, 0.5],
  /** Extra population growth. */
  farmsGrowth: [0, 0.25, 0.5, 0.75],
  /** Gold per hills or mountain tile in the city's territory, before taxes. */
  mineGoldPerTile: [0, 1, 2, 3],
  /** Hills and mountain tiles a city needs to build a mine: with fewer, it would take too long to repay. */
  mineMinTiles: 5,
  /** Gold per plains tile in the city's territory, before taxes. */
  farmsGoldPerPlainsTile: [0, 0.5, 1, 1.5],
  /**
   * Gold per fishing ground (sea within the city's reach) from its port's
   * catch, before taxes: a small trickle for the early game. Ports are mainly
   * for trade.
   */
  portGoldPerFishingGround: [0, 0.2, 0.4, 0.6],
  /** Extra population growth from a port, scaled by the share of the city's reach that is sea. */
  portGrowth: [0, 0.3, 0.6, 0.9],
  /** Public order from a temple. */
  templeOrder: [0, 5, 10, 15],
} as const;
