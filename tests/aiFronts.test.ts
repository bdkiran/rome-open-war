/** The AI's campaigns: how many cities it attacks at once, which army goes where, and who answers a siege. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyAction } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { citiesOf, type Army, type City, type GameState } from "@/core/state.js";
import { AI } from "@/data/ai.js";
import { regimentSize } from "@/data/units.js";
import { nextAction } from "@/ai/ai.js";
import { assess, frontFor, nearRelief } from "@/ai/assess.js";
import { landmasses } from "@/systems/pathfinding.js";
import { BARE_WORLD as ROMAN_WORLD } from "./bareWorld.js";
import { atWarWith } from "./war.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const topo = map.topology;
const land = landmasses(ctx, map.tiles);

/** The Gauls to move, at war with Rome, holding `count` cities of the mainland and Rome all its other cities; no armies. */
function gauls(count: number): GameState {
  const start = atWarWith(createGame(ctx, map, ROMAN_WORLD), "arverni", "rome");
  const home = citiesOf(start, "arverni")[0];
  const mainland = Object.values(start.cities)
    .filter((c) => land.get(c.tile) === land.get(home.tile))
    .sort((a, b) => topo.distance(a.tile, home.tile) - topo.distance(b.tile, home.tile));
  const cities = { ...start.cities };
  mainland.forEach((c, i) => {
    cities[c.id] = { ...c, owner: i < count ? "arverni" : "rome" };
  });
  return { ...start, armies: {}, cities, currentFactionIndex: start.factions.findIndex((f) => f.id === "arverni") };
}

/** A field army of the Gauls with full movement. */
function army(id: string, tile: string): Army {
  return {
    id, owner: "arverni", tile, destination: null,
    regiments: Array.from({ length: 6 }, (_, i) => ({ id: `${id}${i}`, unit: "swordsmen" as const, tier: 1 as const, soldiers: regimentSize("swordsmen"), experience: 0, movementLeft: 3, pinned: false })),
  };
}

/** An empty land tile on the mainland at this distance from a city. */
function tileAt(state: GameState, city: City, distance: number): string {
  const tile = Object.keys(map.tiles).sort().find((t) =>
    land.get(t) === land.get(city.tile) && map.tiles[t].terrain === "plains" && topo.distance(t, city.tile) === distance && !Object.values(state.cities).some((c) => c.tile === t));
  assert.ok(tile, `a tile ${distance} from ${city.id}`);
  return tile;
}

describe("the cities an AI campaigns against", () => {
  it("are one, and one more for every AI.citiesPerFront it holds", () => {
    for (const count of [AI.citiesPerFront - 1, AI.citiesPerFront, AI.citiesPerFront * 2 + 1]) {
      const plan = assess(ctx, gauls(count), "arverni");
      assert.equal(plan.fronts.length, 1 + Math.floor(count / AI.citiesPerFront));
      assert.equal(plan.fronts[0], plan.target);
      assert.equal(new Set(plan.fronts.map((c) => c.id)).size, plan.fronts.length);
    }
  });

  it("are shared out: each army goes to the nearest", () => {
    const state = gauls(AI.citiesPerFront * 2);
    const plan = assess(ctx, state, "arverni");
    for (const front of plan.fronts) {
      const near = topo.neighbors(front.tile).find((t) => land.get(t) === land.get(front.tile))!;
      const chosen = frontFor(ctx, state, plan, near)!;
      const best = Math.min(...plan.fronts.map((c) => topo.distance(c.tile, near)));
      assert.equal(topo.distance(chosen.tile, near), best);
    }
  });
});

describe("a besieged city", () => {
  /** The Gauls' first city besieged by Rome, and one field army of theirs this far from it. */
  function siege(distance: number): { state: GameState; city: City } {
    const base = gauls(AI.citiesPerFront * 2);
    const city = citiesOf(base, "arverni")[0];
    const ring = topo.neighbors(city.tile).find((t) => map.tiles[t].terrain !== "water")!;
    const romans: Army = { ...army("r", ring), owner: "rome" };
    const state = { ...base, cities: { ...base.cities, [city.id]: { ...city, besiegedBy: "rome" } } };
    return { state: { ...state, armies: { r: romans, g: army("g", tileAt(base, city, distance)) } }, city };
  }

  it("calls the field armies within AI.reliefRadius, and no others", () => {
    const { state, city } = siege(AI.reliefRadius);
    const plan = assess(ctx, state, "arverni");
    assert.equal(plan.relief?.city.id, city.id);
    assert.ok(nearRelief(ctx, plan, tileAt(state, city, AI.reliefRadius)));
    assert.ok(!nearRelief(ctx, plan, tileAt(state, city, AI.reliefRadius + 1)));
  });

  it("is where a near army marches, while a far one goes on to its own target", () => {
    for (const [distance, near] of [[AI.reliefRadius - 2, true], [AI.reliefRadius + 6, false]] as const) {
      const { state, city } = siege(distance);
      const plan = assess(ctx, state, "arverni");
      const from = state.armies.g.tile;
      const goal = near ? city : frontFor(ctx, state, plan, from)!;
      const to = marchOf(state);
      assert.ok(to, `the army ${distance} tiles away moves`);
      assert.ok(topo.distance(to, goal.tile) < topo.distance(from, goal.tile), `${distance} tiles away: toward ${goal.id}`);
    }
  });
});

/** Plays the Gauls' turn until army g is told to move, and returns where to. */
function marchOf(state: GameState): string | null {
  for (let i = 0; i < 100; i++) {
    const action = nextAction(ctx, state, "arverni");
    if (action.type === "moveArmy" && action.armyId === "g") return action.to;
    if (action.type === "endTurn") return null;
    const r = applyAction(ctx, state, "arverni", action);
    assert.ok(r.ok, r.ok ? "" : `${action.type}: ${r.reason}`);
    state = r.state;
  }
  return null;
}
