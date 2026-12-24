/** Disbanding regiments and dismissing scouts: in your own territory they go home to that city's people. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyAction, type Action } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { cityAt, type Army, type GameState, type Regiment } from "@/core/state.js";
import { SCOUT } from "@/data/scouts.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { TERRAIN } from "@/data/terrain.js";
import { regimentSize, type UnitType } from "@/data/units.js";
import { brokenRules } from "./invariants.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const topo = ctx.topology;

/** A new game with no armies on the map. Rome moves first. */
function emptyGame(): GameState {
  return { ...createGame(ctx, map, ROMAN_WORLD), armies: {} };
}

let next = 0;
function regiment(unit: UnitType, extra: Partial<Regiment> = {}): Regiment {
  return { id: `d${next++}`, unit, tier: 1, soldiers: regimentSize(unit), experience: 0, movementLeft: 12, pinned: false, ...extra };
}

function withArmy(state: GameState, id: string, owner: string, tile: string, regs: Regiment[]): GameState {
  const army: Army = { id, owner, tile, destination: null, regiments: regs };
  return { ...state, armies: { ...state.armies, [id]: army } };
}

const roma = (state: GameState) => Object.values(state.cities).find((c) => c.name === "Roma")!;

/** A Roman tile in Roma's land, not the city itself. */
function romanField(state: GameState): string {
  const city = roma(state);
  return Object.keys(state.territory).find((t) => state.territory[t].cityId === city.id && t !== city.tile && TERRAIN[state.tiles[t].terrain].passable)!;
}

function disband(state: GameState, armyId: string, regimentIds: string[]): ReturnType<typeof applyAction> {
  return applyAction(ctx, state, "rome", { type: "disbandRegiments", armyId, regimentIds });
}

/** Why an order was refused (the test fails if it went through). */
function reason(result: ReturnType<typeof applyAction>): string {
  assert.ok(!result.ok, "expected the order to be refused");
  return result.reason;
}

describe("disbanding", () => {
  it("sends the soldiers home to the city whose land they stand in, hired ones too", () => {
    let state = emptyGame();
    const field = romanField(state);
    const spears = regiment("spearmen");
    const hired = regiment("spearmen", { mercenary: "italy" });
    const kept = regiment("militia");
    state = withArmy(state, "a", "rome", field, [spears, hired, kept]);
    const before = roma(state).population;
    const result = disband(state, "a", [spears.id, hired.id]);
    assert.ok(result.ok, result.ok ? "" : result.reason);
    assert.equal(roma(result.state).population, before + spears.soldiers + hired.soldiers);
    assert.deepEqual(result.state.armies.a.regiments.map((r) => r.id), [kept.id]);
    assert.deepEqual(brokenRules(result.state), []);
  });

  it("removes an army left with no regiments", () => {
    let state = emptyGame();
    const only = regiment("militia");
    state = withArmy(state, "a", "rome", romanField(state), [only]);
    const result = disband(state, "a", [only.id]);
    assert.ok(result.ok);
    assert.equal(result.state.armies.a, undefined);
  });

  it("is refused outside your own territory, for a general's bodyguard, and in a besieged city", () => {
    let state = emptyGame();
    const foreign = Object.keys(state.territory).find((t) => state.territory[t].owner === "carthage" && !cityAt(state, t))!;
    const abroad = regiment("militia");
    state = withArmy(state, "abroad", "rome", foreign, [abroad]);
    assert.match(reason(disband(state, "abroad", [abroad.id])), /own territory/);

    const guard = regiment("bodyguard", { general: { name: "Test", traits: [], command: 0, authority: 0, loyalty: 6, born: 0, age: 30 } });
    state = withArmy(state, "guarded", "rome", romanField(state), [guard]);
    assert.match(reason(disband(state, "guarded", [guard.id])), /bodyguard/);

    const city = roma(state);
    const inside = regiment("militia");
    let besieged = withArmy(state, "garrison", "rome", city.tile, [inside, regiment("militia")]);
    besieged = { ...besieged, cities: { ...besieged.cities, [city.id]: { ...city, besiegedBy: "carthage", besiegedSince: besieged.turn } } };
    assert.match(reason(disband(besieged, "garrison", [inside.id])), /besieged/);
  });
});

describe("dismissing a scout", () => {
  it("adds it to the city's people at home, and nowhere abroad", () => {
    const state = emptyGame();
    const home = romanField(state);
    const foreign = Object.keys(state.territory).find((t) => state.territory[t].owner === "carthage" && !cityAt(state, t))!;
    const withScout = (tile: string): GameState => ({ ...state, scouts: { s1: { id: "s1", owner: "rome", tile, movementLeft: SCOUT.movement } } });
    const dismiss: Action = { type: "dismissScout", scoutId: "s1" };

    const atHome = applyAction(ctx, withScout(home), "rome", dismiss);
    assert.ok(atHome.ok);
    assert.equal(roma(atHome.state).population, roma(state).population + SCOUT.people);

    const abroad = applyAction(ctx, withScout(foreign), "rome", dismiss);
    assert.ok(abroad.ok);
    const total = (s: GameState) => Object.values(s.cities).reduce((n, c) => n + c.population, 0);
    assert.equal(total(abroad.state), total(state));
  });
});
