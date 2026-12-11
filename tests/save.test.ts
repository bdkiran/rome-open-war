/** Saved games: a game saved and loaded plays on exactly as if it never stopped, and bad saves are refused. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { currentFaction } from "@/core/state.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { deserialize, SAVE_VERSION, saveLabel, serialize } from "@/game/save.js";
import { simulate } from "../tools/simulation.js";

const SCENARIO = ROMAN_WORLD.name;

describe("save and load", () => {
  it("a game saved at turn 50 and loaded plays on as if it never stopped", () => {
    // A seed in which Rome still stands at turn 50 and nobody has won by 60 (a won game stops early).
    const options = { seed: 1, garrison: true };
    const saved = simulate({ ...options, turns: 49 }).state;
    assert.equal(saved.turn, 50);
    assert.equal(currentFaction(saved).controller, "human", "saved at the start of the player's turn");

    const json = serialize(saved, SCENARIO);
    const loaded = deserialize(json, SCENARIO);
    assert.ok(loaded.ok, loaded.ok ? "" : loaded.reason);
    assert.deepEqual(loaded.save.state, saved);
    assert.equal(saveLabel(loaded.save), "Rome · 169 BC · turn 50");

    const resumed = simulate({ ...options, turns: 60, from: loaded.save.state }).state;
    const straight = simulate({ ...options, turns: 60 }).state;
    assert.equal(straight.turn, 61);
    assert.deepEqual(resumed, straight);
    // Well within the browser's usual 5 MB of storage.
    assert.ok(serialize(straight, SCENARIO).length < 2_000_000, "a save at turn 60 is under 2 MB");
  });

  it("refuses a save from another version", () => {
    const { state } = simulate({ turns: 1 });
    const save = JSON.parse(serialize(state, SCENARIO));
    const result = deserialize(JSON.stringify({ ...save, saveVersion: SAVE_VERSION + 1 }), SCENARIO);
    assert.deepEqual(result, { ok: false, reason: "This save is from another version of the game." });
  });

  it("refuses a save for another scenario", () => {
    const { state } = simulate({ turns: 1 });
    const result = deserialize(serialize(state, "Another world"), SCENARIO);
    assert.deepEqual(result, { ok: false, reason: "This save is for another scenario." });
  });

  it("refuses anything that isn't a save", () => {
    for (const text of ["", "not json", "[]", "{}", JSON.stringify({ saveVersion: SAVE_VERSION, scenario: SCENARIO })]) {
      assert.deepEqual(deserialize(text, SCENARIO), { ok: false, reason: "This isn't a saved game." }, text);
    }
  });
});
