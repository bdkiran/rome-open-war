/** The Overview's Cities tab (which cities are idle, how it sorts), and what a building's next level says it adds. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyAction } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { citiesOf, type City, type GameState } from "@/core/state.js";
import { BUILDING_EFFECTS, BUILDING_ORDER, BUILDINGS } from "@/data/buildings.js";
import { CULTURES, unitName } from "@/data/cultures.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { buildingAvailable } from "@/systems/buildings.js";
import { buildingGain } from "@/ui/buildingGains.js";
import { citiesTable, DEFAULT_CITY_SORT, isIdle, nextCitySort, type CitySort } from "@/ui/citiesTable.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const newGame = (): GameState => createGame(ctx, map, ROMAN_WORLD);

/** Rome's cities in the order the table lists them. */
function listed(state: GameState, sort: CitySort): City[] {
  return [...citiesTable(ctx, state, "rome", sort).matchAll(/data-open-city="([^"]+)"/g)].map((m) => state.cities[m[1]]);
}

/** The game with Rome building something in its capital. */
function capitalBuilding(): { state: GameState; capital: City } {
  const start = newGame();
  const state = { ...start, factions: start.factions.map((f) => (f.id === "rome" ? { ...f, gold: 5000 } : f)) };
  const capital = citiesOf(state, "rome").find((c) => c.isCapital)!;
  const building = BUILDING_ORDER.find((b) => buildingAvailable(state, capital.id, b))!;
  const result = applyAction(ctx, state, "rome", { type: "build", cityId: capital.id, building });
  assert.ok(result.ok);
  return { state: result.state, capital };
}

describe("the Cities tab", () => {
  it("lists each of the player's cities once", () => {
    const state = newGame();
    const ids = listed(state, DEFAULT_CITY_SORT).map((c) => c.id).sort();
    assert.deepEqual(ids, citiesOf(state, "rome").map((c) => c.id).sort());
  });

  it("puts idle cities first", () => {
    const { state, capital } = capitalBuilding();
    assert.equal(isIdle(state, state.cities[capital.id]), false);
    const order = listed(state, DEFAULT_CITY_SORT);
    assert.equal(order.at(-1)!.id, capital.id);
    assert.ok(order.slice(0, -1).every((c) => isIdle(state, c)));
  });

  it("doesn't call a besieged city idle", () => {
    const state = newGame();
    const city = citiesOf(state, "rome")[0];
    assert.ok(isIdle(state, city));
    assert.equal(isIdle(state, { ...city, besiegedBy: "carthage" }), false);
  });

  it("sorts numbers downwards first, names upwards, and turns round on a second click", () => {
    const people = nextCitySort(DEFAULT_CITY_SORT, "people");
    assert.deepEqual(people, { column: "people", descending: true });
    const sizes = listed(newGame(), people).map((c) => c.population);
    assert.deepEqual(sizes, [...sizes].sort((a, b) => b - a));
    assert.deepEqual(nextCitySort(people, "people"), { column: "people", descending: false });
    assert.deepEqual(nextCitySort(people, "name"), { column: "name", descending: false });
  });
});

describe("what a building's next level adds", () => {
  it("has words for every building, level and culture", () => {
    const state = newGame();
    const city = citiesOf(state, "rome")[0];
    for (const culture of CULTURES)
      for (const building of BUILDING_ORDER)
        for (let level = 1; level <= BUILDINGS[building].levels.length; level++) {
          const gain = buildingGain(state, city, culture, building, level);
          assert.ok(gain.length > 0 && !/NaN|undefined/.test(gain), `${culture} ${building} ${level}: "${gain}"`);
        }
  });

  it("counts only what the level adds, and names the culture's own troops", () => {
    const state = newGame();
    const city = citiesOf(state, "rome")[0];
    const { templeOrder } = BUILDING_EFFECTS;
    assert.equal(buildingGain(state, city, "roman", "temple", 2), `+${templeOrder[2] - templeOrder[1]} order`);
    assert.ok(buildingGain(state, city, "roman", "barracks", 1).includes(unitName("roman", "swordsmen", 1)));
  });
});
