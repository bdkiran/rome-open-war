/** How a game is won: last standing, a short campaign (rivals fallen, cities held) or a long one (cities and key cities held). There is no time limit. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyAction, type Action } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { currentFaction, type GameState } from "@/core/state.js";
import { VICTORY, type VictoryPreset } from "@/data/gameSetup.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { keyCitiesHeld, outcomeFor, winner } from "@/systems/victory.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const newGame = (victory?: VictoryPreset): GameState => createGame(ctx, map, ROMAN_WORLD, { victory });
const named = (s: GameState, name: string) => Object.values(s.cities).find((c) => c.name === name)!;
const apply = (s: GameState, faction: string, action: Action) => {
  const r = applyAction(ctx, s, faction, action);
  assert.ok(r.ok, r.ok ? "" : r.reason);
  return r.state;
};
/** Gives cities to a faction, by name. */
function give(s: GameState, owner: string, names: string[]): GameState {
  const cities = { ...s.cities };
  for (const name of names) cities[named(s, name).id] = { ...named(s, name), owner };
  return { ...s, cities };
}
/** Every faction ends its turn until it's Rome's again (or the game ends). */
function round(s: GameState): GameState {
  let next = apply(s, "rome", { type: "endTurn" });
  while (!winner(next) && currentFaction(next).id !== "rome") next = apply(next, currentFaction(next).id, { type: "endTurn" });
  return next;
}
const FOUR = ["Roma", "Carthago", "Pella", "Corinthus"];
/** Gives a faction other factions' cities (never a key city) until it holds this many. */
function upTo(s: GameState, owner: string, count: number): GameState {
  const spare = Object.values(s.cities).filter((c) => c.owner !== owner && !s.victory.keyCities.includes(c.id));
  const short = count - Object.values(s.cities).filter((c) => c.owner === owner).length;
  return give(s, owner, spare.slice(0, Math.max(0, short)).map((c) => c.name));
}
/** A faction marked fallen, as when its last city is taken. */
const fallen = (s: GameState, ...ids: string[]): GameState => ({ ...s, factions: s.factions.map((f) => (ids.includes(f.id) ? { ...f, alive: false } : f)) });
/** A long campaign with Rome holding four key cities and enough cities. */
const romeAtGoal = () => upTo(give(newGame("long"), "rome", FOUR), "rome", VICTORY.longCities);

describe("a short campaign", () => {
  it("is the default, and every faction has rivals that exist", () => {
    const s = newGame();
    assert.equal(s.victory.preset, "short");
    assert.deepEqual(s.factions.find((f) => f.id === "rome")!.rivals, ["carthage", "samnites"]);
    for (const f of s.factions.filter((x) => x.id !== "rebels")) {
      assert.equal(f.rivals.length, 2, f.id);
      for (const r of f.rivals) assert.ok(r !== f.id && s.factions.some((x) => x.id === r), `${f.id}: ${r}`);
    }
  });

  it("is won with the rivals fallen and enough cities at the end of a turn", () => {
    let s = upTo(fallen(newGame(), "carthage", "samnites"), "rome", VICTORY.shortCities);
    s = apply(s, "rome", { type: "endTurn" });
    assert.deepEqual(outcomeFor(s, "rome"), { kind: "victory", faction: s.factions[0], reason: "rivals" });
    assert.equal(outcomeFor(s, "macedon")?.kind, "defeat");
    assert.equal(applyAction(ctx, s, currentFaction(s).id, { type: "endTurn" }).ok, false);
  });

  it("isn't won while a rival stands, however many cities are held", () => {
    let s = upTo(fallen(newGame(), "carthage"), "rome", VICTORY.shortCities + 5);
    s = round(s);
    assert.equal(winner(s), null);
    assert.ok(!s.victory.rivalsDown.includes("rome"));
  });

  it("tells everyone when a faction's rivals have fallen, then waits for its cities", () => {
    let s = upTo(fallen(newGame(), "carthage", "samnites"), "rome", VICTORY.shortCities - 1);
    s = round(s);
    assert.equal(winner(s), null);
    assert.ok(s.victory.rivalsDown.includes("rome"));
    assert.match(s.log.map((e) => e.text).join("\n"), new RegExp(`The rivals of Roman Republic have fallen: victory for them once they hold ${VICTORY.shortCities} cities \\(${VICTORY.shortCities - 1} now\\)`));
    const said = s.log.filter((e) => /rivals of Roman Republic/.test(e.text)).length;
    s = round(s);
    assert.equal(s.log.filter((e) => /rivals of Roman Republic/.test(e.text)).length, said, "said once");
    s = apply(upTo(s, "rome", VICTORY.shortCities), "rome", { type: "endTurn" });
    assert.equal(winner(s)?.faction.id, "rome");
  });

  it("counts rivals that fell to anyone, and an AI can win it", () => {
    // Numidia's rivals are Carthage and Spain: whoever took their last cities, Numidia needs only its own.
    let s = upTo(fallen(newGame(), "carthage", "celtiberians"), "numidia", VICTORY.shortCities);
    while (!winner(s)) s = round(s);
    assert.equal(winner(s)?.faction.id, "numidia");
    const rome = outcomeFor(s, "rome");
    assert.ok(rome?.kind === "defeat" && rome.winner?.reason === "rivals");
  });

  it("isn't won by key cities", () => {
    let s = upTo(give(newGame("short"), "rome", FOUR), "rome", VICTORY.longCities);
    for (let i = 0; i < VICTORY.holdTurns + 1; i++) s = round(s);
    assert.equal(winner(s), null);
    assert.equal(s.victory.holding, null);
  });
});

describe("a long campaign", () => {
  it("has the scenario's six capitals as key cities", () => {
    const s = newGame("long");
    assert.deepEqual(s.victory.keyCities.map((id) => s.cities[id].name), ROMAN_WORLD.keyCities);
    assert.equal(keyCitiesHeld(s, "rome"), 1);
  });

  it("is won once the cities and key cities are held at the end of 5 turns in a row, with a warning on the first", () => {
    let s = romeAtGoal();
    for (let turn = 1; turn < VICTORY.holdTurns; turn++) {
      s = round(s);
      assert.equal(winner(s), null, `turn ${turn}`);
    }
    assert.match(s.log.map((e) => e.text).join("\n"), /20 cities and 4 key cities in the hands of Roman Republic: victory for them if they still hold them after their turn in 216 BC, summer/);
    s = apply(s, "rome", { type: "endTurn" });
    assert.deepEqual(outcomeFor(s, "rome"), { kind: "victory", faction: s.factions[0], reason: "long" });
    assert.equal(s.victory.winner?.turn, VICTORY.holdTurns);
    // Another faction has lost.
    const carthage = outcomeFor(s, "carthage");
    assert.equal(carthage?.kind, "defeat");
    // Nothing more can be done.
    assert.equal(applyAction(ctx, s, currentFaction(s).id, { type: "endTurn" }).ok, false);
  });

  it("needs the cities as well as the key cities", () => {
    let s = give(newGame("long"), "rome", FOUR);
    for (let i = 0; i < VICTORY.holdTurns + 1; i++) s = round(s);
    assert.equal(winner(s), null);
    assert.equal(s.victory.holding, null);
  });

  it("starts counting again when a key city is lost", () => {
    let s = romeAtGoal();
    s = round(round(s));
    assert.equal(s.victory.holding?.since, 1);
    s = give(s, "macedon", ["Pella"]);
    s = round(s);
    assert.equal(s.victory.holding, null);
    s = give(s, "rome", ["Pella"]);
    s = round(s);
    assert.equal(s.victory.holding?.since, 4);
  });

  it("can be won by an AI, which is Rome's defeat", () => {
    let s = upTo(give(newGame("long"), "carthage", ["Roma", "Pella", "Corinthus"]), "carthage", VICTORY.longCities);
    for (let i = 0; i < VICTORY.holdTurns && !winner(s); i++) s = round(s);
    assert.equal(winner(s)?.faction.id, "carthage");
    const rome = outcomeFor(s, "rome");
    assert.ok(rome?.kind === "defeat" && rome.winner?.reason === "long");
  });

  it("isn't won by rivals falling", () => {
    let s = upTo(fallen(newGame("long"), "carthage", "samnites"), "rome", VICTORY.shortCities);
    s = round(s);
    assert.equal(winner(s), null);
    assert.deepEqual(s.victory.rivalsDown, []);
  });
});

describe("conquest", () => {
  it("counts neither key cities nor rivals", () => {
    let s = upTo(give(fallen(newGame("conquest"), "carthage", "samnites"), "rome", FOUR), "rome", VICTORY.longCities);
    for (let i = 0; i < VICTORY.holdTurns + 1; i++) s = round(s);
    assert.equal(winner(s), null);
    assert.equal(s.victory.holding, null);
  });
});

describe("no time limit", () => {
  it("lets a game run past turn 150 with no winner", () => {
    for (const preset of ["short", "long"] as const) {
      let s: GameState = { ...newGame(preset), turn: 150 };
      s = round(s);
      assert.equal(winner(s), null);
    }
  });
});

describe("last faction standing", () => {
  it("still wins, whatever the preset", () => {
    for (const preset of ["conquest", "short", "long"] as const) {
      const s = newGame(preset);
      const alone = { ...s, factions: s.factions.map((f) => ({ ...f, alive: f.id === "rome" })) };
      assert.deepEqual(winner(alone), { faction: alone.factions[0], reason: "conquest" }, preset);
    }
  });
});
