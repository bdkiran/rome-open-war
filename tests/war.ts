/** Test helpers for diplomacy: factions start at peace, so tests about fighting put them at war first. */
import { NO_RELATION, pairKey, type FactionId, type GameState } from "@/core/state.js";

/** Every pair of factions at war with each other, as in the game before diplomacy. */
export function everyoneAtWar(state: GameState): GameState {
  const relations = { ...state.relations };
  const ids = state.factions.map((f) => f.id).filter((id) => id !== "rebels");
  for (const a of ids) for (const b of ids) if (a < b) relations[pairKey(a, b)] = { ...NO_RELATION, war: true };
  return { ...state, relations };
}

/** Two factions at war with each other. */
export function atWarWith(state: GameState, a: FactionId, b: FactionId): GameState {
  return { ...state, relations: { ...state.relations, [pairKey(a, b)]: { ...NO_RELATION, ...state.relations[pairKey(a, b)], war: true, alliance: false, trade: false } } };
}
