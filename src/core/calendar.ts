/** Turns as years: each turn is a year, from GAME_SETUP.startYear. */
import { GAME_SETUP } from "@/data/gameSetup.js";

/**
 * The year a turn falls in: negative for BC, positive for AD, never 0
 * (1 BC is followed by AD 1). Turn 1 is GAME_SETUP.startYear.
 */
export function yearOf(turn: number, startYear: number = GAME_SETUP.startYear): number {
  const year = startYear + (turn - 1);
  // Counting up from BC, the year 0 is skipped.
  return startYear < 0 && year >= 0 ? year + 1 : year;
}

/** A turn as the player sees it: turn 1 -> "218 BC", and later "AD 14". */
export function formatYear(turn: number, startYear: number = GAME_SETUP.startYear): string {
  const year = yearOf(turn, startYear);
  return year < 0 ? `${-year} BC` : `AD ${year}`;
}
