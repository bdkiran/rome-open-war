import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { citiesOf, type GameState } from "@/core/state.js";
import { AI } from "@/data/ai.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { leaderOf, targetCost } from "@/ai/assess.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const newGame = (): GameState => createGame(ctx, map, ROMAN_WORLD);

/** The game with `owner` holding `count` cities in all, taken from factions other than it and `spare`. */
function withCities(state: GameState, owner: string, count: number, spare = ""): GameState {
  const cities = { ...state.cities };
  const others = Object.values(cities).filter((c) => c.owner !== owner && c.owner !== spare);
  for (const city of others.slice(0, Math.max(0, count - citiesOf(state, owner).length))) cities[city.id] = { ...city, owner };
  return { ...state, cities };
}

describe("the leader the AI turns on", () => {
  it("is nobody while no faction holds AI.leaderCities", () => {
    const state = newGame();
    const most = Math.max(...state.factions.map((f) => citiesOf(state, f.id).length));
    if (most < AI.leaderCities) assert.equal(leaderOf(state), null);
    assert.equal(leaderOf(withCities(state, "carthage", AI.leaderCities - 1)), leaderOf(state));
  });

  it("is the faction holding the most cities, strictly, once it holds AI.leaderCities", () => {
    const state = withCities(newGame(), "carthage", AI.leaderCities + 2);
    assert.equal(leaderOf(state), "carthage");
    // A tie at the top: nobody leads.
    const tied = withCities(state, "rome", AI.leaderCities + 2, "carthage");
    assert.equal(citiesOf(tied, "rome").length, citiesOf(tied, "carthage").length);
    assert.equal(leaderOf(tied), null);
  });

  it("makes the leader's cities look AI.leaderTargetWeight times as costly to take", () => {
    const state = withCities(newGame(), "carthage", AI.leaderCities + 2);
    const city = citiesOf(state, "carthage")[0];
    const usual = targetCost(state, city, 5, null);
    assert.ok(usual > 0);
    assert.equal(targetCost(state, city, 5, "carthage"), usual * AI.leaderTargetWeight);
    assert.equal(targetCost(state, city, 5, "rome"), usual);
  });
});
