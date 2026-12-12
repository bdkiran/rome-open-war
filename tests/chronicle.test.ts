/** Turns as seasons, two a year, and the chronicle: a snapshot every round and the key moments. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatYear, formatYearOnly, yearOf } from "@/core/calendar.js";
import { GAME_SETUP } from "@/data/gameSetup.js";
import { simulate } from "../tools/simulation.js";

describe("years", () => {
  it("start in 218 BC, summer, with GAME_SETUP.turnsPerYear turns a year", () => {
    assert.equal(GAME_SETUP.startYear, -218);
    assert.equal(GAME_SETUP.turnsPerYear, 2);
    assert.equal(formatYear(1), "218 BC, summer");
    assert.equal(formatYear(2), "218 BC, winter");
    assert.equal(formatYear(3), "217 BC, summer");
    assert.equal(formatYearOnly(4), "217 BC");
    assert.equal(formatYear(299), "69 BC, summer");
  });

  it("skip the year 0: 1 BC is followed by AD 1", () => {
    assert.equal(formatYear(436), "1 BC, winter");
    assert.equal(formatYear(437), "AD 1, summer");
    assert.equal(yearOf(436), -1);
    assert.equal(yearOf(437), 1);
    assert.equal(formatYearOnly(1, -1), "1 BC");
    assert.equal(formatYearOnly(3, -1), "AD 1");
    assert.equal(formatYearOnly(1, 14), "AD 14");
  });
});

describe("the chronicle", () => {
  it("records every round and the key moments", () => {
    const turns = 60;
    const { state } = simulate({ turns, seed: 1 });
    const rounds = state.history.map((h) => h.turn);
    // One snapshot per round, from turn 1 up to the round being played.
    assert.deepEqual(rounds, Array.from({ length: state.turn }, (_, i) => i + 1));
    const first = state.history[0];
    assert.ok(first.cities.rome > 0 && first.soldiers.rome > 0, "Rome starts with cities and soldiers");
    assert.equal(first.cities.rebels, undefined, "the rebels aren't charted");

    assert.ok(state.chronicle.length > 0, "something of note happened");
    for (let i = 1; i < state.chronicle.length; i++) assert.ok(state.chronicle[i].turn >= state.chronicle[i - 1].turn, "oldest first");
    // Every key moment was also a log entry, so they stay in step.
    const logged = new Set(state.log.map((e) => `${e.turn} ${e.text}`));
    const recent = state.chronicle.filter((m) => m.turn > state.log[0].turn);
    for (const m of recent) assert.ok(logged.has(`${m.turn} ${m.text}`), m.text);

    const bytes = (x: unknown) => JSON.stringify(x).length;
    console.log(
      `  turn ${state.turn}: state ${bytes(state)} bytes; history ${bytes(state.history)} (${state.history.length} rounds), ` +
        `chronicle ${bytes(state.chronicle)} (${state.chronicle.length} entries)`,
    );
  });
});
