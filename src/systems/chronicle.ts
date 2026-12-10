/**
 * The chronicle: how each faction rose and fell (a snapshot of its cities and
 * soldiers every round) and the game's key moments (added through addLog with
 * `chronicle`), shown when the game ends.
 */
import { everyArmy, armySoldiers, getFaction, type FactionId, type GameState, type HistorySnapshot } from "@/core/state.js";
import { isRebels } from "@/data/rebels.js";

/** Each faction's cities and soldiers now. The rebels and factions with nothing are left out. */
export function snapshotOf(state: GameState): HistorySnapshot {
  const cities: Record<FactionId, number> = {};
  const soldiers: Record<FactionId, number> = {};
  for (const city of Object.values(state.cities)) {
    if (!isRebels(city.owner)) cities[city.owner] = (cities[city.owner] ?? 0) + 1;
  }
  for (const army of everyArmy(state)) {
    if (!isRebels(army.owner)) soldiers[army.owner] = (soldiers[army.owner] ?? 0) + armySoldiers(army);
  }
  return { turn: state.turn, cities, soldiers };
}

/** Adds this round's snapshot to the history (replacing one already taken this turn). */
export function recordHistory(state: GameState): GameState {
  const history = state.history.filter((h) => h.turn !== state.turn);
  return { ...state, history: [...history, snapshotOf(state)] };
}

/** Whether any of these factions is played by a person. */
export function involvesPlayer(state: GameState, factions: readonly FactionId[]): boolean {
  return factions.some((id) => getFaction(state, id)?.controller === "human");
}

/**
 * Whether a city changing hands is a key moment: a key city, or one the
 * player wins or loses.
 */
export function cityChangeIsKeyMoment(state: GameState, cityId: string, factions: readonly FactionId[]): boolean {
  return state.victory.keyCities.includes(cityId) || involvesPlayer(state, factions);
}
