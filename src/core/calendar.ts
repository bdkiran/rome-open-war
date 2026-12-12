/** Turns as seasons: GAME_SETUP.turnsPerYear turns a year, from GAME_SETUP.startYear. */
import { GAME_SETUP } from "@/data/gameSetup.js";

/**
 * The year a turn falls in: negative for BC, positive for AD, never 0
 * (1 BC is followed by AD 1). Turn 1 is GAME_SETUP.startYear.
 */
export function yearOf(turn: number, startYear: number = GAME_SETUP.startYear): number {
  const year = startYear + Math.floor((turn - 1) / GAME_SETUP.turnsPerYear);
  // Counting up from BC, the year 0 is skipped.
  return startYear < 0 && year >= 0 ? year + 1 : year;
}

/** The season a turn falls in: GAME_SETUP.seasons in turn, from the first. */
export function seasonOf(turn: number): string {
  return GAME_SETUP.seasons[(turn - 1) % GAME_SETUP.turnsPerYear];
}

/** Whole years from one turn to a later one: GAME_SETUP.turnsPerYear turns make a year. */
export function yearsBetween(from: number, to: number): number {
  return Math.floor((to - from) / GAME_SETUP.turnsPerYear);
}

/** A turn's year alone, where space is short: turn 1 -> "218 BC", and later "AD 14". */
export function formatYearOnly(turn: number, startYear: number = GAME_SETUP.startYear): string {
  const year = yearOf(turn, startYear);
  return year < 0 ? `${-year} BC` : `AD ${year}`;
}

/** A turn as the player sees it: turn 1 -> "218 BC, summer", turn 2 -> "218 BC, winter". */
export function formatYear(turn: number, startYear: number = GAME_SETUP.startYear): string {
  return `${formatYearOnly(turn, startYear)}, ${seasonOf(turn)}`;
}
