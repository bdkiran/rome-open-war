/**
 * How the AI defends its cities: a general rides out of a garrison that can't
 * hold, when he has somewhere safe to go, and stays when he hasn't; the
 * reserve keeps its regiments in the most central city.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nextAction } from "@/ai/ai.js";
import { assess, reserveCity } from "@/ai/assess.js";
import { applyAction, type Action } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { currentFaction, type Army, type City, type GameState, type Regiment } from "@/core/state.js";
import { AI } from "@/data/ai.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { regimentSize, type UnitType } from "@/data/units.js";
import { reachableTiles } from "@/systems/armies.js";
import { atWarWith } from "./war.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const topo = ctx.topology;

/** Carthage to move, with no armies, scouts or diplomats on the map, at war with Rome. */
function carthageToMove(): GameState {
  let state: GameState = { ...createGame(ctx, map, ROMAN_WORLD), armies: {}, scouts: {}, diplomats: {} };
  while (currentFaction(state).id !== "carthage") {
    const result = applyAction(ctx, state, currentFaction(state).id, { type: "endTurn" });
    assert.ok(result.ok);
    state = result.state;
  }
  return atWarWith(state, "carthage", "rome");
}

function regiment(id: string, unit: UnitType): Regiment {
  return { id, unit, tier: 1, soldiers: regimentSize(unit), experience: 0, movementLeft: 16, pinned: false };
}

const guard: Regiment = { ...regiment("guard", "bodyguard"), general: { name: "Testus", traits: [], command: 2, authority: 2, loyalty: 7, born: 0, age: 30 } };

/**
 * A Carthaginian city held by a general and one regiment of militia, a Roman
 * army of eight swordsmen two tiles off (near enough to threaten, not yet
 * close enough to pin him), and another Carthaginian city the general could
 * ride to this turn, out of the Romans' reach.
 */
export function doomed(): { state: GameState; city: City; refuge: City } {
  const base = carthageToMove();
  const own = Object.values(base.cities).filter((c) => c.owner === "carthage");
  const land = Object.keys(map.tiles).filter((t) => map.tiles[t].terrain !== "water" && !Object.values(base.cities).some((c) => c.tile === t));
  for (const city of own) {
    const army: Army = { id: "g", owner: "carthage", tile: city.tile, destination: null, regiments: [guard, regiment("m", "militia")] };
    for (const enemyTile of land.filter((t) => topo.distance(t, city.tile) === 2).sort()) {
      const romans: Army = { id: "r", owner: "rome", tile: enemyTile, destination: null, regiments: Array.from({ length: 8 }, (_, i) => regiment(`r${i}`, "swordsmen")) };
      const state = { ...base, armies: { g: army, r: romans } };
      const reach = reachableTiles(ctx, state, army, ["guard"]);
      const refuge = own.find((c) => c !== city && reach.has(c.tile) && topo.distance(enemyTile, c.tile) > AI.escapeRadius);
      if (refuge) return { state, city, refuge };
    }
  }
  throw new Error("no Carthaginian city with a refuge in reach");
}

/** Plays the AI's turn until it ends, and returns its actions. */
export function turn(state: GameState): Action[] {
  const actions: Action[] = [];
  for (let i = 0; i < 100; i++) {
    const action = nextAction(ctx, state, "carthage");
    actions.push(action);
    if (action.type === "endTurn") break;
    const r = applyAction(ctx, state, "carthage", action);
    assert.ok(r.ok, r.ok ? "" : `${action.type}: ${r.reason}`);
    state = r.state;
  }
  return actions;
}

const ridesOut = (actions: Action[]) => actions.some((a) => a.type === "moveArmy" && a.armyId === "g" && a.regimentIds.includes("guard"));

describe("a general in a garrison that can't hold", () => {
  it("rides out for a safe city he can reach this turn", () => {
    const { state } = doomed();
    assert.ok(ridesOut(turn(state)));
  });

  it("stays when there's nowhere safe to go", () => {
    const { state, city } = doomed();
    // Every other Carthaginian city handed to Numidia: no refuge.
    const cities = Object.fromEntries(Object.entries(state.cities).map(([id, c]) => [id, c.owner === "carthage" && c.id !== city.id ? { ...c, owner: "numidia" } : c]));
    assert.equal(ridesOut(turn({ ...state, cities })), false);
  });

  it("stays when the garrison would hold", () => {
    const { state } = doomed();
    const { r: _gone, ...armies } = state.armies;
    const few: Army = { ...state.armies.r, regiments: [regiment("r0", "militia")] };
    assert.equal(ridesOut(turn({ ...state, armies: { ...armies, r: few } })), false);
  });
});

describe("the reserve", () => {
  it("is kept in the city closest to all the others, by a faction with enough cities, on top of its garrison", () => {
    const state = carthageToMove();
    const city = reserveCity(ctx, state, "carthage");
    const own = Object.values(state.cities).filter((c) => c.owner === "carthage");
    if (AI.reserveRegiments <= 0 || own.length < AI.reserveCities) {
      assert.equal(city, null);
      return;
    }
    assert.ok(city);
    const spread = (c: City) => own.reduce((n, o) => n + topo.distance(c.tile, o.tile), 0);
    assert.ok(own.every((c) => spread(city) <= spread(c)));
    const plan = assess(ctx, state, "carthage");
    assert.equal(plan.reserve?.id, city.id);
    assert.ok((plan.garrisonNeed.get(city.id) ?? 0) >= AI.reserveRegiments);
  });
});

describe("the reserve rides out", () => {
  /**
   * Carthage's reserve city with its garrison and the reserve on top (spearmen),
   * and one of its other cities, empty, that the reserve could reach this turn.
   */
  function withReserve(): { state: GameState; home: City; city: City } {
    const base = carthageToMove();
    const home = reserveCity(ctx, base, "carthage");
    assert.ok(home, "Carthage keeps a reserve");
    const need = assess(ctx, base, "carthage").garrisonNeed.get(home.id) ?? 0;
    const army: Army = { id: "res", owner: "carthage", tile: home.tile, destination: null, regiments: Array.from({ length: need }, (_, i) => regiment(`s${i}`, "spearmen")) };
    const state = { ...base, armies: { res: army } };
    const reach = reachableTiles(ctx, state, army, army.regiments.slice(0, AI.reserveRegiments).map((r) => r.id));
    const city = Object.values(base.cities).find((c) => c.owner === "carthage" && c !== home && reach.has(c.tile));
    assert.ok(city, "a Carthaginian city in the reserve's reach");
    return { state, home, city };
  }
  const rallies = (actions: Action[], tile: string) => actions.some((a) => a.type === "moveArmy" && a.armyId === "res" && a.to === tile);

  it("to a city a Roman army would take", () => {
    const { state, city } = withReserve();
    const near = Object.keys(map.tiles).filter((t) => map.tiles[t].terrain !== "water" && topo.distance(t, city.tile) === 3 && !Object.values(state.cities).some((c) => c.tile === t)).sort()[0];
    const romans: Army = { id: "r", owner: "rome", tile: near, destination: null, regiments: [regiment("r0", "swordsmen"), regiment("r1", "swordsmen")] };
    assert.ok(rallies(turn({ ...state, armies: { ...state.armies, r: romans } }), city.tile));
  });

  it("and not to one no one threatens", () => {
    const { state, city } = withReserve();
    assert.equal(rallies(turn(state), city.tile), false);
  });
});
