import type { GameContext } from "@/core/context.js";
import {
  addLog,
  armyAt,
  cityAt,
  getFaction,
  type Army,
  type ArmyId,
  type Check,
  type FactionId,
  type Fleet,
  type FleetId,
  type GameState,
  type RegimentId,
  type BoatId,
} from "@/core/state.js";
import { BOAT } from "@/data/boats.js";
import { ARMY_RULES, type Tier } from "@/data/units.js";
import { TERRAIN } from "@/data/terrain.js";
import type { TileId } from "@/map/topology.js";
import { besiegedCity } from "@/systems/armies.js";

/**
 * Boats carry armies over the sea. Boats on a sea tile are a fleet (one
 * fleet per tile, at most BOAT.maxBoats boats); a fleet carries one army at
 * most, whatever its size. An army next to its own fleet boards it (ending
 * its move; the fleet can still sail), and lands from it on a later turn,
 * with its whole turn: it lands with full movement, then has none, and can't
 * attack or lay siege until its next turn. Fleets never fight, and nothing
 * here assumes hexes: only the topology's neighbours and the tiles' terrain.
 */

const isWater = (state: GameState, tile: TileId) => state.tiles[tile].terrain === "water";

/** A faction's fleets. */
export function fleetsOf(state: GameState, factionId: FactionId): Fleet[] {
  return Object.values(state.fleets).filter((f) => f.owner === factionId);
}

/** The fleet on a sea tile, if any (one at most). */
export function fleetAt(state: GameState, tile: TileId): Fleet | undefined {
  return Object.values(state.fleets).find((f) => f.tile === tile);
}

/** Sea tiles a fleet of these boats sails a turn: its slowest boat's speed. */
export function fleetSpeed(boats: readonly { tier: Tier }[]): number {
  return Math.min(...boats.map((b) => BOAT.speed[b.tier]));
}

/** The army aboard a fleet, if any, with the fleet. */
export function fleetCarrying(state: GameState, armyId: ArmyId): Fleet | undefined {
  return Object.values(state.fleets).find((f) => f.cargo?.id === armyId);
}

/**
 * The sea tiles a fleet can sail to this turn, with the movement it would
 * have left: one point a tile, through its own faction's fleets but never
 * another's. Its own faction's fleets' tiles are included (sailing onto one
 * merges them, see canMoveFleet).
 */
export function reachableSeaTiles(ctx: GameContext, state: GameState, fleet: Fleet): Map<TileId, number> {
  const blocked = new Set(Object.values(state.fleets).filter((f) => f.owner !== fleet.owner).map((f) => f.tile));
  const best = new Map<TileId, number>([[fleet.tile, fleet.movementLeft]]);
  let frontier: TileId[] = [fleet.tile];
  // Every tile costs the same, so a breadth-first search finds the most movement left.
  for (let left = fleet.movementLeft - 1; left >= 0 && frontier.length > 0; left--) {
    const next: TileId[] = [];
    for (const tile of frontier) {
      for (const n of ctx.topology.neighbors(tile)) {
        if (best.has(n) || !isWater(state, n) || blocked.has(n)) continue;
        best.set(n, left);
        next.push(n);
      }
    }
    frontier = next;
  }
  best.delete(fleet.tile);
  return best;
}

/**
 * Whether the chosen boats of a fleet can sail to a sea tile this turn:
 * within reach, onto an empty tile (the chosen boats split off if they're not
 * all of them, leaving the army aboard with the rest) or onto another of its
 * own fleets with room (merging, as long as at most one of the two carries an army).
 */
export function canMoveFleet(
  ctx: GameContext,
  state: GameState,
  factionId: FactionId,
  fleetId: FleetId,
  boatIds: readonly BoatId[],
  to: TileId,
): Check {
  const fleet = state.fleets[fleetId];
  if (!fleet || fleet.owner !== factionId) return { ok: false, reason: "That fleet isn't yours." };
  if (boatIds.length === 0) return { ok: false, reason: "Choose at least one boat." };
  if (new Set(boatIds).size !== boatIds.length || !boatIds.every((id) => fleet.boats.some((b) => b.id === id))) {
    return { ok: false, reason: "Those boats aren't all in this fleet." };
  }
  if (!reachableSeaTiles(ctx, state, fleet).has(to)) return { ok: false, reason: "The fleet can't reach that tile this turn." };
  const whole = boatIds.length === fleet.boats.length;
  const there = fleetAt(state, to);
  if (there) {
    if (there.boats.length + boatIds.length > BOAT.maxBoats) {
      return { ok: false, reason: `A fleet holds at most ${BOAT.maxBoats} boats.` };
    }
    if (whole && fleet.cargo && there.cargo) return { ok: false, reason: "Both fleets carry an army: a fleet carries one." };
  }
  return { ok: true };
}

/** Sails the chosen boats. Call canMoveFleet first. */
export function moveFleet(ctx: GameContext, state: GameState, fleetId: FleetId, boatIds: readonly BoatId[], to: TileId): GameState {
  const fleet = state.fleets[fleetId];
  const left = reachableSeaTiles(ctx, state, fleet).get(to)!;
  const chosen = new Set(boatIds);
  const moving = fleet.boats.filter((b) => chosen.has(b.id));
  const staying = fleet.boats.filter((b) => !chosen.has(b.id));
  const whole = staying.length === 0;
  const fleets = { ...state.fleets };
  let nextFleetNumber = state.nextFleetNumber;
  // The army aboard stays with the boats that stay, unless they all sail.
  const cargo = whole ? fleet.cargo : null;
  if (whole) delete fleets[fleetId];
  else fleets[fleetId] = { ...fleet, boats: staying };
  const there = fleetAt(state, to);
  if (there) {
    const aboard = there.cargo ?? (cargo && { ...cargo, tile: to });
    fleets[there.id] = { ...there, boats: [...there.boats, ...moving], movementLeft: Math.min(there.movementLeft, left), cargo: aboard };
  } else {
    const id = whole ? fleetId : `fleet${nextFleetNumber++}`;
    fleets[id] = { id, owner: fleet.owner, tile: to, boats: moving, movementLeft: left, cargo: cargo && { ...cargo, tile: to } };
  }
  return { ...state, fleets, nextFleetNumber };
}

/** The fleets an army could board now: its faction's, next to it, carrying no army. */
export function boardableFleets(ctx: GameContext, state: GameState, army: Army): Fleet[] {
  return ctx.topology
    .neighbors(army.tile)
    .map((t) => fleetAt(state, t))
    .filter((f): f is Fleet => !!f && f.owner === army.owner && f.cargo === null);
}

/**
 * Whether the chosen regiments of an army can board a fleet: its own, next
 * to it, carrying no army, and every chosen regiment with movement left and
 * not held by an enemy's zone of control. Not out of a besieged city.
 */
export function canBoard(
  ctx: GameContext,
  state: GameState,
  factionId: FactionId,
  armyId: ArmyId,
  regimentIds: readonly RegimentId[],
  fleetId: FleetId,
): Check {
  const army = state.armies[armyId];
  const fleet = state.fleets[fleetId];
  if (!army || army.owner !== factionId) return { ok: false, reason: "That army isn't yours." };
  if (!fleet || fleet.owner !== factionId) return { ok: false, reason: "That fleet isn't yours." };
  if (!ctx.topology.neighbors(army.tile).includes(fleet.tile)) return { ok: false, reason: "The fleet must be next to the army." };
  if (fleet.cargo) return { ok: false, reason: "That fleet already carries an army." };
  if (besiegedCity(state, army)) return { ok: false, reason: "The city is besieged: no one gets out to the boats." };
  const chosen = army.regiments.filter((r) => regimentIds.includes(r.id));
  if (chosen.length === 0 || chosen.length !== new Set(regimentIds).size) return { ok: false, reason: "Choose regiments of this army." };
  if (chosen.some((r) => r.movementLeft <= 0)) return { ok: false, reason: "Some chosen regiments have no movement left." };
  if (chosen.some((r) => r.pinned)) return { ok: false, reason: "Some chosen regiments are held by an enemy's zone of control." };
  return { ok: true };
}

/** The chosen regiments board the fleet, ending their move. Call canBoard first. */
export function board(state: GameState, armyId: ArmyId, regimentIds: readonly RegimentId[], fleetId: FleetId): GameState {
  const army = state.armies[armyId];
  const fleet = state.fleets[fleetId];
  const chosen = new Set(regimentIds);
  const going = army.regiments.filter((r) => chosen.has(r.id)).map((r) => ({ ...r, movementLeft: 0 }));
  const staying = army.regiments.filter((r) => !chosen.has(r.id));
  const armies = { ...state.armies };
  let nextArmyNumber = state.nextArmyNumber;
  let cargo: Army;
  if (staying.length === 0) {
    delete armies[armyId];
    cargo = { ...army, tile: fleet.tile, destination: null, regiments: going };
  } else {
    armies[armyId] = { ...army, regiments: staying };
    cargo = { id: `army${nextArmyNumber++}`, owner: army.owner, tile: fleet.tile, destination: null, regiments: going };
  }
  return { ...state, armies, nextArmyNumber, fleets: { ...state.fleets, [fleetId]: { ...fleet, cargo } } };
}

/**
 * The land tiles the army aboard a fleet could land on now: next to the
 * fleet, passable, with no army (but its own city with an army of its own
 * that has room), and never another faction's city.
 */
export function landingTiles(ctx: GameContext, state: GameState, fleet: Fleet): TileId[] {
  const cargo = fleet.cargo;
  if (!cargo || cargo.regiments.some((r) => r.movementLeft <= 0)) return [];
  return ctx.topology.neighbors(fleet.tile).filter((t) => {
    if (isWater(state, t) || !TERRAIN[state.tiles[t].terrain].passable) return false;
    const city = cityAt(state, t);
    if (city && city.owner !== fleet.owner) return false;
    const there = armyAt(state, t);
    if (!there) return true;
    return !!city && there.owner === fleet.owner && there.regiments.length + cargo.regiments.length <= ARMY_RULES.maxRegiments;
  });
}

/**
 * Whether the army aboard a fleet can land on a tile: it must have its full
 * movement (it boarded on an earlier turn), and the tile must be one of
 * landingTiles.
 */
export function canLand(ctx: GameContext, state: GameState, factionId: FactionId, fleetId: FleetId, to: TileId): Check {
  const fleet = state.fleets[fleetId];
  if (!fleet || fleet.owner !== factionId) return { ok: false, reason: "That fleet isn't yours." };
  if (!fleet.cargo) return { ok: false, reason: "That fleet carries no army." };
  if (fleet.cargo.regiments.some((r) => r.movementLeft <= 0)) return { ok: false, reason: "The army boarded this turn: it lands next turn." };
  if (!landingTiles(ctx, state, fleet).includes(to)) {
    return { ok: false, reason: "The army can only land on open land next to the fleet, or in your own city there." };
  }
  return { ok: true };
}

/**
 * The army aboard lands, using its whole turn: no movement left, and it
 * can't attack or lay siege until its next turn (`Army.landed`). In its own
 * city it joins the army there. Call canLand first.
 */
export function land(state: GameState, fleetId: FleetId, to: TileId): GameState {
  const fleet = state.fleets[fleetId];
  const cargo = fleet.cargo!;
  const regiments = cargo.regiments.map((r) => ({ ...r, movementLeft: 0 }));
  const there = armyAt(state, to);
  const army: Army = there
    ? { ...there, regiments: [...there.regiments, ...regiments] } // in its own city: the newcomers simply have no movement
    : { ...cargo, tile: to, destination: null, regiments, landed: true };
  const next = {
    ...state,
    armies: { ...state.armies, [army.id]: army },
    fleets: { ...state.fleets, [fleetId]: { ...fleet, cargo: null } },
  };
  // The landing is news to whoever's land it is.
  const claim = state.territory[to];
  const near = state.cities[state.regions[to] ?? ""];
  const owner = getFaction(state, fleet.owner)?.shortName ?? "A faction";
  const count = `${regiments.length} regiment${regiments.length === 1 ? "" : "s"}`;
  return addLog(next, `${owner} landed an army of ${count}${near ? ` near ${near.name}` : ""}.`, {
    kind: "war",
    factions: claim && claim.owner !== fleet.owner ? [fleet.owner, claim.owner] : [fleet.owner],
  });
}

/** Refills a faction's fleets' movement at the start of its turn: the slowest boat's speed. */
export function refreshFleets(state: GameState, factionId: FactionId, freshCargo: (army: Army) => Army): GameState {
  if (!Object.values(state.fleets).some((f) => f.owner === factionId)) return state;
  const fleets = { ...state.fleets };
  for (const fleet of fleetsOf(state, factionId)) {
    fleets[fleet.id] = { ...fleet, movementLeft: fleetSpeed(fleet.boats), cargo: fleet.cargo && freshCargo(fleet.cargo) };
  }
  return { ...state, fleets };
}

/**
 * Where a city's finished boat is launched: the free sea tile of its coast
 * nearest the city, or one of its owner's fleets there with room (and the
 * nearest wins). Null if every such tile is taken: the boat waits in the queue.
 */
export function launchTile(ctx: GameContext, state: GameState, coast: readonly TileId[], factionId: FactionId): TileId | null {
  for (const tile of coast) {
    const there = fleetAt(state, tile);
    if (!there || (there.owner === factionId && there.boats.length < BOAT.maxBoats)) return tile;
  }
  return null;
}

/** Launches a finished boat on a sea tile (see launchTile), joining the fleet there if any. */
export function launchBoat(state: GameState, factionId: FactionId, tile: TileId, tier: Tier, cityName: string): GameState {
  const boat = { id: `boat${state.nextBoatNumber}`, tier };
  const there = fleetAt(state, tile);
  const fleets = { ...state.fleets };
  let nextFleetNumber = state.nextFleetNumber;
  if (there) fleets[there.id] = { ...there, boats: [...there.boats, boat] };
  else {
    const id = `fleet${nextFleetNumber++}`;
    fleets[id] = { id, owner: factionId, tile, boats: [boat], movementLeft: 0, cargo: null };
  }
  const next = { ...state, fleets, nextFleetNumber, nextBoatNumber: state.nextBoatNumber + 1 };
  const name = BOAT.names[tier].replace(/s$/, "").toLowerCase();
  return addLog(next, `${cityName} launched a boat (${name}).`, { kind: "recruitment", factions: [factionId] });
}

