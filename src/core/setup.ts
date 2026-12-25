import type { GameContext } from "@/core/context.js";
import { createRng, mix } from "@/core/rng.js";
import { citiesOf, type Army, type GameState, type Regiment } from "@/core/state.js";
import { ECONOMY } from "@/data/economy.js";
import { GAME_SETUP, STARTING_ARMIES, STARTING_GENERALS, STARTING_SCOUTS, VICTORY, type VictoryPreset } from "@/data/gameSetup.js";
import { DEFAULT_DIFFICULTY, type Difficulty } from "@/data/difficulty.js";
import { SCOUT } from "@/data/scouts.js";
import { DIPLOMAT } from "@/data/diplomacy.js";
import type { Scenario, ScenarioFaction } from "@/data/scenarios/types.js";
import { REBELS } from "@/data/rebels.js";
import { TERRAIN } from "@/data/terrain.js";
import { ARMY_RULES, UNITS, regimentSize } from "@/data/units.js";
import type { GameMap } from "@/map/mapEngine.js";
import type { TileId } from "@/map/topology.js";
import { recordHistory } from "@/systems/chronicle.js";
import { claimTerritory, createCity, drawRegions, mapTradeRoutes, measureCoasts } from "@/systems/cities.js";
import { newGeneral } from "@/systems/generals.js";

/**
 * Builds the starting state for a scenario: every faction's cities at their
 * historical locations, and its starting armies in its cities. No other
 * cities are ever created. The victory preset says how the game can be won.
 * The difficulty says how the AI treats the player and the strongest faction.
 * `playerFaction` is who the person plays (the scenario's human by default):
 * that faction becomes the human and every other one an AI.
 */
export function createGame(
  ctx: GameContext,
  map: GameMap,
  scenario: Scenario,
  options: { victory?: VictoryPreset; playerFaction?: string; difficulty?: Difficulty } = {},
): GameState {
  if (scenario.factions.length === 0) throw new Error("A game needs at least one faction");
  const factions = withPlayer(scenario.factions, options.playerFaction);

  let state: GameState = {
    turn: 1,
    factions: [
      ...factions.map(({ cities: _cities, general: _general, rivals, ...f }) => ({ ...f, rivals: [...rivals], alive: true, gold: ECONOMY.startingGold })),
      // The rebels hold no city at the start, and never take a turn.
      { id: REBELS.id, name: REBELS.name, shortName: REBELS.shortName, color: REBELS.color, culture: REBELS.culture, controller: "ai", rivals: [], alive: false, gold: 0 },
    ],
    currentFactionIndex: 0,
    tiles: map.tiles,
    territory: {},
    regions: {},
    roads: [],
    watchtowers: {},
    cities: {},
    armies: {},
    scouts: {},
    nextScoutNumber: 1,
    diplomats: {},
    nextDiplomatNumber: 1,
    // Every pair starts at peace with nothing signed: no entries (see relationOf).
    relations: {},
    offers: [],
    nextOfferNumber: 1,
    reputation: {},
    fleets: {},
    nextFleetNumber: 1,
    nextBoatNumber: 1,
    nextCityNumber: 1,
    nextArmyNumber: 1,
    nextRegimentNumber: 1,
    log: [],
    nextLogNumber: 1,
    battles: [],
    nextBattleNumber: 1,
    pendingAttack: null,
    difficulty: options.difficulty ?? DEFAULT_DIFFICULTY,
    mapSeed: scenario.seed,
    seed: scenario.seed,
    rngState: scenario.seed >>> 0,
    victory: { preset: options.victory ?? VICTORY.defaultPreset, keyCities: [], holding: null, rivalsDown: [], winner: null },
    history: [],
    chronicle: [],
  };

  state = mapTradeRoutes(ctx, drawRegions(ctx, measureCoasts(ctx, claimTerritory(ctx, placeCities(ctx, state, map, factions)))));
  const cities = Object.values(state.cities);
  const keyCities = (scenario.keyCities ?? []).map((name) => {
    const city = cities.find((c) => c.name === name);
    if (!city) throw new Error(`Key city ${name} isn't in the scenario`);
    return city.id;
  });
  state = { ...state, victory: { ...state.victory, keyCities } };
  return recordHistory(placeStartingArmies(state, factions));
}

/**
 * The scenario's factions with `player` as the only human. Without one, the
 * scenario's own controllers stand. The scenario data itself isn't changed.
 */
function withPlayer(factions: readonly ScenarioFaction[], player: string | undefined): readonly ScenarioFaction[] {
  if (player === undefined) return factions;
  if (!factions.some((f) => f.id === player)) throw new Error(`No faction ${player} in the scenario`);
  return factions.map((f) => ({ ...f, controller: f.id === player ? "human" : "ai" }));
}

/** The faction the start screen's "Random" entry gives for this seed: any of the scenario's, equally likely. */
export function randomFaction(scenario: Scenario, seed: number): string {
  const { factions } = scenario;
  return factions[Math.floor(createRng(seed).next() * factions.length)].id;
}

/**
 * Places each faction's cities at their real locations: capitals first, then
 * one city per faction per round. A location that falls on a sea tile moves
 * to the nearest land. A city closer than GAME_SETUP.minCitySpacing to one
 * already placed moves over land to the nearest tile that isn't, at most
 * GAME_SETUP.maxCityShift steps away, so their land doesn't overlap;
 * if there's none, as far from its neighbours as it can get, and they share
 * their land (claimTerritory). A city marked keepSite stays where it is.
 */
function placeCities(ctx: GameContext, state: GameState, map: GameMap, factions: readonly ScenarioFaction[]): GameState {
  if (!map.locate) throw new Error("This scenario places cities by location, but its map can't locate places");

  const ordered = factions.map((f) =>
    [...f.cities].sort((a, b) => Number(Boolean(b.capital)) - Number(Boolean(a.capital))),
  );
  const rounds = Math.max(...ordered.map((list) => list.length));

  let next = state;
  for (let round = 0; round < rounds; round++) {
    factions.forEach((faction, i) => {
      const city = ordered[i][round];
      if (!city) return;
      const real = nearestFreeLand(ctx, next, map.locate!(city.lon, city.lat));
      if (!real) {
        console.warn(`Couldn't place ${city.name}: no land near ${city.lon}, ${city.lat}`);
        return;
      }
      const tile = city.keepSite ? real : spacedTile(ctx, next, real);
      next = createCity(ctx, next, faction.id, tile, Boolean(city.capital), city.name, city.land, city);
    });
  }
  return next;
}

/**
 * Where to put a city whose real location is `real`: the nearest tile, over
 * land, that's at least GAME_SETUP.minCitySpacing from every city already
 * placed, at most GAME_SETUP.maxCityShift steps from `real`. Steps go to
 * adjacent land only, so a city never moves across the sea. If no tile is
 * that far, the one in reach that's farthest from its nearest neighbour (the
 * nearest such tile on a tie), so crowded cities still get what room they can.
 */
function spacedTile(ctx: GameContext, state: GameState, real: TileId): TileId {
  const cities = Object.values(state.cities).map((c) => c.tile);
  if (cities.length === 0) return real;
  const room = (t: TileId) => Math.min(GAME_SETUP.minCitySpacing, ...cities.map((c) => ctx.topology.distance(c, t)));

  let best = { tile: real, room: room(real) };
  const seen = new Set([real]);
  let frontier = [real];
  for (let step = 1; step <= GAME_SETUP.maxCityShift && best.room < GAME_SETUP.minCitySpacing; step++) {
    const next: TileId[] = [];
    for (const tile of frontier) {
      for (const n of ctx.topology.neighbors(tile)) {
        if (seen.has(n) || ctx.topology.distance(tile, n) !== 1 || !TERRAIN[state.tiles[n].terrain].passable) continue;
        seen.add(n);
        next.push(n);
      }
    }
    // Tiles in reach at this many steps, in a fixed order; a nearer tile wins a tie.
    for (const tile of next.sort()) {
      if (cities.includes(tile)) continue;
      const r = room(tile);
      if (r > best.room) best = { tile, room: r };
    }
    frontier = next;
  }
  return best.tile;
}

/** The closest passable tile without a city, searching outward from `tile`. */
function nearestFreeLand(ctx: GameContext, state: GameState, tile: TileId | null): TileId | null {
  if (!tile) return null;
  const taken = new Set(Object.values(state.cities).map((c) => c.tile));
  const seen = new Set([tile]);
  const queue = [tile];
  while (queue.length > 0) {
    const t = queue.shift()!;
    if (TERRAIN[state.tiles[t].terrain].passable && !taken.has(t)) return t;
    for (const n of ctx.topology.neighbors(t)) {
      if (!seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  return null;
}

/**
 * Gives every faction its free starting armies, ready to move: one in its
 * capital, led by its starting general (STARTING_GENERALS), and a garrison
 * in each of its other cities (STARTING_ARMIES). Its starting scouts
 * (STARTING_SCOUTS) ride out from the capital too, and its diplomat
 * (DIPLOMAT.starting). A faction the scenario gives a historical general
 * (ScenarioFaction.general) starts with him instead of a random one.
 */
function placeStartingArmies(state: GameState, scenario: readonly ScenarioFaction[]): GameState {
  let next = state;
  for (const faction of next.factions) {
    for (const city of citiesOf(next, faction.id)) {
      const plan = city.isCapital ? STARTING_ARMIES.capital : STARTING_ARMIES.city;
      const regiments: Regiment[] = [];
      for (const { unit, regiments: count } of plan) {
        for (let i = 0; i < count; i++) {
          regiments.push({
            id: `reg${next.nextRegimentNumber + regiments.length}`,
            unit,
            tier: 1,
            soldiers: regimentSize(unit),
            experience: 0,
            movementLeft: UNITS[unit].movement,
            pinned: false,
          });
        }
      }
      if (city.isCapital) {
        // Each general's name and trait are rolled from the map seed, so a seed always makes the same game.
        const rng = createRng(mix(next.seed, next.nextRegimentNumber));
        for (let i = 0; i < STARTING_GENERALS; i++) {
          const general = newGeneral({ ...next, nextRegimentNumber: next.nextRegimentNumber + regiments.length }, rng, faction.id);
          const known = i === 0 ? scenario.find((f) => f.id === faction.id)?.general : undefined;
          const historical = known && {
            name: known.name, traits: [known.trait], command: known.command, authority: known.authority, loyalty: known.loyalty, born: next.turn, age: known.age,
          };
          regiments.push({ ...general, ...(historical ? { general: historical } : {}), movementLeft: UNITS.bodyguard.movement });
        }
        for (let i = 0; i < STARTING_SCOUTS; i++) {
          const id = `scout${next.nextScoutNumber}`;
          next = {
            ...next,
            scouts: { ...next.scouts, [id]: { id, owner: faction.id, tile: city.tile, movementLeft: SCOUT.movement } },
            nextScoutNumber: next.nextScoutNumber + 1,
          };
        }
        for (let i = 0; i < DIPLOMAT.starting; i++) {
          const id = `diplomat${next.nextDiplomatNumber}`;
          next = {
            ...next,
            diplomats: { ...next.diplomats, [id]: { id, owner: faction.id, tile: city.tile, movementLeft: DIPLOMAT.movement } },
            nextDiplomatNumber: next.nextDiplomatNumber + 1,
          };
        }
      }
      if (regiments.length === 0) continue;

      const army: Army = { id: `army${next.nextArmyNumber}`, owner: faction.id, tile: city.tile, regiments, destination: null };
      next = {
        ...next,
        armies: { ...next.armies, [army.id]: army },
        nextArmyNumber: next.nextArmyNumber + 1,
        nextRegimentNumber: next.nextRegimentNumber + regiments.length,
      };
    }
  }
  return next;
}
