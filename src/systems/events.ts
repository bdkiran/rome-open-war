/**
 * Events (numbers in data/events.ts): good and poor harvests, and rebel
 * armies that rise on the land and march on the nearest city.
 *
 * Every roll is stateless: a fresh RNG seeded from the game's seed, the turn
 * and what the roll is about (`mix` in core/rng.ts). So events don't depend
 * on how many battles came before or on the order the AI acts in, and battle
 * luck (`rngState`) never shifts because of them.
 *
 * Harvests are rolled for each city as its owner's turn ends. Rebel armies
 * act in a short Rebels turn at the start of each round (systems/turn.ts):
 * the armies already on the map march, fight and besiege, then the round's
 * roll may raise a new one, which so waits a full round before it moves.
 * The Rebels take no turn in the order, keep no treasury and pay no upkeep.
 */
import type { GameContext } from "@/core/context.js";
import { createRng, mix, type Rng } from "@/core/rng.js";
import {
  addLog,
  armyAt,
  armiesOf,
  cityAt,
  type Army,
  type ArmyId,
  type City,
  type CityId,
  type FactionId,
  type GameState,
  type Regiment,
  updateFaction,
} from "@/core/state.js";
import { EVENTS } from "@/data/events.js";
import { REBELS, isRebels } from "@/data/rebels.js";
import { TERRAIN } from "@/data/terrain.js";
import { UNITS, regimentSize, type UnitType } from "@/data/units.js";
import type { TileId } from "@/map/topology.js";
import { armyHolding, attackOptions, attackTargets, canMove, moveRegiments, placeNewArmy, reachableTiles, stormBlocked } from "@/systems/armies.js";
import { cityStats, tilesWithin } from "@/systems/cities.js";
import { attack, battlefieldAt, canAttack, estimateBattle } from "@/systems/combat.js";
import { costToTarget, enterCost, landmasses, MinHeap } from "@/systems/pathfinding.js";
import { besiege, breakSieges, canBesiege, processSieges, takeCitiesWithFallenGarrisons } from "@/systems/siege.js";

/** What each stateless roll is about, so two rolls on the same turn never share a seed. */
const ROLL = { goodHarvest: 1, poorHarvest: 2, rebelRising: 3 } as const;

export type Harvest = "good" | "poor";

/** A city's id as a number ("city12" → 12), for seeding its rolls. */
function cityNumber(id: CityId): number {
  return Number(id.replace(/\D/g, "")) || 0;
}

/** A fresh RNG for one roll: the game's seed, the turn, and what the roll is about. */
function rollFor(state: GameState, ...about: number[]): Rng {
  return createRng(mix(state.seed, state.turn, ...about));
}

// ---- Harvests -------------------------------------------------------------

/**
 * This turn's harvest in a city, if any: a poor one (twice as likely while
 * it's besieged), else a good one (never while besieged). None before
 * EVENTS.startTurn.
 */
export function harvestRoll(state: GameState, city: City): Harvest | null {
  if (state.turn < EVENTS.startTurn) return null;
  const { chance, besiegedPoor } = EVENTS.harvest;
  const besieged = city.besiegedBy !== null;
  const n = cityNumber(city.id);
  if (rollFor(state, n, ROLL.poorHarvest).next() < chance * (besieged ? besiegedPoor : 1)) return "poor";
  if (!besieged && rollFor(state, n, ROLL.goodHarvest).next() < chance) return "good";
  return null;
}

/**
 * A harvest in a city: people gained (up to its capacity) or lost (never
 * below EVENTS.harvest.minPeople), gold for its owner (or taken from it, debt
 * allowed), and a mark on its order that fades over a few turns, replacing
 * any earlier one. Its owner hears about it.
 */
export function applyHarvest(ctx: GameContext, state: GameState, city: City, harvest: Harvest): GameState {
  const { people, minPeople, goldPerLevel, order } = EVENTS.harvest;
  const share = Math.round(city.population * people);
  const change = harvest === "good"
    ? Math.min(share, Math.max(0, cityStats(ctx, state, city).capacity - city.population))
    : -Math.min(share, Math.max(0, city.population - minPeople));
  const gold = (harvest === "good" ? 1 : -1) * goldPerLevel * city.buildings.government;
  const eventOrder = { points: harvest === "good" ? order : -order, turn: state.turn };
  let next: GameState = { ...state, cities: { ...state.cities, [city.id]: { ...city, population: city.population + change, eventOrder } } };
  next = updateFaction(next, city.owner, (f) => ({ ...f, gold: f.gold + gold }));
  const sign = (n: number) => (n >= 0 ? `+${n.toLocaleString("en-US")}` : `−${Math.abs(n).toLocaleString("en-US")}`);
  const text = `${harvest === "good" ? "Good" : "Poor"} harvest at ${city.name}: ${sign(change)} people, ${sign(gold)} gold.`;
  return addLog(next, text, { kind: "city", factions: [city.owner] });
}

/** Runs as a faction ends its turn: each of its cities may have a good or poor harvest. */
export function processEvents(ctx: GameContext, state: GameState, factionId: FactionId): GameState {
  if (state.turn < EVENTS.startTurn || isRebels(factionId)) return state;
  let next = state;
  for (const { id } of Object.values(state.cities).filter((c) => c.owner === factionId)) {
    const city = next.cities[id];
    const harvest = harvestRoll(next, city);
    if (harvest) next = applyHarvest(ctx, next, city, harvest);
  }
  return next;
}

// ---- Rebel armies: rising -------------------------------------------------

/** Regiments in a rebel army that rises on `turn`: more as the game goes on, up to a cap. */
export function rebelArmySize(turn: number): number {
  const { first, turnsPerRegiment, max } = EVENTS.rebelArmy.regiments;
  return Math.max(first, Math.min(max, first + Math.floor((turn - EVENTS.startTurn) / turnsPerRegiment)));
}

/** The unit of each regiment of a new rebel army: militia first, the rest rolled from the basic-tier weights. */
export function rebelArmyUnits(size: number, rng: Rng): UnitType[] {
  const weights = Object.entries(EVENTS.rebelArmy.units) as [UnitType, number][];
  const total = weights.reduce((sum, [, w]) => sum + w, 0);
  const units: UnitType[] = ["militia"];
  while (units.length < size) {
    let roll = rng.next() * total;
    const pick = weights.find(([, w]) => (roll -= w) < 0)?.[0] ?? weights[weights.length - 1][0];
    units.push(pick);
  }
  return units;
}

/**
 * Tiles a rebel army may rise on, in a fixed order: passable land 2–6 steps
 * (EVENTS.rebelArmy.distance) from some living faction's city and on its
 * landmass, not a city, with no army on it or next to it.
 */
export function risingTiles(ctx: GameContext, state: GameState): TileId[] {
  const { min, max } = EVENTS.rebelArmy.distance;
  const alive = new Set(state.factions.filter((f) => f.alive).map((f) => f.id));
  const cityTiles = new Set(Object.values(state.cities).map((c) => c.tile));
  const armyTiles = new Set(Object.values(state.armies).map((a) => a.tile));
  const land = landmasses(ctx, state.tiles);
  const tiles = new Set<TileId>();
  for (const city of Object.values(state.cities)) {
    if (!alive.has(city.owner)) continue;
    const near = new Set(tilesWithin(ctx.topology, city.tile, min - 1));
    for (const tile of tilesWithin(ctx.topology, city.tile, max)) {
      if (near.has(tile) || tiles.has(tile) || cityTiles.has(tile) || armyTiles.has(tile)) continue;
      if (!TERRAIN[state.tiles[tile].terrain].passable || land.get(tile) !== land.get(city.tile)) continue;
      if (ctx.topology.neighbors(tile).some((n) => armyTiles.has(n))) continue;
      tiles.add(tile);
    }
  }
  return [...tiles].sort();
}

/** The city nearest a tile, as the crow flies (the lowest city number on a tie). */
function nearestCity(ctx: GameContext, state: GameState, tile: TileId): City | undefined {
  return Object.values(state.cities).sort(
    (a, b) => ctx.topology.distance(a.tile, tile) - ctx.topology.distance(b.tile, tile) || cityNumber(a.id) - cityNumber(b.id),
  )[0];
}

/**
 * Raises a rebel army on a tile: rebelArmySize(turn) full regiments of basic
 * units at experience 0, with no general and no movement left this round.
 * World news.
 */
export function raiseRebelArmy(ctx: GameContext, state: GameState, tile: TileId, rng: Rng): GameState {
  const units = rebelArmyUnits(rebelArmySize(state.turn), rng);
  const regiments: Regiment[] = units.map((unit, i) => ({
    id: `reg${state.nextRegimentNumber + i}`,
    unit,
    tier: 1,
    soldiers: regimentSize(unit),
    experience: 0,
    movementLeft: 0,
    pinned: false,
  }));
  let next = placeNewArmy({ ...state, nextRegimentNumber: state.nextRegimentNumber + units.length }, REBELS.id, tile, regiments);
  const near = nearestCity(ctx, next, tile);
  next = addLog(next, `Rebels have risen near ${near?.name ?? "the frontier"}.`, {
    kind: "war",
    factions: near ? [REBELS.id, near.owner] : [REBELS.id],
  });
  return next;
}

/** The round's roll for a rebel army: EVENTS.rebelArmy.chance, from EVENTS.startTurn, on a tile picked by the same roll. */
export function rollRebelRising(ctx: GameContext, state: GameState): GameState {
  if (state.turn < EVENTS.startTurn) return state;
  const rng = rollFor(state, ROLL.rebelRising);
  if (rng.next() >= EVENTS.rebelArmy.chance) return state;
  const tiles = risingTiles(ctx, state);
  if (tiles.length === 0) return state;
  return raiseRebelArmy(ctx, state, tiles[Math.floor(rng.next() * tiles.length)], rng);
}

// ---- Rebel armies: the Rebels turn ----------------------------------------

/** Whether an army is a rebel army out in the field (not the garrison of a rebel city). */
export function isRebelFieldArmy(state: GameState, army: Army): boolean {
  return isRebels(army.owner) && !isRebels(cityAt(state, army.tile)?.owner);
}

/**
 * The Rebels turn, at the start of each round: every rebel army in the
 * field gets its movement back and marches on its target (attacking,
 * storming or besieging it), the Rebels' sieges tick, and then the round's
 * roll may raise a new army, which waits until the next Rebels turn.
 */
export function rebelTurn(ctx: GameContext, state: GameState): GameState {
  let next = state;
  const field = Object.values(state.armies)
    .filter((a) => isRebelFieldArmy(state, a))
    .sort((a, b) => Number(a.id.replace(/\D/g, "")) - Number(b.id.replace(/\D/g, "")));
  for (const { id } of field) {
    const army = next.armies[id];
    if (!army || !isRebelFieldArmy(next, army)) continue;
    next = marchRebelArmy(ctx, refreshRebel(next, army), id);
  }
  next = processSieges(ctx, next, REBELS.id);
  next = settleRebelGarrisons(next);
  return rollRebelRising(ctx, next);
}

/** A rebel field army's movement back, as at the start of a turn. */
function refreshRebel(state: GameState, army: Army): GameState {
  const regiments = army.regiments.map((r) => ({ ...r, movementLeft: UNITS[r.unit].movement, pinned: false }));
  return { ...state, armies: { ...state.armies, [army.id]: { ...army, regiments } } };
}

/** A rebel army that has taken a city is its garrison now: it marches on nothing. */
function settleRebelGarrisons(state: GameState): GameState {
  let next = state;
  for (const army of armiesOf(state, REBELS.id)) {
    if (army.destination !== null && !isRebelFieldArmy(state, army)) {
      next = { ...next, armies: { ...next.armies, [army.id]: { ...army, destination: null } } };
    }
  }
  return next;
}

/**
 * Movement each city not held by the Rebels is from a rebel army, marching
 * by the cheapest way. Other armies are ignored (it attacks any in its way);
 * cities other than its own are the ends of the march, not a way through.
 */
export function marchCosts(ctx: GameContext, state: GameState, army: Army): Map<CityId, number> {
  const cityOn = new Map(Object.values(state.cities).map((c) => [c.tile, c] as const));
  const dist = new Map<TileId, number>([[army.tile, 0]]);
  const found = new Map<CityId, number>();
  const heap = new MinHeap<TileId>();
  heap.push(army.tile, 0);
  while (heap.size > 0) {
    const { key, value: tile } = heap.pop()!;
    if (key > dist.get(tile)!) continue;
    const city = cityOn.get(tile);
    if (city && !isRebels(city.owner)) {
      found.set(city.id, key);
      continue;
    }
    for (const n of ctx.topology.neighbors(tile)) {
      if (!TERRAIN[state.tiles[n].terrain].passable) continue;
      // Like costToTarget, the city itself counts as one step.
      const cost = key + (cityOn.has(n) && !isRebels(cityOn.get(n)!.owner) ? 1 : enterCost(state, n));
      if (cost < (dist.get(n) ?? Infinity)) {
        dist.set(n, cost);
        heap.push(n, cost);
      }
    }
  }
  return found;
}

/** A rebel army's chance of beating a city's garrison (1 if it has none), by the same odds the battle preview shows. */
export function rebelWinChance(state: GameState, army: Army, city: City): number {
  const garrison = armyAt(state, city.tile);
  if (!garrison || garrison.owner === army.owner) return 1;
  // A garrison stormed in its own city has nowhere to flee, and fights to the last.
  const field = { ...battlefieldAt(state, city.tile), escapes: { attackers: army.regiments.map(() => true), defenders: garrison.regiments.map(() => false) } };
  return estimateBattle(army.regiments, garrison.regiments, field, state.rngState).winChance;
}

/**
 * The city a rebel army marches on this round, or null to stay where it is.
 *
 * A new army goes for the nearest city by path, whoever holds it (but the
 * Rebels), whatever its garrison. It keeps that target until the city falls
 * to someone else: then it keeps it only if it could still win there.
 * Otherwise, or if its target is gone (taken by other rebels, or out of
 * reach), it looks for the weakest city within EVENTS.rebelArmy.retargetTurns
 * turns' march it would beat; if there's none it holds, and looks again each
 * round. An army that holds keeps its own tile as its destination.
 */
export function rebelTarget(ctx: GameContext, state: GameState, army: Army): City | null {
  const costs = marchCosts(ctx, state, army);
  const cities = [...costs].map(([id, cost]) => ({ city: state.cities[id], cost }));
  if (army.destination === null) {
    return cities.sort((a, b) => a.cost - b.cost || cityNumber(a.city.id) - cityNumber(b.city.id))[0]?.city ?? null;
  }
  const kept = cityAt(state, army.destination);
  if (kept && costs.has(kept.id)) {
    const fell = kept.conqueredOn === state.turn - 1;
    if (!fell || rebelWinChance(state, army, kept) >= EVENTS.rebelArmy.winChance) return kept;
  }
  const pace = Math.min(...army.regiments.map((r) => UNITS[r.unit].movement));
  const reach = pace * EVENTS.rebelArmy.retargetTurns;
  const strength = (city: City) => armyAt(state, city.tile)?.regiments.reduce((sum, r) => sum + r.soldiers, 0) ?? 0;
  return cities
    .filter((c) => c.cost <= reach)
    .sort((a, b) => strength(a.city) - strength(b.city) || a.cost - b.cost || cityNumber(a.city.id) - cityNumber(b.city.id))
    .find((c) => rebelWinChance(state, army, c.city) >= EVENTS.rebelArmy.winChance)?.city ?? null;
}

/** Sets where a rebel army is going (its target city, or its own tile to hold). */
function setDestination(state: GameState, armyId: ArmyId, destination: TileId): GameState {
  const army = state.armies[armyId];
  return { ...state, armies: { ...state.armies, [armyId]: { ...army, destination } } };
}

/**
 * One rebel army's move in the Rebels turn. It picks its target
 * (rebelTarget), attacks it at once if it can reach it this round (a field
 * battle, a storm, or an empty city taken), otherwise marches toward it with
 * all its movement, lays siege if it's walled and garrisoned, or attacks an
 * army standing in its way.
 */
export function marchRebelArmy(ctx: GameContext, state: GameState, armyId: ArmyId): GameState {
  const army = state.armies[armyId];
  const ids = army.regiments.map((r) => r.id);
  const target = rebelTarget(ctx, state, army);
  // Moving clears an army's destination, so where it's going is set once it has acted.
  const after = target ? advanceOn(ctx, state, armyId, ids, target) : state;
  const holder = ids.map((id) => armyHolding(after, id)).find((a) => a !== undefined);
  if (!holder || !isRebelFieldArmy(after, holder)) return after;
  return setDestination(after, holder.id, target ? target.tile : holder.tile);
}

/** A rebel army's march on its target this round: attack it, march toward it and lay siege, or attack an army in the way. */
function advanceOn(ctx: GameContext, state: GameState, armyId: ArmyId, ids: string[], target: City): GameState {
  let next = state;
  const army = state.armies[armyId];
  const via = attackOptions(ctx, next, army, ids).get(target.tile);
  if (via !== undefined) return fight(ctx, next, armyId, ids, target.tile, via);

  // March on it, with the cheapest way around armies if there is one, else through them.
  let costs = costToTarget(ctx, next, target.tile, REBELS.id);
  if (!costs.has(army.tile)) {
    const rebelsOnly = Object.fromEntries(Object.entries(next.armies).filter(([, a]) => isRebels(a.owner)));
    costs = costToTarget(ctx, { ...next, armies: rebelsOnly }, target.tile, REBELS.id);
  }
  const step = bestStep(next, army, reachableTiles(ctx, next, army, ids), costs);
  if (step && canMove(ctx, next, REBELS.id, armyId, ids, step).ok) {
    next = moveRegiments(ctx, next, armyId, ids, step);
  }
  const moved = armyHolding(next, ids[0]);
  if (!moved) return next;

  // Next to its walled target, with no storm possible yet: lay siege.
  if (ctx.topology.neighbors(moved.tile).includes(target.tile) && stormBlocked(ctx, next, REBELS.id, target.tile)) {
    return canBesiege(ctx, next, REBELS.id, moved.id, target.tile).ok ? besiege(next, REBELS.id, target.tile) : next;
  }
  // An army in its way, between it and the target: attack it.
  const here = costs.get(moved.tile) ?? Infinity;
  const blocker = attackTargets(ctx, next, moved, ids)
    .filter((t) => armyAt(next, t) !== undefined && (costs.get(t) ?? Infinity) < here)
    .sort()[0];
  return blocker ? fight(ctx, next, moved.id, ids, blocker, moved.tile) : next;
}

/** The reachable tile that gets an army closest to its target, if any is closer than where it stands: never one with another army on it. */
function bestStep(state: GameState, army: Army, reach: Map<TileId, number>, costs: Map<TileId, number>): TileId | null {
  let best: TileId | null = null;
  let bestCost = costs.get(army.tile) ?? Infinity;
  let bestLeft = -1;
  for (const [tile, left] of [...reach].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const cost = costs.get(tile);
    if (cost === undefined || armyAt(state, tile)) continue;
    if (cost < bestCost || (cost === bestCost && best !== null && left > bestLeft)) {
      best = tile;
      bestCost = cost;
      bestLeft = left;
    }
  }
  return best;
}

/**
 * A rebel army attacks, through the same rules as any attack (canAttack,
 * attack), then what applyAction does after a battle: a beaten besieger's
 * siege is broken, and a besieged city whose garrison died goes to its
 * besieger.
 */
function fight(ctx: GameContext, state: GameState, armyId: ArmyId, ids: string[], target: TileId, via: TileId): GameState {
  if (!canAttack(ctx, state, REBELS.id, armyId, ids, target, via).ok) return state;
  const after = attack(ctx, state, armyId, ids, target, via);
  if (after.nextBattleNumber === state.nextBattleNumber) return after;
  const battle = after.battles[after.battles.length - 1];
  const loser = battle.attackerWon ? battle.defender : battle.attacker;
  return takeCitiesWithFallenGarrisons(ctx, state, breakSieges(ctx, after, loser, battle.tile));
}
