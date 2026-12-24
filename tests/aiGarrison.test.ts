/**
 * What the AI keeps at home: a smaller garrison where no foreign city is
 * near, spare regiments gathered in the muster city instead of left
 * stranded in cities that don't need them, and regiments disbanded when
 * their upkeep has it stuck in debt.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nextAction } from "@/ai/ai.js";
import { assess, interior } from "@/ai/assess.js";
import { applyAction } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { cityAt, currentFaction, type Army, type City, type GameState } from "@/core/state.js";
import { AI } from "@/data/ai.js";
import { BARE_WORLD as ROMAN_WORLD } from "./bareWorld.js";
import { TERRAIN } from "@/data/terrain.js";
import { ARMY_RULES, regimentSize } from "@/data/units.js";
import { factionUpkeep, reachableTiles } from "@/systems/armies.js";
import { factionIncome } from "@/systems/cities.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const topo = ctx.topology;

/** Carthage to move, with no armies or scouts on the map. */
function carthageToMove(): GameState {
  let state: GameState = { ...createGame(ctx, map, ROMAN_WORLD), armies: {}, scouts: {} };
  while (currentFaction(state).id !== "carthage") {
    const result = applyAction(ctx, state, currentFaction(state).id, { type: "endTurn" });
    assert.ok(result.ok);
    state = result.state;
  }
  return state;
}

/** A Carthaginian garrison of `regiments` full regiments of spearmen. */
function garrison(id: string, city: City, regiments: number): Army {
  return {
    id,
    owner: "carthage",
    tile: city.tile,
    destination: null,
    regiments: Array.from({ length: regiments }, (_, i) => ({
      id: `${id}-r${i}`, unit: "spearmen" as const, tier: 1 as const, soldiers: regimentSize("spearmen"), experience: 0, movementLeft: 12, pinned: false,
    })),
  };
}

/** The game with every city within AI.threatRadius of `city` handed to its owner, so it lies inland. */
function inland(state: GameState, city: City): GameState {
  const cities = { ...state.cities };
  for (const c of Object.values(cities)) {
    if (topo.distance(c.tile, city.tile) <= AI.threatRadius) cities[c.id] = { ...c, owner: city.owner };
  }
  return { ...state, cities };
}

describe("the AI's garrisons", () => {
  it("keep AI.interiorGarrison where no foreign city is near, AI.baseGarrison where one is", () => {
    const state = carthageToMove();
    const border = Object.values(state.cities).find((c) => c.owner === "carthage" && !c.isCapital && !interior(ctx, state, c))!;
    assert.ok(border, "a Carthaginian city with a foreign city near");
    assert.ok((assess(ctx, state, "carthage").garrisonNeed.get(border.id) ?? 0) >= AI.baseGarrison);

    const moved = inland(state, border);
    assert.ok(interior(ctx, moved, border));
    // Handing it the cities around makes it central: if it's now the reserve city, the reserve comes on top.
    const plan = assess(ctx, moved, "carthage");
    assert.equal(plan.garrisonNeed.get(border.id), AI.interiorGarrison + (plan.reserve?.id === border.id ? AI.reserveRegiments : 0));
  });
});

/**
 * A Carthaginian city other than the muster city whose spare regiments can
 * (`near`) or can't reach the muster city this turn, with its garrison and the
 * muster city's set up: the muster city holding `atMuster` regiments, the
 * other city two beyond its need.
 */
function spareNearMuster(atMuster: number, near = true) {
  const base = carthageToMove();
  const muster = assess(ctx, base, "carthage").muster;
  assert.ok(muster, "Carthage has a muster city");
  for (const city of Object.values(base.cities).filter((c) => c.owner === "carthage" && c.id !== muster.id)) {
    const need = assess(ctx, base, "carthage").garrisonNeed.get(city.id) ?? 0;
    const home = garrison("home", city, need + 2);
    const there = garrison("muster", muster, atMuster);
    const state: GameState = { ...base, armies: { [home.id]: home, [there.id]: there } };
    if (assess(ctx, state, "carthage").muster?.id !== muster.id) continue;
    const spare = home.regiments.slice(-2).map((r) => r.id);
    if (reachableTiles(ctx, state, home, spare).has(muster.tile) !== near) continue;
    return { state, city, muster };
  }
  return null;
}

/** Where the AI moves the home garrison's regiments this turn, until it ends its turn. */
function movesFromHome(state: GameState): string[] {
  const moves: string[] = [];
  for (let i = 0; i < 150; i++) {
    const action = nextAction(ctx, state, "carthage");
    if (action.type === "endTurn") break;
    const result = applyAction(ctx, state, "carthage", action);
    assert.ok(result.ok, result.ok ? "" : result.reason);
    state = result.state;
    if (action.type === "moveArmy" && action.armyId === "home") moves.push(action.to);
  }
  return moves;
}

describe("spare regiments too few to launch", () => {
  it("march to the muster city", () => {
    const found = spareNearMuster(AI.capitalGarrison);
    assert.ok(found, "a Carthaginian city within a turn's march of the muster city");
    assert.deepEqual(movesFromHome(found.state), [found.muster.tile]);
  });

  it("march toward a muster city too far to reach this turn, across open ground", () => {
    const found = spareNearMuster(AI.capitalGarrison, false);
    assert.ok(found, "a Carthaginian city more than a turn's march from the muster city");
    const moves = movesFromHome(found.state);
    assert.equal(moves.length, 1);
    assert.ok(topo.distance(moves[0], found.muster.tile) < topo.distance(found.city.tile, found.muster.tile), "closer to the muster city");
  });

  it("stay home when the muster city has no room", () => {
    const found = spareNearMuster(AI.capitalGarrison);
    assert.ok(found, "a Carthaginian city within a turn's march of the muster city");
    // Out of moves, so it can't launch this turn and make room.
    const stuck = garrison("muster", found.muster, ARMY_RULES.maxRegiments);
    const full = { ...stuck, regiments: stuck.regiments.map((r) => ({ ...r, movementLeft: 0 })) };
    assert.deepEqual(movesFromHome({ ...found.state, armies: { ...found.state.armies, [full.id]: full } }), []);
  });
});

describe("a field army too small to launch", () => {
  it("marches to the muster city, not at the target", () => {
    const base = carthageToMove();
    const plan = assess(ctx, base, "carthage");
    const muster = plan.muster!;
    assert.ok(muster && plan.target, "Carthage has a muster city and a target");
    // Open ground in the muster city's land, toward the target but not next to it, so marching on the target leads away from the muster city.
    const target = plan.target!.tile;
    const tile = Object.keys(base.regions).find((t) =>
      base.regions[t] === muster.id && TERRAIN[base.tiles[t].terrain].passable && !cityAt(base, t) && topo.distance(t, muster.tile) >= 2 &&
      topo.distance(t, target) >= 2 && topo.distance(t, target) < topo.distance(muster.tile, target));
    assert.ok(tile, "open ground between the muster city and the target");
    const small = { ...garrison("small", muster, 2), tile };
    const state: GameState = { ...base, armies: { [small.id]: small } };
    let moved: string | undefined;
    let s = state;
    for (let i = 0; i < 150 && !moved; i++) {
      const action = nextAction(ctx, s, "carthage");
      if (action.type === "endTurn") break;
      const result = applyAction(ctx, s, "carthage", action);
      assert.ok(result.ok, result.ok ? "" : result.reason);
      if (action.type === "moveArmy" && action.armyId === "small") moved = action.to;
      s = result.state;
    }
    assert.ok(moved, "it moved");
    assert.ok(topo.distance(moved, muster.tile) < topo.distance(tile, muster.tile), "closer to the muster city");
  });
});

describe("an AI faction in debt whose upkeep is above its income", () => {
  it("disbands regiments, beginning with those its cities don't need", () => {
    const base = carthageToMove();
    const capital = Object.values(base.cities).find((c) => c.owner === "carthage" && c.isCapital)!;
    // Every Carthaginian city full, so upkeep outruns income.
    const armies = Object.fromEntries(Object.values(base.cities).filter((c) => c.owner === "carthage")
      .map((c) => (c.id === capital.id ? garrison("home", c, ARMY_RULES.maxRegiments) : garrison(`g-${c.id}`, c, ARMY_RULES.maxRegiments)))
      .map((a) => [a.id, a]));
    const factions = base.factions.map((f) => (f.id === "carthage" ? { ...f, gold: -50 } : f));
    let state: GameState = { ...base, factions, armies };
    assert.ok(factionIncome(ctx, state, "carthage") < factionUpkeep(state, "carthage"), "upkeep above income");
    const disbanded: number[] = [];
    for (let i = 0; i < 150; i++) {
      const action = nextAction(ctx, state, "carthage");
      if (action.type === "endTurn") break;
      const result = applyAction(ctx, state, "carthage", action);
      assert.ok(result.ok, result.ok ? "" : result.reason);
      if (action.type === "disbandRegiments") {
        const from = state.armies[action.armyId];
        // An army in the field guards no city, so all of it is spare.
        const city = Object.values(state.cities).find((c) => c.tile === from.tile);
        const need = city ? assess(ctx, state, "carthage").garrisonNeed.get(city.id) ?? 0 : 0;
        disbanded.push(from.regiments.length - need);
      }
      state = result.state;
    }
    assert.ok(disbanded.length > 0, "it disbanded");
    assert.ok(disbanded.every((spare) => spare > 0), "only regiments beyond their city's need, while there are any");
  });
});
