import type { UnitType } from "@/data/units.js";

/** How a new game is laid out. */
export const GAME_SETUP = {
  /**
   * Every city claims the land within this many tiles when the game starts,
   * shared with a nearer city where they overlap. It never changes.
   */
  territoryRadius: 3,
  /**
   * Cities this close or closer are moved apart when the game is set up, so
   * their land doesn't overlap: 7 is two radius-3 territories side by side.
   */
  minCitySpacing: 7,
  /** The most tiles a city may be moved from its real location to keep that spacing. */
  maxCityShift: 4,
  capitalPopulation: 6000,
  cityPopulation: 3000,
  /**
   * The year of turn 1. Negative is BC; there's no year 0, so 1 BC (-1) is
   * followed by AD 1.
   */
  startYear: -218,
  /**
   * Turns in a year, one a season: a 100-turn game is 50 years, so generals
   * live through it rather than dying of old age by the dozen (the user's
   * call, docs/DECISIONS.md, "Generals earn names; they age").
   */
  turnsPerYear: 2,
  /** The seasons a year's turns fall in, in order. */
  seasons: ["summer", "winter"],
} as const;

type StartingArmy = ReadonlyArray<{ unit: UnitType; regiments: number }>;

/**
 * The armies every faction starts with, free of charge and ready to move:
 * one in its capital, and a garrison in each of its other cities. Each entry
 * is a number of full regiments of one unit type.
 */
export const STARTING_ARMIES: { capital: StartingArmy; city: StartingArmy } = {
  capital: [
    { unit: "militia", regiments: 2 },
    { unit: "archers", regiments: 1 },
    { unit: "cavalry", regiments: 1 },
  ],
  city: [
    { unit: "militia", regiments: 1 },
    { unit: "spearmen", regiments: 1 },
  ],
};

/**
 * Generals every faction starts with, riding with its capital's army (see
 * data/generals.ts): made like a general risen in battle, one trait each.
 */
export const STARTING_GENERALS = 1;

/**
 * Scouts every faction starts with, in its capital. The AI's garrisons don't
 * march out to look at cities they can't see (see attackAction in ai/ai.ts),
 * so it needs eyes from turn 1, before it has a Market to train them.
 */
export const STARTING_SCOUTS = 1;

/** How a game can be won: chosen on the start screen and kept in the game state. */
export type VictoryPreset = "short" | "long" | "conquest";

/**
 * The ways to win besides being the last faction standing, which always wins.
 * A short campaign is won by a faction whose rivals have fallen (each
 * faction's are listed by the scenario, `ScenarioFaction.rivals`) and that
 * holds enough cities; a long one by holding many cities and most of the key
 * cities (`Scenario.keyCities`) for some turns.
 */
export const VICTORY = {
  /** The start screen's choice if the player makes none. */
  defaultPreset: "short" as VictoryPreset,
  /** Short campaign: cities a faction must hold, once its rivals have fallen, at the end of its turn. */
  shortCities: 12,
  /** Long campaign: cities a faction must hold... */
  longCities: 20,
  /** ...with this many of the key cities. More than half, so only one faction can at a time. */
  keyCitiesNeeded: 4,
  /** ...at the end of this many of its turns in a row. Falling short starts the count again. */
  holdTurns: 5,
};

/** What each preset is called on the start screen, and what it means. */
export const VICTORY_PRESETS: Record<VictoryPreset, { name: string; summary: string }> = {
  short: {
    name: "Short campaign",
    summary: `See your rivals fall and hold ${VICTORY.shortCities} cities. Any faction can win this way.`,
  },
  long: {
    name: "Long campaign",
    summary: `Hold ${VICTORY.longCities} cities and ${VICTORY.keyCitiesNeeded} of the key cities for ${VICTORY.holdTurns} turns. Any faction can win this way.`,
  },
  conquest: { name: "Conquest", summary: "Be the last faction standing." },
};
