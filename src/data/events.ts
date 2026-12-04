/**
 * Events (systems/events.ts): good and poor harvests in cities, and rebel
 * armies rising on the land. Every roll comes from the game's seed, the turn
 * and what it's about, never from a running sequence, so the same seed gives
 * the same events while the cities and turns match.
 */
import type { UnitType } from "@/data/units.js";

export const EVENTS = {
  /** No event of any kind before this turn. */
  startTurn: 5,

  /** Rolled for each city at the end of its owner's turn: a poor harvest first, then a good one. */
  harvest: {
    /** Chance of each, per city per turn. */
    chance: 0.01,
    /** A poor harvest is this many times likelier while the city is besieged (its fields are burned). A good one can't happen then. */
    besiegedPoor: 2,
    /** Share of the people gained (up to the city's capacity) or lost (never below `minPeople`). */
    people: 0.05,
    minPeople: 1000,
    /** Gold gained or lost, per level of the city's government. A poor harvest can put its owner in debt. */
    goldPerLevel: 20,
    /** Order gained or lost, fading evenly to nothing over `fadeTurns`. A new harvest replaces the last. */
    order: 10,
    fadeTurns: 4,
  },

  /** A Rebels army rising on a free land tile, rolled once a round at the end of the Rebels turn. */
  rebelArmy: {
    /** Chance a round. */
    chance: 0.03,
    /** Its regiments: `first` on `startTurn`, one more every `turnsPerRegiment`, at most `max`. Set when it rises. */
    regiments: { first: 1, turnsPerRegiment: 10, max: 6 },
    /** Its first regiment is militia; each other is rolled from these weights (basic tier only). */
    units: { militia: 40, spearmen: 25, archers: 20, cavalry: 15 } as Partial<Record<UnitType, number>>,
    /** Where it may rise: so many steps from some living faction's city, with no army on the tile or next to it. */
    distance: { min: 2, max: 6 },
    /** When its target falls to someone else, it looks for a city it can beat within so many turns' march. */
    retargetTurns: 3,
    /** The chance of winning it needs to march on a city (or keep one whose owner changed). */
    winChance: 0.5,
  },
};
