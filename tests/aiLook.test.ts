/**
 * Only field armies march up to an enemy city the AI can't see, to look
 * before storming it. A garrison's spare regiments stay home: marching out a
 * few at a time, they laid small sieges that decided where the AI went to war.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nextAction } from "@/ai/ai.js";
import { assess } from "@/ai/assess.js";
import { applyAction } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { cityAt, currentFaction, type Army, type City, type GameState } from "@/core/state.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { AI } from "@/data/ai.js";
import { TERRAIN } from "@/data/terrain.js";
import { regimentSize } from "@/data/units.js";
import { reachableTiles } from "@/systems/armies.js";
import { visibleTiles } from "@/systems/vision.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const topo = ctx.topology;

/** Carthage to move, with no armies on the map. */
function carthageToMove(): GameState {
  let state: GameState = { ...createGame(ctx, map, ROMAN_WORLD), armies: {} };
  while (currentFaction(state).id !== "carthage") {
    const result = applyAction(ctx, state, currentFaction(state).id, { type: "endTurn" });
    assert.ok(result.ok);
    state = result.state;
  }
  return state;
}

/** A Carthaginian army of `regiments` full regiments of spearmen on `tile`. */
function army(tile: string, regiments: number): Army {
  return {
    id: "carth-a",
    owner: "carthage",
    tile,
    destination: null,
    regiments: Array.from({ length: regiments }, (_, i) => ({
      id: `r${i}`, unit: "spearmen" as const, tier: 1 as const, soldiers: regimentSize("spearmen"), experience: 0, movementLeft: 12, pinned: false,
    })),
  };
}

/**
 * A Carthaginian city and a foreign city it can't see, from which an army of
 * `regiments` on `from(city)` can reach a tile next to the foreign city this turn.
 */
function unseenNeighbor(base: GameState, regiments: number, from: (home: City) => string | undefined) {
  const seen = visibleTiles(ctx, base, "carthage");
  for (const home of Object.values(base.cities).filter((c) => c.owner === "carthage")) {
    const tile = from(home);
    if (!tile) continue;
    const a = army(tile, regiments);
    const state = { ...base, armies: { [a.id]: a } };
    const reach = reachableTiles(ctx, state, a, a.regiments.map((r) => r.id));
    const enemy = Object.values(base.cities).find(
      (c) => c.owner !== "carthage" && !seen.has(c.tile) && topo.neighbors(c.tile).some((t) => reach.has(t)),
    );
    if (enemy) return { state, home, enemy };
  }
  return null;
}

/** The AI's moves of the army this turn, until it ends its turn. */
function movesOf(state: GameState): string[] {
  const moves: string[] = [];
  for (let i = 0; i < 150; i++) {
    const action = nextAction(ctx, state, "carthage");
    if (action.type === "endTurn") break;
    const result = applyAction(ctx, state, "carthage", action);
    assert.ok(result.ok, result.ok ? "" : result.reason);
    state = result.state;
    if (action.type === "moveArmy" && action.armyId === "carth-a") moves.push(action.to);
  }
  return moves;
}

describe("an enemy city the AI can't see", () => {
  it("draws no regiments out of a garrison", () => {
    // A garrison with a few regiments to spare beyond what its city needs, too few to launch.
    const base = carthageToMove();
    const found = unseenNeighbor(base, 6, (home) => home.tile);
    assert.ok(found, "a Carthaginian city in reach of a city it can't see");
    const need = assess(ctx, found.state, "carthage").garrisonNeed.get(found.home.id) ?? 0;
    const garrison = army(found.home.tile, need + AI.minLaunchRegiments - 1);
    assert.deepEqual(movesOf({ ...found.state, armies: { [garrison.id]: garrison } }), []);
  });

  it("is looked at by a field army, which marches up next to it", () => {
    const base = carthageToMove();
    const open = (home: City) =>
      topo.neighbors(home.tile).find((t) => TERRAIN[base.tiles[t].terrain].passable && !cityAt(base, t));
    const found = unseenNeighbor(base, 4, open);
    assert.ok(found, "open ground next to a Carthaginian city, in reach of a city it can't see");
    const moves = movesOf(found.state);
    assert.ok(moves.length > 0, "it moved");
    const seen = visibleTiles(ctx, base, "carthage");
    const unseen = Object.values(base.cities).filter((c) => c.owner !== "carthage" && !seen.has(c.tile));
    assert.ok(unseen.some((c) => topo.neighbors(c.tile).includes(moves[0])), "next to a city it couldn't see");
  });
});
