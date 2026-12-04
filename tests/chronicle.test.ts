/** Turns as years, and the chronicle: a snapshot every round and the key moments. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatYear, yearOf } from "@/core/calendar.js";
import { GAME_SETUP } from "@/data/gameSetup.js";
import { simulate } from "../tools/simulation.js";

describe("years", () => {
  it("start in 218 BC and go up a year a turn", () => {
    assert.equal(GAME_SETUP.startYear, -218);
    assert.equal(formatYear(1), "218 BC");
    assert.equal(formatYear(2), "217 BC");
    assert.equal(formatYear(150), "69 BC");
  });

  it("skip the year 0: 1 BC is followed by AD 1", () => {
    assert.equal(formatYear(218), "1 BC");
    assert.equal(formatYear(219), "AD 1");
    assert.equal(yearOf(218), -1);
    assert.equal(yearOf(219), 1);
    assert.equal(formatYear(1, -1), "1 BC");
    assert.equal(formatYear(2, -1), "AD 1");
    assert.equal(formatYear(1, 14), "AD 14");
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
    // Every key moment was also a major log entry, so they stay in step.
    const logged = new Set(state.log.filter((e) => e.major).map((e) => `${e.turn} ${e.text}`));
    const recent = state.chronicle.filter((m) => m.turn > state.log[0].turn);
    for (const m of recent) assert.ok(logged.has(`${m.turn} ${m.text}`), m.text);

    const bytes = (x: unknown) => JSON.stringify(x).length;
    console.log(
      `  turn ${state.turn}: state ${bytes(state)} bytes; history ${bytes(state.history)} (${state.history.length} rounds), ` +
        `chronicle ${bytes(state.chronicle)} (${state.chronicle.length} entries)`,
    );
  });
});
