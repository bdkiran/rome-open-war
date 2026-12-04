/** Playing a faction other than Rome: the chosen faction is the only human, and the game runs as before. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GameContext } from "@/core/context.js";
import { createGame, randomFaction } from "@/core/setup.js";
import type { GameState } from "@/core/state.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { simulate } from "../tools/simulation.js";
import { brokenRules } from "./invariants.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const humans = (s: GameState) => s.factions.filter((f) => f.controller === "human").map((f) => f.id);

describe("playing any faction", () => {
  it("makes the chosen faction the only human, and Rome an AI", () => {
    const s = createGame(ctx, map, ROMAN_WORLD, { playerFaction: "carthage" });
    assert.deepEqual(humans(s), ["carthage"]);
    assert.equal(s.factions.find((f) => f.id === "rome")?.controller, "ai");
    assert.equal(ROMAN_WORLD.factions.find((f) => f.id === "rome")?.controller, "human", "the scenario is unchanged");
    assert.deepEqual(brokenRules(s), []);
  });

  it("defaults to the scenario's own player", () => {
    assert.deepEqual(humans(createGame(ctx, map, ROMAN_WORLD)), ["rome"]);
  });

  it("refuses a faction that isn't in the scenario", () => {
    assert.throws(() => createGame(ctx, map, ROMAN_WORLD, { playerFaction: "atlantis" }));
  });

  it("rolls Random from the seed: the same seed, the same faction, and every faction possible", () => {
    assert.equal(randomFaction(ROMAN_WORLD, 42), randomFaction(ROMAN_WORLD, 42));
    const rolled = new Set(Array.from({ length: 400 }, (_, seed) => randomFaction(ROMAN_WORLD, seed)));
    assert.equal(rolled.size, ROMAN_WORLD.factions.length);
  });

  it("plays 40 turns cleanly as Carthage, with Rome run by the AI", () => {
    const broken: string[] = [];
    const result = simulate({ turns: 40, playerFaction: "carthage", freeze: true, onRound: (s) => broken.push(...brokenRules(s)) });
    broken.push(...brokenRules(result.state));
    assert.deepEqual(result.invalid, [], "the AI issued invalid orders");
    assert.deepEqual(result.stuck, [], "an AI turn never ended");
    assert.deepEqual(broken.slice(0, 10), [], "the game state broke the rules");
    assert.ok(result.state.turn > 40 || result.winner, "the game reached turn 40");
    assert.ok(result.actionsByType.endTurn > 0);
    const rome = result.state.factions.find((f) => f.id === "rome")!;
    assert.equal(rome.controller, "ai");
  });
});
