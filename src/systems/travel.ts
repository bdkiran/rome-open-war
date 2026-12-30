import type { GameContext } from "@/core/context.js";
import type { Check, Diplomat, FactionId, GameState, Scout } from "@/core/state.js";
import { DIPLOMAT } from "@/data/diplomacy.js";
import { SCOUT } from "@/data/scouts.js";
import { TERRAIN } from "@/data/terrain.js";
import type { TileId } from "@/map/topology.js";
import { foreignCityTiles, moveDiplomat, reachableDiplomatTiles } from "@/systems/diplomats.js";
import { costsTo, routeAlong, scheduleAlong } from "@/systems/pathfinding.js";
import { moveScout, reachableScoutTiles } from "@/systems/scouts.js";

/**
 * Journeys of several turns for scouts and diplomats, as marches are for
 * armies: sent off, an agent goes as far as it can at once, then on at the end
 * of each of its faction's turns until it arrives. Nothing on the way stops
 * it, since agents walk through armies.
 */

export type AgentKind = "scout" | "diplomat";

/** A scout or a diplomat, by its kind and id, if there is one. */
export function agentOf(state: GameState, kind: AgentKind, id: string): Scout | Diplomat | undefined {
  return kind === "scout" ? state.scouts[id] : state.diplomats[id];
}

/** Movement cost to `destination` from every tile it can be reached from: over any land, though a diplomat never enters a foreign city. */
function travelCosts(ctx: GameContext, state: GameState, kind: AgentKind, agent: Scout | Diplomat, destination: TileId): Map<TileId, number> {
  const blocked = kind === "diplomat" ? foreignCityTiles(state, agent.owner) : new Set<TileId>();
  // A diplomat whose city fell around him can still leave it.
  blocked.delete(agent.tile);
  if (blocked.has(destination) || !TERRAIN[state.tiles[destination]?.terrain]?.passable) return new Map();
  return costsTo(ctx, state, destination, blocked);
}

/** Whether a faction's scout or diplomat can be sent to a tile, however many turns away. */
export function canSendAgent(ctx: GameContext, state: GameState, factionId: FactionId, kind: AgentKind, id: string, destination: TileId): Check {
  const agent = agentOf(state, kind, id);
  if (!agent || agent.owner !== factionId) return { ok: false, reason: `That ${kind} isn't yours.` };
  if (destination === agent.tile) return { ok: false, reason: `The ${kind} is already there.` };
  if (kind === "diplomat" && foreignCityTiles(state, factionId).has(destination)) {
    return { ok: false, reason: "A diplomat can't enter another faction's city." };
  }
  if (!travelCosts(ctx, state, kind, agent, destination).has(agent.tile)) return { ok: false, reason: "There's no route there over land." };
  return { ok: true };
}

/** Sends a scout or diplomat to a tile: as far as it can go now, the rest over the coming turns. Call canSendAgent first. */
export function sendAgent(ctx: GameContext, state: GameState, kind: AgentKind, id: string, destination: TileId): GameState {
  const step = travelStep(ctx, state, kind, agentOf(state, kind, id)!, destination);
  const next = step ? moveAgent(ctx, state, kind, id, step) : state;
  return agentOf(next, kind, id)!.tile === destination ? next : withDestination(next, kind, id, destination);
}

/** Stops a scout's or diplomat's journey where it stands. */
export function haltAgent(state: GameState, kind: AgentKind, id: string): GameState {
  return agentOf(state, kind, id)?.destination === undefined ? state : withDestination(state, kind, id, undefined);
}

/**
 * At the end of a faction's turn, its travelling scouts and diplomats go on
 * with whatever movement they have left. A journey ends on arrival, or when
 * there's no getting closer even with a full turn's movement.
 */
export function continueTravels(ctx: GameContext, state: GameState, factionId: FactionId): GameState {
  let next = state;
  for (const kind of ["scout", "diplomat"] as const) {
    const agents: (Scout | Diplomat)[] = Object.values(kind === "scout" ? state.scouts : state.diplomats);
    for (const { id, owner, destination } of agents) {
      if (owner !== factionId || destination === undefined) continue;
      const agent = agentOf(next, kind, id)!;
      const step = travelStep(ctx, next, kind, agent, destination);
      if (step) next = sendAgent(ctx, next, kind, id, destination);
      else if (!travelStep(ctx, next, kind, { ...agent, movementLeft: fullMovement(kind) }, destination)) next = haltAgent(next, kind, id);
    }
  }
  return next;
}

/** A travelling agent's route to its destination, and the turn it reaches each tile on (0 = this one). Empty if it isn't travelling. */
export function travelRoute(ctx: GameContext, state: GameState, kind: AgentKind, agent: Scout | Diplomat): { route: TileId[]; turns: number[] } {
  if (agent.destination === undefined) return { route: [], turns: [] };
  const route = routeAlong(ctx, travelCosts(ctx, state, kind, agent, agent.destination), agent.tile, agent.destination);
  const full = fullMovement(kind);
  return { route, turns: scheduleAlong(state, route, agent.movementLeft, full, agent.movementLeft >= full) };
}

function fullMovement(kind: AgentKind): number {
  return kind === "scout" ? SCOUT.movement : DIPLOMAT.movement;
}

/** The tile in reach this turn that brings the agent closest to `destination`, if any brings it closer. */
function travelStep(ctx: GameContext, state: GameState, kind: AgentKind, agent: Scout | Diplomat, destination: TileId): TileId | null {
  const cost = travelCosts(ctx, state, kind, agent, destination);
  const reach = kind === "scout" ? reachableScoutTiles(ctx, state, agent) : reachableDiplomatTiles(ctx, state, agent);
  let best: TileId | null = null;
  let bestCost = cost.get(agent.tile) ?? Infinity;
  for (const tile of reach.keys()) {
    const c = cost.get(tile) ?? Infinity;
    if (c < bestCost) {
      best = tile;
      bestCost = c;
    }
  }
  return best;
}

function moveAgent(ctx: GameContext, state: GameState, kind: AgentKind, id: string, to: TileId): GameState {
  return kind === "scout" ? moveScout(ctx, state, id, to) : moveDiplomat(ctx, state, id, to);
}

/** The agent with its journey's end set, or the field gone without one. */
function withDestination(state: GameState, kind: AgentKind, id: string, destination: TileId | undefined): GameState {
  const { destination: _, ...agent } = agentOf(state, kind, id)!;
  const changed = destination === undefined ? agent : { ...agent, destination };
  return kind === "scout" ? { ...state, scouts: { ...state.scouts, [id]: changed } } : { ...state, diplomats: { ...state.diplomats, [id]: changed } };
}
