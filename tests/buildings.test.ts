/** Which buildings a city can build next: what the Construction tab lists. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { updateFaction, type City, type GameState } from "@/core/state.js";
import { BUILDING_EFFECTS, LEVEL_POPULATION } from "@/data/buildings.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { buildingAvailable, canBuild } from "@/systems/buildings.js";
import { cityStats, mineableTiles, plainsTiles, populationGrowth, seaShare } from "@/systems/cities.js";
import { ECONOMY } from "@/data/economy.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };

function newGame(): GameState {
  return createGame(ctx, map, ROMAN_WORLD);
}

function cityNamed(state: GameState, name: string): City {
  return Object.values(state.cities).find((c) => c.name === name)!;
}

function withCity(state: GameState, city: City): GameState {
  return { ...state, cities: { ...state.cities, [city.id]: city } };
}

describe("buildingAvailable", () => {
  it("offers a mine only where there are enough hills or mountains to dig", () => {
    const state = newGame();
    const min = BUILDING_EFFECTS.mineMinTiles;
    const enough = Object.values(state.cities).find((c) => mineableTiles(state, c.id) === min)!;
    const tooFew = Object.values(state.cities).find((c) => mineableTiles(state, c.id) === min - 1)!;
    const flat = Object.values(state.cities).find((c) => mineableTiles(state, c.id) === 0)!;
    assert.equal(buildingAvailable(state, enough.id, "mine"), true);
    assert.equal(buildingAvailable(state, tooFew.id, "mine"), false);
    assert.equal(buildingAvailable(state, flat.id, "mine"), false);
  });

  it("refuses a mine below the minimum, whatever the gold", () => {
    const state = newGame();
    const tooFew = Object.values(state.cities).find((c) => mineableTiles(state, c.id) === BUILDING_EFFECTS.mineMinTiles - 1)!;
    const rich = { ...state, factions: state.factions.map((f) => (f.id === tooFew.owner ? { ...f, gold: 10000 } : f)) };
    assert.equal(canBuild(rich, tooFew.owner, tooFew.id, "mine").ok, false);
  });

  it("holds back a building's next level until the city reaches it", () => {
    let state = newGame();
    const ariminum = cityNamed(state, "Ariminum"); // a level-1 city
    assert.equal(buildingAvailable(state, ariminum.id, "walls"), true);
    state = withCity(state, { ...ariminum, buildings: { ...ariminum.buildings, walls: 1 } });
    assert.equal(buildingAvailable(state, ariminum.id, "walls"), false);
  });

  it("offers the next government only once the city has the people", () => {
    let state = newGame();
    const ariminum = cityNamed(state, "Ariminum");
    const needed = LEVEL_POPULATION[2];
    state = withCity(state, { ...ariminum, population: needed - 1 });
    assert.equal(buildingAvailable(state, ariminum.id, "government"), false);
    state = withCity(state, { ...ariminum, population: needed });
    assert.equal(buildingAvailable(state, ariminum.id, "government"), true);
  });

  it("offers a building's next level only once the queued one is finished", () => {
    let state = updateFaction(newGame(), "rome", (f) => ({ ...f, gold: 10000 }));
    const roma = cityNamed(state, "Roma");
    assert.ok(roma.buildings.government >= 2 && roma.buildings.farms === 0, "Roma can take farms 2");
    state = withCity(state, { ...roma, constructionQueue: [{ building: "farms", level: 1, turnsLeft: 2, cost: 130 }] });
    assert.equal(buildingAvailable(state, roma.id, "farms"), false);
    const check = canBuild(state, "rome", roma.id, "farms");
    assert.match(check.ok ? "" : check.reason, /Finish the Fields first/);
    state = withCity(state, { ...roma, buildings: { ...roma.buildings, farms: 1 }, constructionQueue: [] });
    assert.equal(buildingAvailable(state, roma.id, "farms"), true);
  });

  it("still offers a building the faction can't afford, which canBuild then refuses", () => {
    const state = updateFaction(newGame(), "rome", (f) => ({ ...f, gold: 0 }));
    const roma = cityNamed(state, "Roma");
    assert.equal(buildingAvailable(state, roma.id, "walls"), true);
    const check = canBuild(state, "rome", roma.id, "walls");
    assert.equal(check.ok, false);
    assert.match(check.ok ? "" : check.reason, /^Costs /);
  });
});

describe("ports and roads", () => {
  it("offers a port only to a city with sea on its coast, and roads to any", () => {
    const state = newGame();
    const coastal = Object.values(state.cities).find((c) => c.coast > 0)!;
    const inland = Object.values(state.cities).find((c) => c.coast === 0)!;
    assert.equal(buildingAvailable(state, coastal.id, "port"), true);
    assert.equal(buildingAvailable(state, inland.id, "port"), false);
    assert.equal(buildingAvailable(state, coastal.id, "roads"), true);
    assert.equal(buildingAvailable(state, inland.id, "roads"), true);
  });

  it("offers a port to every city whose land touches the sea, even beyond its fishing grounds", () => {
    const state = newGame();
    for (const city of Object.values(state.cities)) {
      assert.ok(city.coast >= city.fishingGrounds, `${city.name}'s coast includes its fishing grounds`);
      assert.equal(buildingAvailable(state, city.id, "port"), city.coast > 0, city.name);
    }
  });

  it("scales a port's growth by the city's share of sea, on top of its farms", () => {
    let state = newGame();
    const city = Object.values(state.cities).find((c) => c.coast > 0)!;
    const base = cityStats(ctx, state, city).growthRate;
    const withBoth = { ...city, buildings: { ...city.buildings, farms: 1, port: 1 } };
    state = withCity(state, withBoth);
    const share = seaShare(state, withBoth);
    assert.ok(share > 0 && share < 1);
    const expected = base * (1 + BUILDING_EFFECTS.farmsGrowth[1] + BUILDING_EFFECTS.portGrowth[1] * share);
    assert.ok(Math.abs(cityStats(ctx, state, withBoth).growthRate - expected) < 1e-12);
  });
});

describe("gold from farms", () => {
  it("adds gold for every plains tile with farms, and for every fishing ground with a port, before taxes", () => {
    let state = newGame();
    const city = Object.values(state.cities).find((c) => c.coast > 0 && plainsTiles(state, c.id) > 0)!;
    const before = cityStats(ctx, state, city).income;
    for (const level of [1, 2, 3] as const) {
      const built = { ...city, taxRate: "high" as const, buildings: { ...city.buildings, farms: level, port: level, market: 1 } };
      state = withCity(state, built);
      const income = cityStats(ctx, state, built).income;
      assert.equal(income.farms, Math.round(plainsTiles(state, city.id) * BUILDING_EFFECTS.farmsGoldPerPlainsTile[level]));
      assert.equal(income.port, Math.round(city.fishingGrounds * BUILDING_EFFECTS.portGoldPerFishingGround[level]));
      assert.ok(income.port > 0);
      assert.equal(income.subtotal, before.subtotal + income.farms + income.port);
      assert.equal(income.total, Math.round((income.subtotal + income.trade * income.tradeMarket) * income.taxes));
    }
  });

  it("gives no farm gold to a city with no plains, and none from farms or trade unbuilt", () => {
    const state = newGame();
    const noPlains = Object.values(state.cities).find((c) => plainsTiles(state, c.id) === 0)!;
    assert.equal(cityStats(ctx, state, { ...noPlains, buildings: { ...noPlains.buildings, farms: 3 } }).income.farms, 0);
    for (const city of Object.values(state.cities)) {
      const income = cityStats(ctx, state, city).income;
      assert.equal(income.farms + income.trade, 0, city.name);
    }
  });
});

describe("population growth", () => {
  const floor = ECONOMY.growthFloorPopulation;

  it("lets a city drained to a few hundred people grow as if it had the floor", () => {
    assert.equal(populationGrowth(100, 20000, 0.05), Math.round(0.05 * floor * (1 - 100 / 20000)));
    assert.ok(populationGrowth(100, 20000, 0.05) >= 9 * Math.round(0.05 * 100), "about ten times what 100 people would manage");
  });

  it("leaves larger cities alone, and never grows a city past its capacity", () => {
    assert.equal(populationGrowth(5000, 20000, 0.05), Math.round(0.05 * 5000 * (1 - 0.25 ** ECONOMY.growthCurve)));
    assert.equal(populationGrowth(990, 1000, 2), 10, "stops at capacity");
    assert.ok(populationGrowth(9000, 8000, 0.05) < 0, "over capacity still shrinks");
  });
});
