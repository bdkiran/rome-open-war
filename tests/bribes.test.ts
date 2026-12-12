/** Bribes: who can be offered gold, what it costs, the odds, and what happens either way. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyAction } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { createRng } from "@/core/rng.js";
import { createGame } from "@/core/setup.js";
import { relationOf, type Army, type GameState, type Regiment } from "@/core/state.js";
import { BRIBE } from "@/data/diplomacy.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { regimentSize, type UnitType } from "@/data/units.js";
import { bribeChance, bribePrice, canBribe } from "@/systems/bribes.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const turnOf = (s: GameState, faction: string): GameState => ({ ...s, currentFactionIndex: s.factions.findIndex((f) => f.id === faction) });

function regiment(id: string, unit: UnitType): Regiment {
  return { id, unit, tier: 1, soldiers: regimentSize(unit), experience: 0, movementLeft: 12, pinned: false };
}

/** A Roman field army led by a general of this Loyalty and Authority, on an open tile, with a Carthaginian diplomat next to it. */
function setUp(loyalty: number, authority = 1): { state: GameState; army: Army } {
  const s = createGame(ctx, map, ROMAN_WORLD);
  const taken = new Set([...Object.values(s.armies), ...Object.values(s.cities)].map((x) => x.tile));
  const rome = Object.values(s.cities).find((c) => c.owner === "rome" && c.isCapital)!;
  const open = (t: string) => map.tiles[t].terrain !== "water" && !taken.has(t);
  const tile = Object.keys(map.tiles).filter(open).sort((a, b) => ctx.topology.distance(a, rome.tile) - ctx.topology.distance(b, rome.tile))
    .find((t) => ctx.topology.distance(t, rome.tile) >= 3 && ctx.topology.neighbors(t).some(open))!;
  const beside = ctx.topology.neighbors(tile).find(open)!;
  const guard = { ...regiment("g", "cavalry"), general: { name: "Testus", traits: [], command: 2, authority, loyalty, born: 0, age: 30 } };
  const army: Army = { id: "field", owner: "rome", tile, destination: null, regiments: [guard, regiment("s1", "spearmen"), regiment("s2", "swordsmen")] };
  const state: GameState = {
    ...s,
    armies: { ...s.armies, field: army },
    diplomats: { ...s.diplomats, envoy: { id: "envoy", owner: "carthage", tile: beside, movementLeft: 16 } },
    factions: s.factions.map((f) => (f.id === "carthage" ? { ...f, gold: 5000 } : f)),
  };
  return { state: turnOf(state, "carthage"), army };
}

/** The state with dice that come up below (or at or above) `chance` on the next roll. */
function withRoll(state: GameState, chance: number, takes: boolean): GameState {
  for (let seed = 1; ; seed++) {
    const roll = createRng(seed).next();
    if ((roll < chance) === takes) return { ...state, rngState: seed };
  }
}

describe("the odds and the price", () => {
  it("a general this loyal always refuses; each point less raises the chance", () => {
    const at = (loyalty: number) => bribeChance(setUp(loyalty).army);
    assert.equal(at(BRIBE.loyalAt), 0);
    assert.equal(at(BRIBE.loyalAt + 2), 0);
    assert.ok(at(5) > at(6) && at(6) > at(7) && at(7) > 0);
    assert.equal(at(5), (BRIBE.loyalAt - 5) * BRIBE.chancePerPoint);
  });

  it("costs more for a general with more Authority", () => {
    assert.ok(bribePrice(setUp(6, 3).army) > bribePrice(setUp(6, 1).army));
  });
});

describe("who can be bribed", () => {
  it("an army in the field led by a disloyal general, with the diplomat next to it", () => {
    const { state } = setUp(5);
    assert.deepEqual(canBribe(ctx, state, "carthage", "envoy", "field"), { ok: true });
  });

  it("not from afar, not without a general, not in a city, not without the gold", () => {
    const { state, army } = setUp(5);
    const far = { ...state, diplomats: { ...state.diplomats, envoy: { ...state.diplomats.envoy, tile: Object.values(state.cities).find((c) => c.owner === "carthage")!.tile } } };
    assert.equal(canBribe(ctx, far, "carthage", "envoy", "field").ok, false);
    const leaderless = { ...state, armies: { ...state.armies, field: { ...army, regiments: army.regiments.filter((r) => !r.general) } } };
    assert.equal(canBribe(ctx, leaderless, "carthage", "envoy", "field").ok, false);
    const garrison = Object.values(state.armies).find((a) => a.owner === "rome" && a.id !== "field")!;
    const inCity = { ...state, armies: { ...state.armies, [garrison.id]: { ...garrison, regiments: [...garrison.regiments, army.regiments[0]] } } };
    assert.equal(canBribe(ctx, inCity, "carthage", "envoy", garrison.id).ok, false);
    const broke = { ...state, factions: state.factions.map((f) => (f.id === "carthage" ? { ...f, gold: 0 } : f)) };
    assert.equal(canBribe(ctx, broke, "carthage", "envoy", "field").ok, false);
  });

  it("not an army laying siege", () => {
    const { state, army } = setUp(5);
    // Move the army next to a Samnite city it besieges, with the diplomat beside it.
    const city = Object.values(state.cities).find((c) => c.owner === "samnites")!;
    const taken = new Set([...Object.values(state.armies), ...Object.values(state.cities)].map((x) => x.tile));
    const open = ctx.topology.neighbors(city.tile).filter((t) => map.tiles[t].terrain !== "water" && !taken.has(t));
    const sieging: GameState = {
      ...state,
      armies: { ...state.armies, field: { ...army, tile: open[0] } },
      cities: { ...state.cities, [city.id]: { ...city, besiegedBy: "rome", besiegedSince: state.turn } },
      diplomats: { ...state.diplomats, envoy: { ...state.diplomats.envoy, tile: open[0] } },
    };
    assert.equal(canBribe(ctx, sieging, "carthage", "envoy", "field").ok, false);
    const lifted = { ...sieging, cities: { ...sieging.cities, [city.id]: { ...city, besiegedBy: null, besiegedSince: null } } };
    assert.equal(canBribe(ctx, lifted, "carthage", "envoy", "field").ok, true);
  });

  it("not one's own army", () => {
    const { state } = setUp(5);
    const own = { ...state, diplomats: { ...state.diplomats, envoy: { ...state.diplomats.envoy, owner: "rome" } } };
    assert.equal(canBribe(ctx, own, "rome", "envoy", "field").ok, false);
  });
});

describe("the bribe", () => {
  it("taken: the army changes sides where it stands, the gold is paid, the diplomat is gone, and no war starts", () => {
    const { state, army } = setUp(5);
    const before = withRoll(state, bribeChance(army), true);
    const r = applyAction(ctx, before, "carthage", { type: "bribe", diplomatId: "envoy", armyId: "field" });
    assert.ok(r.ok, r.ok ? "" : r.reason);
    const after = r.state.armies.field;
    assert.equal(after.owner, "carthage");
    assert.equal(after.tile, army.tile);
    assert.ok(after.regiments.every((x) => x.movementLeft === 0));
    assert.equal(r.state.diplomats.envoy, undefined);
    assert.equal(r.state.factions.find((f) => f.id === "carthage")!.gold, 5000 - bribePrice(army));
    assert.equal(relationOf(r.state, "carthage", "rome").war, false);
  });

  it("refused: the army stays, no gold is paid, and the diplomat is still gone", () => {
    const { state, army } = setUp(5);
    const before = withRoll(state, bribeChance(army), false);
    const r = applyAction(ctx, before, "carthage", { type: "bribe", diplomatId: "envoy", armyId: "field" });
    assert.ok(r.ok, r.ok ? "" : r.reason);
    assert.equal(r.state.armies.field.owner, "rome");
    assert.equal(r.state.diplomats.envoy, undefined);
    assert.equal(r.state.factions.find((f) => f.id === "carthage")!.gold, 5000);
  });

  it("a loyal general always refuses", () => {
    const { state } = setUp(BRIBE.loyalAt);
    const r = applyAction(ctx, withRoll(state, 0.0001, true), "carthage", { type: "bribe", diplomatId: "envoy", armyId: "field" });
    assert.ok(r.ok);
    assert.equal(r.state.armies.field.owner, "rome");
  });
});
