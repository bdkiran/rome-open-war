import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { citiesOf, pairKey, relationOf, type GameState } from "@/core/state.js";
import { AI } from "@/data/ai.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { targetCost, warTargets } from "@/ai/assess.js";
import { attitudeTo } from "@/ai/attitude.js";
import { leaderOf } from "@/systems/opinions.js";
import { DIFFICULTIES, USUAL_ATTITUDE, type Difficulty } from "@/data/difficulty.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const LEVELS = Object.keys(DIFFICULTIES) as Difficulty[];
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

  it("draws the AI to its cities, at every difficulty", () => {
    const led = withCities(newGame(), "carthage", AI.leaderCities + 2);
    const city = citiesOf(led, "carthage")[0];
    for (const difficulty of LEVELS) {
      const state = { ...led, difficulty };
      // The same city, with nobody leading.
      const level = { ...withCities(state, "rome", AI.leaderCities + 2, "carthage"), difficulty };
      const usual = targetCost(level, city, 5);
      assert.ok(usual > 0);
      assert.equal(targetCost(state, city, 5), usual * DIFFICULTIES[difficulty].leader.targetWeight!);
    }
  });
});

describe("on Hard, an AI", () => {
  /** A neighbour with a third of Rome's soldiers: too weak to attack it on Easy, strong enough on Hard. */
  const game = (difficulty: Difficulty): { state: GameState; soldiers: Map<string, number> } => ({
    state: createGame(ctx, map, ROMAN_WORLD, { difficulty }),
    soldiers: new Map([["rome", 3000], ["samnites", 1000], ["carthage", 3000]]),
  });

  it("goes to war with the player when it wouldn't with anyone else", () => {
    const easy = game("easy");
    const hard = game("hard");
    assert.equal(warTargets(ctx, easy.state, "samnites", easy.soldiers).includes("rome"), false);
    assert.equal(warTargets(ctx, hard.state, "samnites", hard.soldiers).includes("rome"), true);
    // The same neighbours with the person playing Carthage: Rome is anyone else.
    const other = createGame(ctx, map, ROMAN_WORLD, { difficulty: "hard", playerFaction: "carthage" });
    assert.equal(warTargets(ctx, other, "samnites", hard.soldiers).includes("rome"), false);
  });

  it("still leaves an ally alone", () => {
    const { state, soldiers } = game("hard");
    const allies = { ...state, relations: { [pairKey("rome", "samnites")]: { ...relationOf(state, "rome", "samnites"), alliance: true } } };
    assert.equal(warTargets(ctx, allies, "samnites", soldiers).includes("rome"), false);
  });
});

describe("the AI's attitude, by difficulty", () => {
  const at = (state: GameState, difficulty: Difficulty): GameState => ({ ...state, difficulty });

  it("is the usual one to anyone but the player and the leader", () => {
    const state = withCities(newGame(), "carthage", AI.leaderCities + 2);
    for (const difficulty of LEVELS) assert.deepEqual(attitudeTo(at(state, difficulty), "samnites"), USUAL_ATTITUDE);
  });

  it("follows whichever faction the person plays", () => {
    const state = createGame(ctx, map, ROMAN_WORLD, { playerFaction: "carthage", difficulty: "hard" });
    assert.deepEqual(attitudeTo(state, "carthage"), { ...USUAL_ATTITUDE, ...DIFFICULTIES.hard.player });
    assert.deepEqual(attitudeTo(state, "samnites"), USUAL_ATTITUDE);
  });

  it("takes the harsher value of the two for a player who leads", () => {
    const state = withCities(newGame(), "rome", AI.leaderCities + 4);
    for (const difficulty of LEVELS) {
      const { player, leader } = DIFFICULTIES[difficulty];
      const both = attitudeTo(at(state, difficulty), "rome");
      assert.equal(both.warStrength, Math.min(player.warStrength ?? 1, leader.warStrength ?? 1));
      assert.equal(both.targetWeight, Math.min(player.targetWeight ?? 1, leader.targetWeight ?? 1));
    }
  });
});
