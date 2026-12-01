/** The minimum population: nothing takes a city below ECONOMY.minCityPopulation. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { citiesOf, type City, type GameState } from "@/core/state.js";
import { ECONOMY } from "@/data/economy.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { settleCity, settlementOutcome } from "@/systems/conquest.js";
import { riot } from "@/systems/order.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const FLOOR = ECONOMY.minCityPopulation;

/** A new game with Rome's second city set to `people` and marked as just taken. */
function smallRomanCity(people: number): { state: GameState; city: City } {
  const state = createGame(ctx, map, ROMAN_WORLD);
  const city: City = { ...citiesOf(state, "rome")[1], population: people, unsettled: true };
  return { state: { ...state, cities: { ...state.cities, [city.id]: city } }, city };
}

describe("the minimum population", () => {
  it("stops extermination and enslavement at the minimum, and moves only the people it can spare", () => {
    for (const choice of ["exterminate", "enslave"] as const) {
      const { state, city } = smallRomanCity(FLOOR + 100);
      const outcome = settlementOutcome(state, city, choice);
      assert.ok(outcome.moved + outcome.lost <= 100, `${choice}: ${outcome.moved} moved, ${outcome.lost} lost`);
      const after = settleCity(state, "rome", city.id, choice);
      assert.equal(after.cities[city.id].population, FLOOR + 100 - outcome.moved - outcome.lost);
      assert.ok(after.cities[city.id].population >= FLOOR);
    }
  });

  it("still kills 40% of a city with people to spare", () => {
    const { state, city } = smallRomanCity(5000);
    assert.equal(settlementOutcome(state, city, "exterminate").lost, 2000);
  });

  it("stops a riot at the minimum, and never takes people from a city already at it", () => {
    const { state, city } = smallRomanCity(FLOOR);
    assert.equal(riot(state, city).cities[city.id].population, FLOOR);
  });
});
