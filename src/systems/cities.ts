import type { GameContext } from "@/core/context.js";
import {
  addLog,
  atWar,
  citiesOf,
  getFaction,
  pairKey,
  relationOf,
  trading,
  updateFaction,
  type Check,
  type City,
  type CityId,
  type FactionId,
  type GameState,
  type Road,
} from "@/core/state.js";
import { BUILDING_EFFECTS, LEVEL_POPULATION_LIMIT } from "@/data/buildings.js";
import { ECONOMY, TAX_RATES } from "@/data/economy.js";
import { GAME_SETUP } from "@/data/gameSetup.js";
import type { Land } from "@/data/lands.js";
import { MERCENARIES } from "@/data/units.js";
import { OPINIONS } from "@/data/opinions.js";
import { ORDER, orderBand, orderBandEffect } from "@/data/order.js";
import { isRebels } from "@/data/rebels.js";
import { TRADE } from "@/data/trade.js";
import { wrong } from "@/systems/opinions.js";
import { maxSupplies } from "@/systems/siege.js";
import { cityOrder, squalorShare, type OrderAssumptions } from "@/systems/order.js";
import { TERRAIN } from "@/data/terrain.js";
import type { ScenarioCity } from "@/data/scenarios/types.js";
import { cheapestPath } from "@/systems/pathfinding.js";
import type { MapTopology, TileId } from "@/map/topology.js";

// ---- Creation -----------------------------------------------------------

/** Creates a city, with what the scenario says is already there, and claims its territory. Used by game setup. */
export function createCity(
  ctx: GameContext,
  state: GameState,
  owner: FactionId,
  tile: TileId,
  isCapital: boolean,
  name: string,
  land: Land,
  start: Pick<ScenarioCity, "people" | "built"> = {},
): GameState {
  const government = start.built?.government ?? (isCapital ? 2 : 1);
  const id: CityId = `city${state.nextCityNumber}`;
  const city: City = {
    id,
    name,
    owner,
    tile,
    population: start.people ?? (isCapital ? GAME_SETUP.capitalPopulation : GAME_SETUP.cityPopulation),
    foundedTurn: state.turn,
    isCapital,
    supplies: maxSupplies({ buildings: { government } }),
    besiegedBy: null,
    besiegedSince: null,
    siegeWorks: 0,
    recruitQueue: [],
    mercenarySupply: MERCENARIES.supply,
    land,
    taxRate: "normal",
    // Every city has a council hall; a capital starts with a forum (level 2). The rest is up to the scenario.
    buildings: {
      barracks: 0,
      archeryRange: 0,
      stables: 0,
      walls: 0,
      farms: 0,
      market: 0,
      mine: 0,
      port: 0,
      roads: 0,
      temple: 0,
      ...start.built,
      government,
    },
    constructionQueue: [],
    unsettled: false,
    unrestTurns: 0,
    cowedOn: null,
    eventOrder: null,
    formerOwner: null,
    conqueredOn: null,
    fishingGrounds: tilesWithin(ctx.topology, tile, GAME_SETUP.territoryRadius).filter(
      (t) => state.tiles[t].terrain === "water",
    ).length,
    // Worked out by measureCoasts and mapTradeRoutes once every city has claimed its land.
    coast: 0,
    landNeighbours: [],
    cutRoads: [],
    seaDistances: {},
  };
  const next: GameState = {
    ...state,
    cities: { ...state.cities, [id]: city },
    nextCityNumber: state.nextCityNumber + 1,
    territory: { ...state.territory, [tile]: { owner, cityId: id } },
  };
  return next;
}

// ---- Territory ----------------------------------------------------------

/**
 * Gives every passable tile within the territory radius of a city to the
 * nearest city, counting steps; on a tie, the city founded first. Runs once,
 * after every city is placed, so where two cities' reach overlaps they split
 * the land between them rather than the first one taking it all. Territory
 * never changes after that.
 */
export function claimTerritory(ctx: GameContext, state: GameState): GameState {
  const nearest = new Map<TileId, { cityId: CityId; steps: number }>();
  for (const city of Object.values(state.cities)) {
    for (const [tile, steps] of stepsWithin(ctx.topology, city.tile, GAME_SETUP.territoryRadius)) {
      if (!TERRAIN[state.tiles[tile].terrain].passable) continue;
      const best = nearest.get(tile);
      if (!best || steps < best.steps) nearest.set(tile, { cityId: city.id, steps });
    }
  }
  const territory = { ...state.territory };
  for (const [tile, { cityId }] of nearest) territory[tile] = { owner: state.cities[cityId].owner, cityId };
  return { ...state, territory };
}

/**
 * Draws each city's region: its claimed land, plus every unclaimed land
 * tile, given to the nearest claimed land by steps over land (ties go the
 * same way every game). Regions decide which cities border each other, and
 * so where roads run (mapTradeRoutes); the outer land earns and adds nothing
 * else. Land no claimed tile can walk to (an island with no city) stays empty.
 */
export function drawRegions(ctx: GameContext, state: GameState): GameState {
  const regions: Record<TileId, CityId> = {};
  for (const [tile, claim] of Object.entries(state.territory)) regions[tile] = claim.cityId;
  let frontier = Object.keys(regions);
  while (frontier.length > 0) {
    const next: TileId[] = [];
    for (const tile of frontier) {
      for (const n of ctx.topology.neighbors(tile)) {
        if (n in regions || ctx.topology.distance(tile, n) !== 1) continue;
        if (!TERRAIN[state.tiles[n].terrain].passable) continue;
        regions[n] = regions[tile];
        next.push(n);
      }
    }
    frontier = next;
  }
  return { ...state, regions };
}

/** The faction whose region a tile is drawn in on the map, if any. */
export function regionOwner(state: GameState, tile: TileId): FactionId | undefined {
  const cityId = state.regions[tile];
  return cityId ? state.cities[cityId]?.owner : undefined;
}

/**
 * Tiles within `radius` steps of `start`, each with its number of steps.
 * Steps are to adjacent tiles only: a sea crossing is for armies, and doesn't
 * bring the land across it within a city's reach.
 */
function stepsWithin(topology: MapTopology, start: TileId, radius: number): Map<TileId, number> {
  const steps = new Map<TileId, number>([[start, 0]]);
  let frontier: TileId[] = [start];
  for (let step = 1; step <= radius; step++) {
    const next: TileId[] = [];
    for (const tile of frontier) {
      for (const n of topology.neighbors(tile)) {
        if (!steps.has(n) && topology.distance(tile, n) === 1) {
          steps.set(n, step);
          next.push(n);
        }
      }
    }
    frontier = next;
  }
  return steps;
}

/**
 * All tiles within `radius` steps, found by walking to adjacent tiles, so it
 * works on any map topology. Sea crossings don't count as a step.
 */
export function tilesWithin(topology: MapTopology, start: TileId, radius: number): TileId[] {
  return [...stepsWithin(topology, start, radius).keys()];
}

/** How many hills and mountain tiles a city's territory has for a mine to dig. */
export function mineableTiles(state: GameState, cityId: CityId): number {
  return cityTiles(state, cityId).filter((t) => TERRAIN[state.tiles[t].terrain].mineable).length;
}

/** Plains tiles in a city's territory: the farmland its farms earn gold from. */
export function plainsTiles(state: GameState, cityId: CityId): number {
  return cityTiles(state, cityId).filter((t) => state.tiles[t].terrain === "plains").length;
}

/**
 * Each city's tiles, remembered for as long as the territory object lasts:
 * city stats are read on every AI action, and scanning the whole map each
 * time was most of an AI turn's cost. State never changes in place, so a new
 * territory object is all it takes to start afresh.
 */
const tilesByCity = new WeakMap<GameState["territory"], Map<CityId, TileId[]>>();

/** Tiles claimed by a city. Don't modify the list: it's shared. */
export function cityTiles(state: GameState, cityId: CityId): readonly TileId[] {
  let cities = tilesByCity.get(state.territory);
  if (!cities) {
    cities = new Map();
    for (const [tile, claim] of Object.entries(state.territory)) {
      const list = cities.get(claim.cityId);
      if (list) list.push(tile);
      else cities.set(claim.cityId, [tile]);
    }
    tilesByCity.set(state.territory, cities);
  }
  return cities.get(cityId) ?? [];
}

// ---- Population and gold ------------------------------------------------

export interface CityStats {
  /**
   * Most people the city can hold: what its land (and fishing grounds)
   * support, capped by its level's limit until its government is raised.
   */
  capacity: number;
  /** What its land alone could support. */
  landCapacity: number;
  /** Whether its level's limit, rather than its land, is what holds it back. */
  limitedByLevel: boolean;
  /** Growth per turn when the city is small, e.g. 0.025 = 2.5%. Average of its terrain. */
  baseGrowthRate: number;
  /** The base rate after the city's tax rate. */
  growthRate: number;
  /** Share of its people squalor costs it each turn, more under high taxes. */
  squalorLoss: number;
  /** People gained next turn, or lost, if over capacity or to squalor. */
  growth: number;
  /** Gold added to the owner's treasury each turn (before any siege stops it). */
  gold: number;
  /** How that gold is made up. */
  income: IncomeBreakdown;
}

/** Where a city's gold comes from, step by step. */
export interface IncomeBreakdown {
  /** The flat amount every city pays. */
  base: number;
  /** From its people: so much per 1,000. */
  people: number;
  /** From its mine, for each hills or mountain tile it digs. */
  mine: number;
  /** From its farms, for each plains tile it farms. */
  farms: number;
  /** From its port's fishing, for each fishing ground. */
  port: number;
  /** base + people + mine + farms + port. */
  subtotal: number;
  /** From its trade routes, by land and sea. */
  trade: number;
  /** The tax rate's multiplier, e.g. 1.5 on high taxes. */
  taxes: number;
  /** The market's multiplier on trade, e.g. 2 with a market square. It touches nothing else. */
  tradeMarket: number;
  /** Public order's multiplier, e.g. 0.5 while the city is in Unrest. */
  order: number;
  /** (subtotal + trade × tradeMarket) × taxes × order, rounded. */
  total: number;
}

/**
 * A city's capacity, growth and gold. Its public order (systems/order.ts)
 * counts, so `assume` can stand in for its garrison or taxes, as for the
 * order (the peacetime economy model has no armies).
 */
export function cityStats(ctx: GameContext, state: GameState, city: City, assume: OrderAssumptions = {}): CityStats {
  const tiles = cityTiles(state, city.id);
  // The sea within reach feeds the city like land does.
  let capacity = city.fishingGrounds * TERRAIN.water.capacity;
  let growthSum = city.fishingGrounds * TERRAIN.water.growth;
  let mineable = 0;
  let plains = 0;
  for (const tile of tiles) {
    const terrain = TERRAIN[state.tiles[tile].terrain];
    capacity += terrain.capacity;
    growthSum += terrain.growth;
    if (terrain.mineable) mineable++;
    if (state.tiles[tile].terrain === "plains") plains++;
  }
  const places = tiles.length + city.fishingGrounds;
  const baseGrowthRate = places > 0 ? growthSum / places : 0;
  const tax = TAX_RATES[city.taxRate];
  const farms = BUILDING_EFFECTS.farmsGrowth[city.buildings.farms];
  const port = BUILDING_EFFECTS.portGrowth[city.buildings.port] * seaShare(state, city);
  const orderEffect = orderBandEffect(orderBand(cityOrder(ctx, state, city, assume).total));
  const levelLimit = LEVEL_POPULATION_LIMIT[city.buildings.government];
  const fedCapacity = Math.min(capacity, levelLimit);
  const growthRate = baseGrowthRate * tax.growth * orderEffect.growth * (1 + farms + port);
  const squalorLoss = ORDER.squalor.peopleLost[city.taxRate] * squalorShare(city.buildings.government, city.population);
  const base = ECONOMY.cityBaseGold;
  const people = Math.round((city.population / 1000) * ECONOMY.goldPer1000People);
  const mine = mineable * BUILDING_EFFECTS.mineGoldPerTile[city.buildings.mine];
  const farmGold = Math.round(plains * BUILDING_EFFECTS.farmsGoldPerPlainsTile[city.buildings.farms]);
  const portGold = Math.round(city.fishingGrounds * BUILDING_EFFECTS.portGoldPerFishingGround[city.buildings.port]);
  const subtotal = base + people + mine + farmGold + portGold;
  const trade = Math.round(tradeRoutes(state, city).reduce((sum, r) => sum + r.gold, 0));
  const tradeMarket = 1 + TRADE.marketTrade[city.buildings.market];
  const total = Math.round((subtotal + trade * tradeMarket) * tax.gold * orderEffect.gold);

  return {
    capacity: fedCapacity,
    landCapacity: capacity,
    limitedByLevel: levelLimit < capacity,
    baseGrowthRate,
    growthRate,
    squalorLoss,
    growth: populationGrowth(city.population, fedCapacity, growthRate) - Math.round(city.population * squalorLoss),
    gold: total,
    income: { base, people, mine, farms: farmGold, port: portGold, subtotal, trade, taxes: tax.gold, tradeMarket, order: orderEffect.gold, total },
  };
}

/**
 * Counts each city's coast: the sea within its reach (its fishing grounds)
 * plus any sea touching its land further out. A city can build a port if it
 * has any. Territory never changes, so this runs once, after every city has
 * claimed its land.
 */
export function measureCoasts(ctx: GameContext, state: GameState): GameState {
  const cities = { ...state.cities };
  for (const city of Object.values(state.cities)) cities[city.id] = { ...city, coast: coastTiles(ctx, state, city).size };
  return { ...state, cities };
}

/** The sea a city can build a port on: within its reach, or touching any of its land. */
function coastTiles(ctx: GameContext, state: GameState, city: City): Set<TileId> {
  const sea = new Set(
    tilesWithin(ctx.topology, city.tile, GAME_SETUP.territoryRadius).filter((t) => state.tiles[t].terrain === "water"),
  );
  for (const tile of cityTiles(state, city.id)) {
    for (const n of ctx.topology.neighbors(tile)) if (state.tiles[n].terrain === "water") sea.add(n);
  }
  return sea;
}

/**
 * A city's coast, nearest the city first (ties the same way every game):
 * where its finished boats are launched.
 */
export function coastByDistance(ctx: GameContext, state: GameState, city: City): TileId[] {
  return [...coastTiles(ctx, state, city)].sort((a, b) => ctx.topology.distance(city.tile, a) - ctx.topology.distance(city.tile, b) || (a < b ? -1 : 1));
}

/**
 * Where a city's port stands on the map: the sea tile of its coast nearest
 * the city (ties go the same way every game), or null for a city with no
 * coast. Only the map uses it.
 */
export function portTile(ctx: GameContext, state: GameState, city: City): TileId | null {
  let best: TileId | null = null;
  let bestDistance = Infinity;
  for (const tile of coastTiles(ctx, state, city)) {
    const d = ctx.topology.distance(city.tile, tile);
    if (d < bestDistance || (d === bestDistance && best !== null && tile < best)) {
      best = tile;
      bestDistance = d;
    }
  }
  return best;
}

/**
 * Lays out where roads and trade can run, whoever owns the cities: a road
 * between every pair of cities whose regions, as the map draws them, touch
 * (the cheapest path between them through their two regions), and, for coastal
 * cities, the steps over the sea to every other coastal city. Territory
 * never changes, so this runs once, after every city has claimed its land.
 * Who owns a city and what it has built decide which routes are open
 * (`tradeRoutes`).
 */
export function mapTradeRoutes(ctx: GameContext, state: GameState): GameState {
  const bordering = new Map<CityId, Set<CityId>>();
  for (const [tile, cityId] of Object.entries(state.regions)) {
    for (const n of ctx.topology.neighbors(tile)) {
      const other = state.regions[n];
      if (!other || other === cityId || ctx.topology.distance(tile, n) !== 1) continue;
      if (!bordering.has(cityId)) bordering.set(cityId, new Set());
      bordering.get(cityId)!.add(other);
    }
  }

  const roads: Road[] = [];
  const neighbours = new Map<CityId, CityId[]>();
  const byFounding = Object.values(state.cities).sort((a, b) => a.foundedTurn - b.foundedTurn || cityNumber(a.id) - cityNumber(b.id));
  for (const a of byFounding) {
    for (const bId of [...(bordering.get(a.id) ?? [])].sort((x, y) => cityNumber(x) - cityNumber(y))) {
      const b = state.cities[bId];
      if (cityNumber(b.id) < cityNumber(a.id)) continue; // each pair once
      const tiles = cheapestPath(ctx, state, a.tile, b.tile, (t) => {
        const region = state.regions[t];
        return (region === a.id || region === b.id) && TERRAIN[state.tiles[t].terrain].passable;
      });
      if (!tiles) continue;
      const watch = new Set(tiles);
      for (const t of tiles) for (const n of ctx.topology.neighbors(t)) watch.add(n);
      roads.push({ cities: [a.id, b.id], tiles, watch: [...watch] });
      neighbours.set(a.id, [...(neighbours.get(a.id) ?? []), b.id]);
      neighbours.set(b.id, [...(neighbours.get(b.id) ?? []), a.id]);
    }
  }

  // Which coastal city each coast tile serves (a tile can serve several).
  const coasts = new Map<CityId, Set<TileId>>();
  const servedBy = new Map<TileId, CityId[]>();
  for (const city of Object.values(state.cities)) {
    const tiles = coastTiles(ctx, state, city);
    if (tiles.size === 0) continue;
    coasts.set(city.id, tiles);
    for (const t of tiles) servedBy.set(t, [...(servedBy.get(t) ?? []), city.id]);
  }

  const cities = { ...state.cities };
  for (const city of Object.values(state.cities)) {
    const seaDistances: Record<CityId, number> = {};
    const start = coasts.get(city.id);
    if (start) {
      // Breadth-first over the sea from the city's whole coast.
      const steps = new Map<TileId, number>();
      let frontier = [...start];
      for (const t of frontier) steps.set(t, 0);
      for (let step = 0; frontier.length > 0; step++) {
        const next: TileId[] = [];
        for (const tile of frontier) {
          for (const other of servedBy.get(tile) ?? []) {
            if (other !== city.id && !(other in seaDistances)) seaDistances[other] = step;
          }
          for (const n of ctx.topology.neighbors(tile)) {
            if (steps.has(n) || state.tiles[n].terrain !== "water" || ctx.topology.distance(tile, n) !== 1) continue;
            steps.set(n, step + 1);
            next.push(n);
          }
        }
        frontier = next;
      }
    }
    cities[city.id] = { ...city, landNeighbours: [...(neighbours.get(city.id) ?? [])].sort(), seaDistances };
  }
  return { ...state, cities, roads };
}

/** The number in a city id ("city12" → 12), for a fixed order. */
function cityNumber(id: CityId): number {
  return Number(id.replace(/\D/g, "")) || 0;
}

/** One trade route, seen from one end. */
export interface TradeRoute {
  partner: CityId;
  by: "land" | "sea";
  /** The lower of the two cities' road (land) or port (sea) levels. */
  level: number;
  /** An enemy army stands on the road or next to it: it pays nothing until the road is clear. */
  cut: boolean;
  /** Gold it pays this end each turn, before taxes and the market (0 while cut). */
  gold: number;
}

const roadsByCity = new WeakMap<GameState["roads"], Map<CityId, Road[]>>();

/** The roads that end at a city. Don't modify the list: it's shared. */
export function roadsOf(state: GameState, cityId: CityId): readonly Road[] {
  let byCity = roadsByCity.get(state.roads);
  if (!byCity) {
    byCity = new Map();
    for (const road of state.roads) for (const id of road.cities) byCity.set(id, [...(byCity.get(id) ?? []), road]);
    roadsByCity.set(state.roads, byCity);
  }
  return byCity.get(cityId) ?? [];
}

const armyOwnersByTile = new WeakMap<GameState["armies"], Map<TileId, FactionId[]>>();

/** Whether an army of a faction at war with `owner` stands on or next to a road, cutting it. Scouts don't count. */
export function roadCut(state: GameState, road: Road, owner: FactionId): boolean {
  let byTile = armyOwnersByTile.get(state.armies);
  if (!byTile) {
    byTile = new Map();
    for (const army of Object.values(state.armies)) byTile.set(army.tile, [...(byTile.get(army.tile) ?? []), army.owner]);
    armyOwnersByTile.set(state.armies, byTile);
  }
  return road.watch.some((t) => byTile!.get(t)?.some((o) => atWar(state, owner, o)));
}

/**
 * A city's trade routes: by road to each city of the same owner (or of a
 * trade partner, see systems/diplomacy.ts) it's joined to, if both have
 * roads, and to each such port within sailing range, if both have ports.
 * Each end is paid as for its own routes. A siege at either end shuts a route; an enemy
 * army on a road or next to it cuts it (it's listed, paying nothing). Cities
 * joined by a road (their land borders) trade only by land, whether or not
 * they've built roads: the sea is for cities the roads don't join.
 */
export function tradeRoutes(state: GameState, city: City): TradeRoute[] {
  if (city.besiegedBy) return [];
  const routes: TradeRoute[] = [];
  const open = (id: CityId): City | null => {
    const other = state.cities[id];
    const partner = other && (other.owner === city.owner || trading(state, city.owner, other.owner));
    return other && partner && !other.besiegedBy ? other : null;
  };
  if (city.buildings.roads > 0) {
    for (const road of roadsOf(state, city.id)) {
      const id = road.cities[0] === city.id ? road.cities[1] : road.cities[0];
      const other = open(id);
      const level = other ? Math.min(city.buildings.roads, other.buildings.roads) : 0;
      if (!other || level === 0) continue;
      const cut = roadCut(state, road, city.owner);
      routes.push({ partner: id, by: "land", level, cut, gold: cut ? 0 : (other.population / 1000) * TRADE.roadGoldPer1000[level] });
    }
  }
  if (city.buildings.port > 0) {
    for (const [id, steps] of Object.entries(city.seaDistances)) {
      if (city.landNeighbours.includes(id)) continue;
      const other = open(id);
      const level = other ? Math.min(city.buildings.port, other.buildings.port) : 0;
      if (other && level > 0 && steps <= TRADE.seaRange[level]) {
        routes.push({ partner: id, by: "sea", level, cut: false, gold: (other.population / 1000) * TRADE.seaGoldPer1000[level] });
      }
    }
  }
  return routes;
}

/**
 * The share of a city's reach that is sea: its coast against its coast and
 * land together. A port's growth bonus is scaled by it, so a city with a
 * sliver of coast gets a sliver of the bonus.
 */
export function seaShare(state: GameState, city: City): number {
  const places = city.coast + cityTiles(state, city.id).length;
  return places > 0 ? city.coast / places : 0;
}

/**
 * Carrying-capacity growth: close to the full rate while the city is small,
 * slowing to zero as it nears capacity (late, by ECONOMY.growthCurve), and
 * negative if it's over capacity. A small city grows as if it had
 * ECONOMY.growthFloorPopulation people, but never past its capacity.
 */
export function populationGrowth(population: number, capacity: number, rate: number): number {
  if (capacity <= 0) return -population;
  // Over capacity (enslaved people moved in), it shrinks back as it always did.
  if (population >= capacity) return Math.round(rate * population * (1 - population / capacity));
  const growing = Math.max(population, ECONOMY.growthFloorPopulation);
  const room = 1 - (population / capacity) ** ECONOMY.growthCurve;
  return Math.min(capacity - population, Math.round(rate * growing * room));
}

/** Total gold a faction gains per turn. Besieged cities pay nothing. */
export function factionIncome(ctx: GameContext, state: GameState, factionId: FactionId): number {
  return citiesOf(state, factionId)
    .filter((city) => !city.besiegedBy)
    .reduce((sum, city) => sum + cityStats(ctx, state, city).gold, 0);
}

/** Total population across a faction's cities. */
export function factionPopulation(state: GameState, factionId: FactionId): number {
  return citiesOf(state, factionId).reduce((sum, city) => sum + city.population, 0);
}

/**
 * End-of-turn economy for one faction: every city adds its gold to the
 * treasury, then its population grows toward capacity. A besieged city is
 * cut off: no gold, no growth. `assume` stands in for each city's garrison
 * or taxes in its order (see cityStats).
 */
export function processCities(ctx: GameContext, state: GameState, factionId: FactionId, assume: OrderAssumptions = {}): GameState {
  let cities = state.cities;
  let income = 0;

  for (const city of citiesOf(state, factionId)) {
    if (city.besiegedBy) continue;
    const stats = cityStats(ctx, state, city, assume);
    income += stats.gold;
    cities = { ...cities, [city.id]: { ...city, population: Math.max(1, city.population + stats.growth) } };
  }

  return reportCutRoads(updateFaction({ ...state, cities }, factionId, (f) => ({ ...f, gold: f.gold + income })), factionId);
}

/**
 * Tells a faction when an enemy army cuts one of its trading roads, and when
 * it's clear again: once each, not every turn. Each city remembers which of
 * its roads were cut (`City.cutRoads`); a pair is reported once.
 */
function reportCutRoads(state: GameState, factionId: FactionId): GameState {
  let next = state;
  for (const city of citiesOf(state, factionId)) {
    const routes = tradeRoutes(state, city).filter((r) => r.by === "land");
    const cut = routes.filter((r) => r.cut).map((r) => r.partner);
    for (const id of cut) {
      if (!city.cutRoads.includes(id) && cityNumber(city.id) < cityNumber(id)) {
        next = addLog(next, `The road from ${city.name} to ${state.cities[id].name} is cut.`, { kind: "city", factions: [factionId] });
      }
    }
    for (const id of city.cutRoads) {
      if (routes.some((r) => r.partner === id && !r.cut) && cityNumber(city.id) < cityNumber(id)) {
        next = addLog(next, `The road from ${city.name} to ${state.cities[id].name} is open again.`, { kind: "city", factions: [factionId] });
      }
    }
    if (cut.length !== city.cutRoads.length || cut.some((id) => !city.cutRoads.includes(id))) {
      next = { ...next, cities: { ...next.cities, [city.id]: { ...next.cities[city.id], cutRoads: cut } } };
    }
  }
  return next;
}

// ---- Conquest -----------------------------------------------------------

/**
 * Hands a city, and all the land it claims, to a new owner. Any siege ends,
 * and its people resent the new owner (see systems/order.ts). A
 * captured capital stops being a capital: the old owner's largest remaining
 * city becomes its capital instead.
 */
export function captureCity(state: GameState, cityId: CityId, newOwner: FactionId): GameState {
  const city = state.cities[cityId];
  const territory = { ...state.territory };
  for (const [tile, claim] of Object.entries(state.territory)) {
    if (claim.cityId === cityId) territory[tile] = { ...claim, owner: newOwner };
  }
  const captured: GameState = {
    ...state,
    territory,
    cities: {
      ...state.cities,
      [cityId]: {
        ...city,
        owner: newOwner,
        isCapital: false,
        besiegedBy: null,
        besiegedSince: null,
        siegeWorks: 0,
        taxRate: "normal",
        // Its new owner starts with full stores.
        supplies: maxSupplies(city),
        // Buildings stand; whatever was being built or trained is lost.
        constructionQueue: [],
        recruitQueue: [],
        // The conqueror decides what becomes of it; the rebels choose no fate.
        unsettled: !isRebels(newOwner),
        cutRoads: [],
        unrestTurns: 0,
        cowedOn: null,
        formerOwner: city.owner,
        // Taking a city back from the rebels carries no conquest malus.
        conqueredOn: isRebels(city.owner) ? null : state.turn,
      },
    },
  };
  const lost = recordCityLost(captured, city.owner, newOwner);
  return city.isCapital ? moveCapital(capitalFell(lost, city, newOwner), city.owner) : lost;
}

/**
 * A capital has fallen, however it was lost: every city its owner still
 * holds is shaken (ORDER.capitalFell in systems/order.ts, fading from now).
 * A second fall restarts the clock rather than adding to it.
 */
function capitalFell(state: GameState, city: City, newOwner: FactionId): GameState {
  if (isRebels(city.owner) || citiesOf(state, city.owner).length === 0) return state;
  const next = updateFaction(state, city.owner, (f) => ({ ...f, capitalFellOn: state.turn }));
  const name = getFaction(state, city.owner)?.shortName ?? "Unknown";
  const factions = isRebels(newOwner) ? [city.owner] : [city.owner, newOwner];
  return addLog(next, `${city.name} has fallen: ${possessiveName(name)} cities are restless.`, {
    kind: "war",
    factions,
    major: true,
    chronicle: true,
  });
}

/** Notes the turn `loser` lost a city to `winner`: an AI losing cities to an enemy wants peace (see ai/diplomacy.ts). */
function recordCityLost(state: GameState, loser: FactionId, winner: FactionId): GameState {
  if (isRebels(loser) || isRebels(winner) || loser === winner) return state;
  const relation = relationOf(state, loser, winner);
  const key = pairKey(loser, winner);
  const noted: GameState = { ...state, relations: { ...state.relations, [key]: { ...relation, cityLost: { ...relation.cityLost, [loser]: state.turn } } } };
  return wrong(noted, winner, loser, OPINIONS.cityTaken);
}

/**
 * Makes a faction's largest city its capital, when it has none (its capital
 * has just fallen).
 */
function moveCapital(state: GameState, factionId: FactionId): GameState {
  const cities = citiesOf(state, factionId);
  if (cities.length === 0 || cities.some((c) => c.isCapital)) return state;
  const seat = [...cities].sort((a, b) => b.population - a.population || cityNumber(a.id) - cityNumber(b.id))[0];
  return setCapital(state, factionId, seat.id);
}

/** Whether a faction may make one of its cities its capital: any settled city of its own. Free, as often as it likes. */
export function canMoveCapital(state: GameState, factionId: FactionId, cityId: CityId): Check {
  const city = state.cities[cityId];
  if (!city || city.owner !== factionId) return { ok: false, reason: "That city isn't yours." };
  if (city.isCapital) return { ok: false, reason: `${city.name} is already your capital.` };
  if (city.unsettled) return { ok: false, reason: `Decide ${city.name}'s fate first.` };
  return { ok: true };
}

/**
 * Makes a city its owner's capital, and the old capital (if any) an ordinary
 * city. Only order (and the AI's garrison) follow the capital: stores depend
 * on the city's level alone, so they don't change.
 */
export function setCapital(state: GameState, factionId: FactionId, cityId: CityId): GameState {
  const cities = { ...state.cities };
  for (const city of citiesOf(state, factionId)) {
    if (city.isCapital) cities[city.id] = { ...city, isCapital: false };
  }
  const seat = cities[cityId];
  cities[cityId] = { ...seat, isCapital: true };
  const name = getFaction(state, factionId)?.shortName ?? "Unknown";
  return addLog({ ...state, cities }, `${possessiveName(name)} capital moves to ${seat.name}.`, {
    kind: "city",
    factions: [factionId],
  });
}

/** "Rome" → "Rome's", "Samnites" → "Samnites'". */
function possessiveName(name: string): string {
  return name.endsWith("s") ? `${name}'` : `${name}'s`;
}

/**
 * A faction with no cities left is out of the game: its armies disband and
 * its sieges end. A siege is only checked at the end of the besieger's turn,
 * and a fallen faction has no more turns, so without this a city it was
 * besieging would stay shut in for ever, with no one there to fight.
 */
export function eliminateIfDefeated(state: GameState, factionId: FactionId): GameState {
  const faction = getFaction(state, factionId);
  if (!faction || !faction.alive || citiesOf(state, factionId).length > 0) return state;

  const armies = Object.fromEntries(Object.entries(state.armies).filter(([, a]) => a.owner !== factionId));
  const scouts = Object.fromEntries(Object.entries(state.scouts).filter(([, s]) => s.owner !== factionId));
  // Its fleets go with it, and any army aboard.
  const fleets = Object.fromEntries(Object.entries(state.fleets).filter(([, f]) => f.owner !== factionId));
  const cities = { ...state.cities };
  const freed: City[] = [];
  for (const city of Object.values(state.cities)) {
    if (city.besiegedBy !== factionId) continue;
    cities[city.id] = { ...city, besiegedBy: null, besiegedSince: null, siegeWorks: 0, supplies: maxSupplies(city) };
    freed.push(city);
  }
  // Its diplomats go home, its offers lapse, and its pacts end with it.
  const diplomats = Object.fromEntries(Object.entries(state.diplomats).filter(([, d]) => d.owner !== factionId));
  const offers = state.offers.filter((o) => o.from !== factionId && o.to !== factionId);
  const relations = Object.fromEntries(
    Object.entries(state.relations).map(([key, r]) => [key, key.split("|").includes(factionId) ? { ...r, alliance: false, trade: false } : r]),
  );
  let next = updateFaction({ ...state, armies, scouts, fleets, cities, diplomats, offers, relations }, factionId, (f) => ({ ...f, alive: false }));
  next = addLog(next, `${faction.name} fell: its last city is lost.`, { kind: "war", factions: [factionId], major: true, chronicle: true });
  for (const city of freed) next = addLog(next, `The siege of ${city.name} is over.`, { kind: "siege", factions: [city.owner] });
  return next;
}
