import {
  addLog,
  citiesOf,
  getFaction,
  type Faction,
  type FactionId,
  type GameState,
  type VictoryReason,
} from "@/core/state.js";
import { formatYear } from "@/core/calendar.js";
import { VICTORY } from "@/data/gameSetup.js";

/**
 * How a game ends. Being the last faction standing always wins. In a short
 * campaign a faction (any faction, the AI included) also wins once its rivals
 * have fallen, to anyone, and it holds VICTORY.shortCities cities at the end
 * of its turn. In a long campaign it wins by holding VICTORY.longCities
 * cities and VICTORY.keyCitiesNeeded of the scenario's key cities at the end
 * of VICTORY.holdTurns of its turns in a row. Another faction's win is
 * everyone else's defeat. There's no time limit.
 */

/** The only faction still alive, once every other has fallen. */
export function lastFactionStanding(state: GameState): Faction | null {
  const alive = state.factions.filter((f) => f.alive);
  return alive.length === 1 ? alive[0] : null;
}

/** Whether key cities can win this game: only in a long campaign, in a scenario with some. */
export function keyCitiesCount(state: GameState): boolean {
  return state.victory.preset === "long" && state.victory.keyCities.length > 0;
}

/** How many of the key cities a faction holds. */
export function keyCitiesHeld(state: GameState, factionId: FactionId): number {
  return state.victory.keyCities.filter((id) => state.cities[id]?.owner === factionId).length;
}

/** Whether a city is one of the key cities. */
export function isKeyCity(state: GameState, cityId: string): boolean {
  return state.victory.keyCities.includes(cityId);
}

/** The turn at whose end a faction that began holding a long campaign's goal on `since` wins, if it still holds it. */
export function keyCityWinTurn(since: number): number {
  return since + VICTORY.holdTurns - 1;
}

/** Whether rivals can win this game: only in a short campaign. */
export function rivalsCount(state: GameState): boolean {
  return state.victory.preset === "short";
}

/** A faction's rivals that still stand. */
export function rivalsStanding(state: GameState, factionId: FactionId): Faction[] {
  const rivals = getFaction(state, factionId)?.rivals ?? [];
  return state.factions.filter((f) => f.alive && rivals.includes(f.id));
}

/** Whether a faction has rivals and all of them have fallen, to anyone. */
export function rivalsFallen(state: GameState, factionId: FactionId): boolean {
  return (getFaction(state, factionId)?.rivals.length ?? 0) > 0 && rivalsStanding(state, factionId).length === 0;
}

/** Whether a faction holds a long campaign's goal now: enough cities, and enough of the key cities. */
function holdsLongGoal(state: GameState, factionId: FactionId): boolean {
  return keyCitiesHeld(state, factionId) >= VICTORY.keyCitiesNeeded && citiesOf(state, factionId).length >= VICTORY.longCities;
}

/** At the end of a faction's turn: how near it (or anyone) is to the campaign's goal, and whether it has won. */
export function trackVictory(state: GameState, factionId: FactionId): GameState {
  if (state.victory.winner || !getFaction(state, factionId)?.alive) return state;
  if (rivalsCount(state)) return trackRivals(state, factionId);
  return keyCitiesCount(state) ? trackKeyCities(state, factionId) : state;
}

/**
 * A short campaign, at the end of a faction's turn: once its rivals have all
 * fallen everyone is told, and from then it wins the turn it ends holding
 * enough cities.
 */
function trackRivals(state: GameState, factionId: FactionId): GameState {
  if (!rivalsFallen(state, factionId)) return state;
  const cities = citiesOf(state, factionId).length;
  if (cities >= VICTORY.shortCities) return declareWinner(state, factionId, "rivals");
  if (state.victory.rivalsDown.includes(factionId)) return state;
  const next: GameState = { ...state, victory: { ...state.victory, rivalsDown: [...state.victory.rivalsDown, factionId] } };
  const name = getFaction(state, factionId)?.name ?? factionId;
  return addLog(next, `The rivals of ${name} have fallen: victory for them once they hold ${VICTORY.shortCities} cities (${cities} now).`, {
    kind: "war",
    factions: [factionId],
    major: true,
    chronicle: true,
  });
}

/**
 * A long campaign, at the end of a faction's turn: a holder that has fallen
 * short since its count began starts again; this faction, holding the goal,
 * starts counting (and everyone is warned) or, once it has held it long
 * enough, wins.
 */
function trackKeyCities(state: GameState, factionId: FactionId): GameState {
  let next = state;
  const goal = `${VICTORY.longCities} cities and ${VICTORY.keyCitiesNeeded} key cities`;
  const holding = next.victory.holding;

  if (holding && !holdsLongGoal(next, holding.factionId)) {
    const name = getFaction(next, holding.factionId)?.name ?? "A faction";
    next = { ...next, victory: { ...next.victory, holding: null } };
    next = addLog(next, `${name} no longer holds ${goal}.`, { kind: "war", factions: [holding.factionId], major: true, chronicle: true });
  }

  if (!holdsLongGoal(next, factionId)) return next;
  const since = next.victory.holding?.factionId === factionId ? next.victory.holding.since : next.turn;
  if (next.victory.holding?.factionId !== factionId) {
    next = { ...next, victory: { ...next.victory, holding: { factionId, since } } };
    if (VICTORY.holdTurns > 1) {
      const name = getFaction(next, factionId)?.name ?? factionId;
      next = addLog(next, `${goal} in the hands of ${name}: victory for them if they still hold them after their turn in ${formatYear(keyCityWinTurn(since))}.`, {
        kind: "war",
        factions: [factionId],
        major: true,
        chronicle: true,
      });
    }
  }
  return next.turn >= keyCityWinTurn(since) ? declareWinner(next, factionId, "long") : next;
}

function declareWinner(state: GameState, factionId: FactionId, reason: VictoryReason): GameState {
  const next: GameState = { ...state, victory: { ...state.victory, holding: null, winner: { factionId, reason, turn: state.turn } } };
  const name = getFaction(state, factionId)?.name ?? factionId;
  const how =
    reason === "rivals"
      ? `its rivals fallen and ${citiesOf(state, factionId).length} cities held`
      : `holding ${VICTORY.longCities} cities and ${VICTORY.keyCitiesNeeded} key cities`;
  return addLog(next, `Victory for ${name}, ${how}.`, { kind: "war", factions: [factionId], major: true, chronicle: true });
}

/** Who has won the game, and how, if anyone has. */
export function winner(state: GameState): { faction: Faction; reason: VictoryReason } | null {
  const declared = state.victory.winner;
  const faction = declared ? getFaction(state, declared.factionId) : undefined;
  if (declared && faction) return { faction, reason: declared.reason };
  const last = lastFactionStanding(state);
  return last ? { faction: last, reason: "conquest" } : null;
}

export type Outcome =
  | { kind: "victory"; faction: Faction; reason: VictoryReason }
  /** `winner` is whoever won the game, if it's over; null if this faction simply fell. */
  | { kind: "defeat"; faction: Faction; leader: Faction | null; winner: { faction: Faction; reason: VictoryReason } | null };

/**
 * How the game has ended for one faction, if it has: victory when it has
 * won, defeat when it has fallen or another faction has won.
 */
export function outcomeFor(state: GameState, factionId: FactionId): Outcome | null {
  const faction = getFaction(state, factionId);
  if (!faction) return null;
  const won = winner(state);
  if (won?.faction.id === factionId) return { kind: "victory", faction, reason: won.reason };
  if (won) return { kind: "defeat", faction, leader: won.faction, winner: won };
  if (!faction.alive) return { kind: "defeat", faction, leader: strongest(state), winner: null };
  return null;
}

/** The living faction with the most cities. */
function strongest(state: GameState): Faction | null {
  let best: Faction | null = null;
  let bestCount = -1;
  for (const f of state.factions) {
    if (!f.alive) continue;
    const count = citiesOf(state, f.id).length;
    if (count > bestCount) {
      best = f;
      bestCount = count;
    }
  }
  return best;
}
