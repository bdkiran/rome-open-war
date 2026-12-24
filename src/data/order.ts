/**
 * Public order: how content a city's people are with its owner, as a
 * percentage from 0 to 100. It's worked out fresh from the city's situation
 * whenever it's needed (systems/order.ts): no drift, no stored value.
 * Uneasy costs nothing: it's a warning. Under the Unrest line a city stops
 * growing, and one that stays there riots, then revolts.
 */
import { LEVEL_POPULATION, LEVEL_POPULATION_LIMIT } from "@/data/buildings.js";
import type { TaxRate } from "@/data/economy.js";

export type OrderBand = "content" | "uneasy" | "unrest";

export const ORDER = {
  /** Order before anything pushes it. A city with no trouble is Content. */
  base: 60,

  /**
   * Change for each tax rate. High taxes alone take a city into Unrest
   * (60 − 40 = 20), so a high-taxed city must be held by a garrison or
   * temples, and a big one by both: the garrison counts against its size.
   */
  taxes: { low: 15, normal: 0, high: -40 } as Record<TaxRate, number>,
  /** Change in the capital. */
  capital: 10,
  /** Change right after a city is conquered, whatever its fate... */
  conquered: -30,
  /** ...fading evenly to nothing over this many turns. */
  conquestFadeTurns: 20,
  /**
   * Change in every city a faction still holds when its capital falls
   * (captured, revolted or lost to a rebel general), fading evenly to nothing
   * over so many turns. A moved capital doesn't count.
   */
  capitalFell: { points: -35, fadeTurns: 10 },
  /** Change while the city is besieged. */
  siege: -15,
  /**
   * Distance from the capital: so many points per so many tiles beyond the
   * free radius, at most `max`. The capital itself pays nothing.
   */
  distance: { free: 10, tilesPerPoint: 2, max: -20 },
  /**
   * The garrison: points for each 1% of the city's people who are soldiers
   * in the army standing in it. No cap: one army per tile is the limit, so
   * the largest cities can't be held by soldiers alone.
   */
  garrisonPerPercent: 2,
  /**
   * Squalor: a city that has outgrown its level. Indexed by city level, it
   * starts at `start` people (at levels 1 and 2, what the next level needs)
   * and grows evenly to `worst` at `worstAt` (the level's limit), no further.
   * Raising the government clears it until the city fills its new level.
   * Level 3 has no limit, so its own numbers: −1 per 1,000 people past 20,000.
   * It costs people as well as order. Never enough to take a city below `start`,
   * so it can't lose the people its next level needs.
   */
  squalor: {
    start: [0, LEVEL_POPULATION[2], LEVEL_POPULATION[3], 20000],
    worstAt: [0, LEVEL_POPULATION_LIMIT[1], LEVEL_POPULATION_LIMIT[2], 40000],
    worst: [0, -10, -15, -20],
    /**
     * Share of a city's people lost each turn at its worst squalor, by tax rate,
     * from none where squalor starts. Set against growth: a crowded city levels
     * off where the two meet, and shrinks to a lower size when it's taxed high.
     */
    peopleLost: { low: 0.01, normal: 0.02, high: 0.04 } as Record<TaxRate, number>,
  },
  /** A revolt the garrison put down cows the city: so many points, fading evenly over so many turns. */
  cowed: { points: 20, fadeTurns: 10 },

  /** The lowest order of each band: Content from `content`, Unrest below `unrest`, Uneasy in between. */
  bands: { content: 60, unrest: 30 },
  /**
   * What Uneasy does to the city's gold and growth: nothing. It's a warning;
   * what order costs is the garrison that keeps a city out of Unrest.
   */
  uneasy: { gold: 1, growth: 1 },
  /**
   * What Unrest does to the city's gold and growth: it stops growing. Its
   * gold, training and building go on (the player found halved gold and no
   * training more annoying than telling); riots and revolts are the threat.
   */
  unrest: { gold: 1, growth: 0 },

  /**
   * A riot, in a city that ends a second turn in a row in Unrest: the share
   * of its people and of each garrison regiment's soldiers lost, and each
   * general's chance to fall. A city that ends a third revolts.
   */
  riot: { people: 0.05, soldiers: 0.1, generalFalls: 0.25 },
  /** Ends of turn in a row in Unrest: the riot comes on this one, the revolt on the next. */
  riotAfter: 2,
  /** Rebels: one militia regiment per so many people, at most `maxRegiments` (at least one). */
  rebels: { peoplePerRegiment: 2000, maxRegiments: 5 },
};

/** The band an order percentage puts a city in. */
export function orderBand(order: number): OrderBand {
  if (order >= ORDER.bands.content) return "content";
  if (order >= ORDER.bands.unrest) return "uneasy";
  return "unrest";
}

/** What a band does to a city's gold and growth (multipliers; Content is 1 and 1). */
export function orderBandEffect(band: OrderBand): { gold: number; growth: number } {
  return band === "unrest" ? ORDER.unrest : band === "uneasy" ? ORDER.uneasy : { gold: 1, growth: 1 };
}

/** Display names of the bands. */
export const ORDER_BAND_NAMES: Record<OrderBand, string> = { content: "Content", uneasy: "Uneasy", unrest: "Unrest" };
