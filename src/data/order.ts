/**
 * Public order: how content a city's people are with its owner, as a
 * percentage from 0 to 100. It's worked out fresh from the city's situation
 * whenever it's needed (systems/order.ts): no drift, no stored value. An
 * Uneasy city pays a little less gold and grows a little slower. Under the
 * Unrest line it costs much more gold and all growth and stops training, and
 * a city that stays there riots, then revolts.
 */
import type { TaxRate } from "@/data/economy.js";

export type OrderBand = "content" | "uneasy" | "unrest";

export const ORDER = {
  /** Order before anything pushes it. A city with no trouble is Content. */
  base: 60,

  /** Change for each tax rate. */
  taxes: { low: 15, normal: 0, high: -25 } as Record<TaxRate, number>,
  /** Change in the capital. */
  capital: 10,
  /** Change right after a city is conquered, whatever its fate... */
  conquered: -30,
  /** ...fading evenly to nothing over this many turns. */
  conquestFadeTurns: 20,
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
  /** A revolt the garrison put down cows the city: so many points, fading evenly over so many turns. */
  cowed: { points: 20, fadeTurns: 10 },

  /** The lowest order of each band: Content from `content`, Unrest below `unrest`, Uneasy in between. */
  bands: { content: 60, unrest: 30 },
  /**
   * What Uneasy does to the city's gold and growth: slower growth, so high
   * taxes or a thin garrison aren't free. No gold cut: what order costs in
   * gold is the garrison's upkeep.
   */
  uneasy: { gold: 1, growth: 0.75 },
  /** What Unrest does to the city's gold and growth (training stops too). Content does nothing. */
  unrest: { gold: 0.5, growth: 0 },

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
