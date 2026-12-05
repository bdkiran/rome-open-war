/**
 * The AI brings battered field armies home to refill instead of leaving them
 * in enemy land, and gathers straggling field armies into one.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nextAction } from "@/ai/ai.js";
import { applyAction } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { cityAt, currentFaction, type Army, type GameState } from "@/core/state.js";
import { AI } from "@/data/ai.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { TERRAIN } from "@/data/terrain.js";
import { regimentSize } from "@/data/units.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const topo = ctx.topology;

/** Carthage to move, with no armies on the map but one Carthaginian army of militia on `tile` at `share` of full strength. */
function carthageWithArmy(tile: string, share: number): GameState {
  let state: GameState = { ...createGame(ctx, map, ROMAN_WORLD), armies: {} };
  while (currentFaction(state).id !== "carthage") {
    const result = applyAction(ctx, state, currentFaction(state).id, { type: "endTurn" });
    assert.ok(result.ok);
    state = result.state;
  }
  const army: Army = {
    id: "carth-a",
    owner: "carthage",
    tile,
    destination: null,
    regiments: [{ id: "r1", unit: "militia", tier: 1, soldiers: Math.floor(regimentSize("militia") * share), experience: 0, movementLeft: 12, pinned: false }],
  };
  return { ...state, armies: { [army.id]: army } };
}

/** Steps as the crow flies from a tile to Carthage's nearest city. */
const homeDistance = (state: GameState, tile: string) =>
  Math.min(...Object.values(state.cities).filter((c) => c.owner === "carthage").map((c) => topo.distance(tile, c.tile)));

/** The AI's actions this turn until it first moves the army, or ends its turn. */
function firstMove(state: GameState): string | null {
  for (let i = 0; i < 100; i++) {
    const action = nextAction(ctx, state, "carthage");
    if (action.type === "endTurn") return null;
    const result = applyAction(ctx, state, "carthage", action);
    assert.ok(result.ok, result.ok ? "" : result.reason);
    state = result.state;
    if (action.type === "moveArmy" && action.armyId === "carth-a") return state.armies["carth-a"]?.tile ?? Object.values(state.armies)[0].tile;
  }
  return null;
}

describe("a battered AI field army", () => {
  it("marches home to refill", () => {
    // Open land in Roman territory, away from any city.
    const base = carthageWithArmy("", 1);
    const tile = topo.allTiles().find((t) => base.territory[t]?.owner === "rome" && TERRAIN[base.tiles[t].terrain].passable && !cityAt(base, t)
      && topo.neighbors(t).every((n) => !cityAt(base, n)))!;
    const state = carthageWithArmy(tile, AI.regroupBelow / 2);
    const to = firstMove(state);
    assert.ok(to, "it moved");
    assert.ok(homeDistance(state, to) < homeDistance(state, tile), "toward home");
  });
});

describe("straggling AI field armies", () => {
  it("gather into one: the smaller marches onto the larger", () => {
    const base = carthageWithArmy("", 1);
    // Open land in no one's territory, with room around it.
    const tile = topo.allTiles().find((t) => !base.territory[t] && TERRAIN[base.tiles[t].terrain].passable && !cityAt(base, t)
      && topo.neighbors(t).every((n) => TERRAIN[base.tiles[n].terrain].passable && !cityAt(base, n)))!;
    const near = topo.neighbors(topo.neighbors(tile)[0]).find((t) => topo.distance(t, tile) === 2 && TERRAIN[base.tiles[t].terrain].passable && !cityAt(base, t))!;
    let state = carthageWithArmy(tile, 1);
    const big: Army = {
      id: "carth-b",
      owner: "carthage",
      tile: near,
      destination: null,
      regiments: ["r2", "r3", "r4"].map((id) => ({ id, unit: "spearmen" as const, tier: 1 as const, soldiers: regimentSize("spearmen"), experience: 0, movementLeft: 12, pinned: false })),
    };
    state = { ...state, armies: { ...state.armies, [big.id]: big } };
    const to = firstMove(state);
    assert.equal(to, near, "onto the larger army");
  });
});
