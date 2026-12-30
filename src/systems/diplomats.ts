import type { GameContext } from "@/core/context.js";
import { addLog, getFaction, type Check, type Diplomat, type DiplomatId, type FactionId, type GameState } from "@/core/state.js";
import { DIPLOMAT } from "@/data/diplomacy.js";
import type { TileId } from "@/map/topology.js";
import { reachableAgentTiles } from "@/systems/scouts.js";

/** A faction's diplomats. */
export function diplomatsOf(state: GameState, factionId: FactionId): Diplomat[] {
  return Object.values(state.diplomats).filter((d) => d.owner === factionId);
}

/** A faction's diplomat on a tile, if any: it can have at most one on each. */
export function diplomatAt(state: GameState, tile: TileId, factionId: FactionId): Diplomat | undefined {
  return Object.values(state.diplomats).find((d) => d.tile === tile && d.owner === factionId);
}

/**
 * The tiles a diplomat can reach this turn, with the movement it would have
 * left. Like a scout, it goes anywhere on land and through armies, but never
 * into another faction's city, and can't stop where another of its faction's
 * diplomats stands.
 */
export function reachableDiplomatTiles(ctx: GameContext, state: GameState, diplomat: Diplomat): Map<TileId, number> {
  const taken = diplomatsOf(state, diplomat.owner).map((d) => d.tile);
  return reachableAgentTiles(ctx, state, diplomat.tile, diplomat.movementLeft, taken, foreignCityTiles(state, diplomat.owner));
}

/** The tiles of other factions' cities, which a faction's diplomats never enter. */
export function foreignCityTiles(state: GameState, factionId: FactionId): Set<TileId> {
  return new Set(Object.values(state.cities).filter((c) => c.owner !== factionId).map((c) => c.tile));
}

/** Whether a faction's diplomat can move to a tile now. */
export function canMoveDiplomat(ctx: GameContext, state: GameState, factionId: FactionId, diplomatId: DiplomatId, to: TileId): Check {
  const diplomat = state.diplomats[diplomatId];
  if (!diplomat || diplomat.owner !== factionId) return { ok: false, reason: "That diplomat isn't yours." };
  if (!reachableDiplomatTiles(ctx, state, diplomat).has(to)) return { ok: false, reason: "The diplomat can't reach that tile this turn." };
  return { ok: true };
}

/** Moves a diplomat, ending any longer journey he was on. Call canMoveDiplomat first. */
export function moveDiplomat(ctx: GameContext, state: GameState, diplomatId: DiplomatId, to: TileId): GameState {
  const diplomat = state.diplomats[diplomatId];
  const movementLeft = reachableDiplomatTiles(ctx, state, diplomat).get(to)!;
  const { destination: _, ...rest } = diplomat;
  return { ...state, diplomats: { ...state.diplomats, [diplomatId]: { ...rest, tile: to, movementLeft } } };
}

/**
 * Sends a diplomat home for good, ending its upkeep. No refund. In its own
 * territory he joins the people of the city whose land he stands in.
 */
export function dismissDiplomat(state: GameState, diplomatId: DiplomatId): GameState {
  const { [diplomatId]: gone, ...diplomats } = state.diplomats;
  const claim = state.territory[gone.tile];
  const home = claim?.owner === gone.owner ? state.cities[claim.cityId] : undefined;
  const cities = home ? { ...state.cities, [home.id]: { ...home, population: home.population + DIPLOMAT.people } } : state.cities;
  return addLog({ ...state, diplomats, cities }, `${getFaction(state, gone.owner)?.shortName ?? "A faction"} dismissed a diplomat.`, {
    kind: "recruitment",
    factions: [gone.owner],
  });
}
