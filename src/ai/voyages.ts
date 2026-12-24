import type { Action } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { cityAt, citiesOf, getFaction, type Army, type City, type FactionId, type Fleet, type GameState } from "@/core/state.js";
import { AI } from "@/data/ai.js";
import { BOAT } from "@/data/boats.js";
import { TERRAIN } from "@/data/terrain.js";
import { UNITS, type Tier } from "@/data/units.js";
import type { TileId } from "@/map/topology.js";
import { frontFor, type Assessment } from "@/ai/assess.js";
import { factionUpkeep } from "@/systems/armies.js";
import { canBoard, canLand, canMoveFleet, fleetAt, fleetSpeed, fleetsOf, landingTiles, reachableSeaTiles } from "@/systems/boats.js";
import { factionIncome } from "@/systems/cities.js";
import { costToTarget } from "@/systems/pathfinding.js";
import { canTrainBoat } from "@/systems/recruitment.js";

/**
 * The AI at sea (boats, step 1: the sea crossings are still there, so nearly
 * every target can be reached by land). A field army sails when landing
 * beside its target is at least AI.voyageGain turns quicker than marching:
 * it boards an empty fleet of its own next to it, the fleet sails for the
 * target's shore, and the army lands beside the target and lays siege the
 * turn after. A fleet is sent to an army that wants one; with none to send,
 * the nearest port builds a boat out of spare income. Plans come from the
 * fogged view, and every order is checked against the real state.
 */

const isWater = (state: GameState, tile: TileId) => state.tiles[tile].terrain === "water";

/** Sea steps to a target city's shore (the sea next to the land beside it), cached per map: the sea never changes. */
const shoreCache = new Map<string, Map<TileId, number>>();

/** Sea steps from every sea tile to a sea tile next to land beside `target` (fleets aside). */
function seaStepsTo(ctx: GameContext, state: GameState, target: TileId): Map<TileId, number> {
  const key = `${state.mapSeed}|${target}`;
  const cached = shoreCache.get(key);
  if (cached) return cached;
  const steps = new Map<TileId, number>();
  let frontier: TileId[] = [];
  for (const beside of ctx.topology.neighbors(target)) {
    if (isWater(state, beside) || !TERRAIN[state.tiles[beside].terrain].passable) continue;
    for (const sea of ctx.topology.neighbors(beside)) {
      if (isWater(state, sea) && !steps.has(sea)) {
        steps.set(sea, 0);
        frontier.push(sea);
      }
    }
  }
  for (let d = 1; frontier.length > 0; d++) {
    const next: TileId[] = [];
    for (const tile of frontier) {
      for (const n of ctx.topology.neighbors(tile)) {
        if (!isWater(state, n) || steps.has(n)) continue;
        steps.set(n, d);
        next.push(n);
      }
    }
    frontier = next;
  }
  shoreCache.set(key, steps);
  return steps;
}

/** Turns an army needs to march next to `target`, by its slowest regiment (Infinity with no way by land). */
function marchTurns(ctx: GameContext, seen: GameState, army: Army, target: TileId): number {
  const cost = costToTarget(ctx, seen, target, army.owner).get(army.tile);
  if (cost === undefined) return Infinity;
  const pace = Math.min(...army.regiments.map((r) => UNITS[r.unit].movement));
  return Math.ceil(Math.max(0, cost - 1) / pace);
}

/** Turns a voyage from a sea tile takes, landing included, for a fleet of this speed. */
function sailTurns(steps: number, speed: number): number {
  return Math.ceil(steps / speed) + 1;
}

/** A field army big enough to campaign, whole and able to move. */
function campaigner(army: Army): boolean {
  return army.regiments.length >= AI.minLaunchRegiments && army.regiments.every((r) => r.movementLeft > 0 && !r.pinned);
}

/**
 * Where a field army would board for its target, if sailing beats marching
 * by AI.voyageGain turns: the sea tile next to it nearest the target's shore,
 * and how many sea steps that is. Basic speed is assumed, as any fleet will do.
 */
function wantedEmbarkation(ctx: GameContext, seen: GameState, army: Army, target: City): { sea: TileId; steps: number } | null {
  const steps = seaStepsTo(ctx, seen, target.tile);
  let best: { sea: TileId; steps: number } | null = null;
  for (const sea of ctx.topology.neighbors(army.tile)) {
    const d = steps.get(sea);
    if (d !== undefined && (!best || d < best.steps)) best = { sea, steps: d };
  }
  if (!best) return null;
  const march = marchTurns(ctx, seen, army, target.tile);
  return sailTurns(best.steps, BOAT.speed[1]) + AI.voyageGain <= march ? best : null;
}

/** An empty fleet of ours, and the sea steps (as the crow flies) from it to a tile. */
function nearestEmptyFleet(ctx: GameContext, state: GameState, factionId: FactionId, to: TileId): Fleet | null {
  let best: Fleet | null = null;
  let bestD = Infinity;
  for (const fleet of fleetsOf(state, factionId)) {
    if (fleet.cargo) continue;
    const d = ctx.topology.distance(fleet.tile, to);
    if (d < bestD) {
      best = fleet;
      bestD = d;
    }
  }
  return best;
}

/** The reachable sea tile with the fewest steps left in `steps`, if it beats where the fleet is. */
function sailToward(ctx: GameContext, real: GameState, fleet: Fleet, steps: (tile: TileId) => number): TileId | null {
  let best: TileId | null = null;
  let bestD = steps(fleet.tile);
  for (const tile of reachableSeaTiles(ctx, real, fleet).keys()) {
    if (fleetAt(real, tile)) continue;
    const d = steps(tile);
    if (d < bestD) {
      best = tile;
      bestD = d;
    }
  }
  return best;
}

/** Breadth-first sea steps from one sea tile to every other (fleets aside). */
function seaStepsFrom(ctx: GameContext, state: GameState, from: TileId): Map<TileId, number> {
  const steps = new Map<TileId, number>([[from, 0]]);
  let frontier = [from];
  for (let d = 1; frontier.length > 0; d++) {
    const next: TileId[] = [];
    for (const tile of frontier) {
      for (const n of ctx.topology.neighbors(tile)) {
        if (!isWater(state, n) || steps.has(n)) continue;
        steps.set(n, d);
        next.push(n);
      }
    }
    frontier = next;
  }
  return steps;
}

/**
 * The AI's next order at sea, if any, in this order: an army aboard lands
 * beside its target (or, with no target, anywhere it can); a fleet carrying
 * an army sails for the target's shore; a field army boards an empty fleet
 * next to it when sailing is quicker; an empty fleet sails to such an army.
 */
export function voyageAction(ctx: GameContext, real: GameState, seen: GameState, factionId: FactionId, plan: Assessment): Action | null {
  const target = plan.relief ? null : plan.target;

  for (const fleet of fleetsOf(real, factionId)) {
    if (!fleet.cargo) continue;
    // Land: beside the target if it can, anywhere if there's no target or no way to it by sea.
    const spots = landingTiles(ctx, real, fleet);
    if (spots.length > 0) {
      const beside = target ? spots.filter((t) => ctx.topology.distance(t, target.tile) <= 1) : [];
      const steps = target ? seaStepsTo(ctx, seen, target.tile) : null;
      const lost = !target || steps?.get(fleet.tile) === undefined;
      const spot = beside[0] ?? (lost ? spots[0] : undefined);
      if (spot && canLand(ctx, real, factionId, fleet.id, spot).ok) return { type: "land", fleetId: fleet.id, to: spot };
    }
    if (target && fleet.movementLeft > 0) {
      const steps = seaStepsTo(ctx, seen, target.tile);
      const to = sailToward(ctx, real, fleet, (t) => steps.get(t) ?? Infinity);
      if (to && canMoveFleet(ctx, real, factionId, fleet.id, fleet.boats.map((b) => b.id), to).ok) {
        return { type: "moveFleet", fleetId: fleet.id, boatIds: fleet.boats.map((b) => b.id), to };
      }
    }
  }

  if (!target) return null;
  for (const army of Object.values(seen.armies)) {
    if (army.owner !== factionId || !campaigner(army) || cityAt(seen, army.tile)?.besiegedBy) continue;
    if (frontFor(ctx, seen, plan, army.tile) !== target) continue;
    const embark = wantedEmbarkation(ctx, seen, army, target);
    if (!embark) continue;
    // A fleet of ours already next to it: board.
    const regimentIds = army.regiments.map((r) => r.id);
    const ready = fleetsOf(real, factionId).find((f) => !f.cargo && ctx.topology.neighbors(army.tile).includes(f.tile));
    if (ready && canBoard(ctx, real, factionId, army.id, regimentIds, ready.id).ok) {
      return { type: "board", armyId: army.id, regimentIds, fleetId: ready.id };
    }
    // Otherwise bring the nearest empty fleet to where it would board.
    const fleet = nearestEmptyFleet(ctx, real, factionId, embark.sea);
    if (fleet && fleet.movementLeft > 0) {
      const steps = seaStepsFrom(ctx, real, embark.sea);
      const near = (t: TileId) => (ctx.topology.neighbors(army.tile).includes(t) ? 0 : steps.get(t) ?? Infinity);
      const to = sailToward(ctx, real, fleet, near);
      if (to && canMoveFleet(ctx, real, factionId, fleet.id, fleet.boats.map((b) => b.id), to).ok) {
        return { type: "moveFleet", fleetId: fleet.id, boatIds: fleet.boats.map((b) => b.id), to };
      }
    }
  }
  return null;
}

/**
 * Whether a field army should stay where it is this turn rather than march:
 * sailing would be quicker, and an empty fleet of ours is close enough to
 * fetch it within AI.fleetWaitTurns.
 */
export function waitsForFleet(ctx: GameContext, seen: GameState, army: Army, plan: Assessment): boolean {
  if (plan.relief || !plan.target || !campaigner(army) || frontFor(ctx, seen, plan, army.tile) !== plan.target) return false;
  const embark = wantedEmbarkation(ctx, seen, army, plan.target);
  if (!embark) return false;
  const fleet = nearestEmptyFleet(ctx, seen, army.owner, embark.sea);
  return !!fleet && ctx.topology.distance(fleet.tile, embark.sea) <= AI.fleetWaitTurns * fleetSpeed(fleet.boats);
}

/**
 * A boat for a field army that wants to sail and has no empty fleet to
 * fetch it: queued in our port nearest where it would board, at the best
 * tier the port builds and spare income can keep (AI.upkeepHeadroom), and
 * only while no boat of ours is queued anywhere.
 */
export function boatTrainingAction(ctx: GameContext, seen: GameState, factionId: FactionId, plan: Assessment): Action | null {
  if (plan.relief || !plan.target) return null;
  const own = citiesOf(seen, factionId);
  if (own.some((c) => c.recruitQueue.some((o) => o.kind === "boat"))) return null;
  if (fleetsOf(seen, factionId).some((f) => !f.cargo)) return null;
  const faction = getFaction(seen, factionId)!;
  const spare = factionIncome(ctx, seen, factionId) * (1 - AI.upkeepHeadroom) - factionUpkeep(seen, factionId);
  for (const army of Object.values(seen.armies)) {
    if (army.owner !== factionId || !campaigner(army) || frontFor(ctx, seen, plan, army.tile) !== plan.target) continue;
    const embark = wantedEmbarkation(ctx, seen, army, plan.target);
    if (!embark) continue;
    const ports = own
      .filter((c) => c.buildings.port > 0 && !c.besiegedBy)
      .sort((a, b) => ctx.topology.distance(a.tile, embark.sea) - ctx.topology.distance(b.tile, embark.sea));
    for (const port of ports.slice(0, 1)) {
      for (const tier of [3, 2, 1] as Tier[]) {
        if (port.buildings.port < tier || BOAT.upkeep(tier) > spare || BOAT.cost(tier) > faction.gold) continue;
        if (canTrainBoat(seen, factionId, port.id, tier).ok) return { type: "trainBoat", cityId: port.id, tier };
      }
    }
    return null;
  }
  return null;
}
