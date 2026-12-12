/**
 * Every city trains militia. Spearmen, archers and cavalry each need their
 * own building, whose level is the best tier the city can train: basic,
 * advanced, then elite.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { armyAt, type City, type GameState } from "@/core/state.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { regimentSize, TIERS, UNITS } from "@/data/units.js";
import { canMerge, mergeRegiments, regimentCost, upkeepFor, wholeGold } from "@/systems/armies.js";
import { buildingAvailable } from "@/systems/buildings.js";
import { canRetrain, canTrain, retrainCost, trainableOptions, trainableUnits } from "@/systems/recruitment.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };

function newGame(): GameState {
  return createGame(ctx, map, ROMAN_WORLD);
}

const cityNamed = (state: GameState, name: string) => Object.values(state.cities).find((c) => c.name === name)!;
const withCity = (state: GameState, city: City): GameState => ({ ...state, cities: { ...state.cities, [city.id]: city } });
const withBuildings = (city: City, levels: Partial<City["buildings"]>): City => ({ ...city, buildings: { ...city.buildings, ...levels } });

describe("recruitment", () => {
  it("lets a new city train only militia", () => {
    const state = newGame();
    for (const city of Object.values(state.cities)) assert.deepEqual(trainableUnits(city), ["militia"], city.name);
    const ariminum = cityNamed(state, "Ariminum");
    assert.equal(canTrain(ctx, state, "rome", ariminum.id, "militia").ok, true);
    const spearmen = canTrain(ctx, state, "rome", ariminum.id, "spearmen");
    assert.equal(spearmen.ok, false);
    assert.match(spearmen.ok ? "" : spearmen.reason, /Barracks/);
  });

  it("trains basic spearmen and swordsmen with a Barracks, even in a level-1 city", () => {
    const ariminum = cityNamed(newGame(), "Ariminum");
    assert.equal(ariminum.buildings.government, 1);
    const withYard = withBuildings(ariminum, { barracks: 1 });
    assert.deepEqual(trainableOptions(withYard), [
      { unit: "militia", tier: 1 },
      { unit: "spearmen", tier: 1 },
      { unit: "swordsmen", tier: 1 },
    ]);
  });

  it("gives each building its own units, and each level the next tier", () => {
    const roma = cityNamed(newGame(), "Roma");
    const built = withBuildings(roma, { barracks: 3, archeryRange: 2, stables: 1 });
    assert.deepEqual(trainableOptions(built), [
      { unit: "militia", tier: 1 },
      { unit: "spearmen", tier: 1 },
      { unit: "spearmen", tier: 2 },
      { unit: "spearmen", tier: 3 },
      { unit: "swordsmen", tier: 1 },
      { unit: "swordsmen", tier: 2 },
      { unit: "swordsmen", tier: 3 },
      { unit: "skirmishers", tier: 1 },
      { unit: "skirmishers", tier: 2 },
      { unit: "archers", tier: 1 },
      { unit: "archers", tier: 2 },
      { unit: "cavalry", tier: 1 },
    ]);
  });

  it("charges each tier its gold and upkeep, and the same people", () => {
    for (const tier of [1, 2, 3] as const) {
      const cost = regimentCost("spearmen", tier);
      assert.equal(cost.gold, wholeGold(regimentSize("spearmen") * UNITS.spearmen.goldPerSoldier * TIERS[tier].cost));
      assert.equal(cost.population, regimentSize("spearmen"));
      assert.equal(upkeepFor("spearmen", 180, tier), 180 * UNITS.spearmen.upkeep * TIERS[tier].cost);
    }
    assert.deepEqual([1, 2, 3].map((t) => regimentCost("spearmen", t as 1 | 2 | 3).gold), [180, 270, 378]);
  });

  it("retrains a regiment at its own tier, only where its building is at that level", () => {
    let state = newGame();
    const ariminum = cityNamed(state, "Ariminum");
    const garrison = armyAt(state, ariminum.tile)!;
    const elite = { ...garrison.regiments[0], unit: "spearmen" as const, tier: 3 as const, soldiers: 90 };
    const militia = { ...garrison.regiments[0], id: "m", unit: "militia" as const, tier: 1 as const, soldiers: 100 };
    state = { ...state, armies: { ...state.armies, [garrison.id]: { ...garrison, regiments: [elite, militia] } } };
    const refused = canRetrain(state, "rome", ariminum.id, [elite.id]);
    assert.equal(refused.ok, false);
    assert.match(refused.ok ? "" : refused.reason, /Legion camp/);
    assert.equal(canRetrain(state, "rome", ariminum.id, [militia.id]).ok, true, "militia retrain anywhere");
    state = withCity(state, withBuildings(state.cities[ariminum.id], { government: 3, barracks: 3 }));
    assert.equal(canRetrain(state, "rome", ariminum.id, [elite.id]).ok, true);
    assert.equal(retrainCost(elite), Math.ceil(90 * UNITS.spearmen.goldPerSoldier * TIERS[3].cost));
  });

  it("trains from a city down to 400 people, and no lower", () => {
    const state = newGame();
    const ariminum = cityNamed(state, "Ariminum");
    const size = regimentSize("militia");
    const at = (people: number) => withCity(state, { ...ariminum, population: people, recruitQueue: [] });
    assert.equal(canTrain(ctx, at(400 + size), "rome", ariminum.id, "militia").ok, true);
    const short = canTrain(ctx, at(400 + size - 1), "rome", ariminum.id, "militia");
    assert.equal(short.ok, false);
    assert.match(short.ok ? "" : short.reason, /can't spare/);
  });

  it("merges only regiments of the same unit and tier", () => {
    let state = newGame();
    const roma = cityNamed(state, "Roma");
    const army = armyAt(state, roma.tile)!;
    const base = army.regiments[0];
    const regiments = [
      { ...base, id: "a", unit: "spearmen" as const, tier: 1 as const, soldiers: 100 },
      { ...base, id: "b", unit: "spearmen" as const, tier: 2 as const, soldiers: 100 },
      { ...base, id: "c", unit: "spearmen" as const, tier: 2 as const, soldiers: 100 },
    ];
    state = { ...state, armies: { ...state.armies, [army.id]: { ...army, regiments } } };
    const merged = mergeRegiments(state, army.id).armies[army.id].regiments;
    assert.deepEqual(
      merged.map((r) => `${r.tier}:${r.soldiers}`).sort(),
      ["1:100", "2:180", "2:20"],
    );
  });

  it("never merges generals' bodyguards, however worn down: each is his general's alone", () => {
    let state = newGame();
    const roma = cityNamed(state, "Roma");
    const army = armyAt(state, roma.tile)!;
    const base = army.regiments[0];
    const guard = (id: string, name: string) => ({ ...base, id, unit: "bodyguard" as const, tier: 1 as const, soldiers: 20, general: { name, traits: [], command: 0, authority: 0, loyalty: 6, born: 0, age: 30 } });
    state = { ...state, armies: { ...state.armies, [army.id]: { ...army, regiments: [guard("g1", "Primus"), guard("g2", "Secundus")] } } };
    assert.equal(canMerge(state.armies[army.id]), false);
    const merged = mergeRegiments(state, army.id).armies[army.id].regiments;
    assert.deepEqual(merged.map((r) => r.general?.name), ["Primus", "Secundus"]);
  });
});

describe("unit buildings", () => {
  it("build their first level in any city, and later levels only as the city grows", () => {
    let state = newGame();
    const ariminum = cityNamed(state, "Ariminum"); // level 1
    for (const b of ["barracks", "archeryRange", "stables"] as const) assert.equal(buildingAvailable(state, ariminum.id, b), true, b);
    state = withCity(state, withBuildings(ariminum, { barracks: 1 }));
    assert.equal(buildingAvailable(state, ariminum.id, "barracks"), false, "level 2 needs a level-2 city");
    state = withCity(state, withBuildings(state.cities[ariminum.id], { government: 2 }));
    assert.equal(buildingAvailable(state, ariminum.id, "barracks"), true);
  });
});
