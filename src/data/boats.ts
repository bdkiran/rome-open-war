import { TIERS, type Tier } from "@/data/units.js";

/**
 * Boats: transports trained in a city's Port, the only way onto the sea
 * besides the fixed sea crossings. A boat is one unit in three tiers (the
 * Port's level is the best it can build); boats on one sea tile are a fleet,
 * and a fleet carries one army, whatever its size. Boats don't fight yet: a
 * fleet can't attack or be attacked (see docs/proposals/sea-battles.md for
 * what extra boats will be for).
 */
export const BOAT = {
  /** Their names by tier: one unit, three tiers. */
  names: { 1: "Barges", 2: "Transports", 3: "Galleys" } as Record<Tier, string>,
  /** Gold a boat costs at a tier, paid when it's queued: 120 at basic, times the tier's cost (as for regiments). */
  cost: (tier: Tier): number => Math.round(120 * TIERS[tier].cost),
  /** Gold a turn it costs at a tier, paid with the armies' upkeep. */
  upkeep: (tier: Tier): number => Math.round(2 * TIERS[tier].cost),
  /** End-of-turns it spends at the front of the queue before it's launched. */
  turns: 2,
  /** Sea tiles a turn by tier (each costs 1 point); a fleet sails at its slowest boat. */
  speed: { 1: 8, 2: 10, 3: 12 } as Record<Tier, number>,
  /** How far a fleet sees, as an army does. */
  sight: 3,
  /** Boats in one fleet at most. However many, a fleet carries one army. */
  maxBoats: 10,
} as const;
