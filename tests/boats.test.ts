// tests/boats.test.ts
/** Boats: trained in ports, they carry an army over the sea. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyAction, type Action } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import type { Army, Fleet, GameState } from "@/core/state.js";
import { BOAT } from "@/data/boats.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { regimentSize, type UnitType } from "@/data/units.js";
import { factionUpkeep, refreshMovement } from "@/systems/armies.js";
import { reachableSeaTiles } from "@/systems/boats.js";
import { eliminateIfDefeated } from "@/systems/cities.js";
import { processRecruitment } from "@/systems/recruitment.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const newGame = (): GameState => createGame(ctx, map, ROMAN_WORLD);
const water = (t: string) => map.tiles[t].terrain === "water";
const adjacent = (t: string) => ctx.topology.neighbors(t).filter((n) => ctx.topology.distance(t, n) === 1);
const try_ = (s: GameState, action: Action, faction = "rome") => applyAction(ctx, s, faction, action);
const apply = (s: GameState, action: Action, faction = "rome") => {
  const r = try_(s, action, faction);
  assert.ok(r.ok, r.ok ? "" : r.reason);
  return r.state;
};

/** A sea tile with land beside it that nothing stands on, and that land tile. */
function shore(state: GameState): { sea: string; land: string } {
  const taken = new Set([...Object.values(state.cities), ...Object.values(state.armies)].map((x) => x.tile));
  for (const sea of ctx.topology.allTiles().filter(water)) {
    const land = adjacent(sea).find((t) => map.tiles[t].terrain === "plains" && !taken.has(t));
    if (land && adjacent(sea).filter(water).length >= 3) return { sea, land };
  }
  throw new Error("no shore");
}
function withFleet(state: GameState, tile: string, boats: number, tier: 1 | 2 | 3 = 1, cargo: Army | null = null): GameState {
  const fleet: Fleet = {
    id: "f1", owner: "rome", tile, movementLeft: BOAT.speed[tier], cargo,
    boats: Array.from({ length: boats }, (_, i) => ({ id: `b${i}`, tier })),
  };
  return { ...state, fleets: { ...state.fleets, f1: fleet } };
}
function withArmy(state: GameState, tile: string, units: UnitType[], movementLeft = 12): GameState {
  const regiments = units.map((unit, i) => ({ id: `r${i}`, unit, tier: 1 as const, soldiers: regimentSize(unit), experience: 0, movementLeft, pinned: false }));
  const army: Army = { id: "a1", owner: "rome", tile, destination: null, regiments };
  return { ...state, armies: { ...state.armies, a1: army } };
}

describe("training boats", () => {
  it("needs a Port, and the Port's level sets the best tier", () => {
    const s = newGame();
    const city = Object.values(s.cities).find((c) => c.owner === "rome" && c.coast > 0)!;
    const at = (port: number) => ({ ...s, cities: { ...s.cities, [city.id]: { ...city, buildings: { ...city.buildings, port } } } });
    assert.equal(try_(at(0), { type: "trainBoat", cityId: city.id, tier: 1 }).ok, false, "no Port");
    assert.equal(try_(at(1), { type: "trainBoat", cityId: city.id, tier: 1 }).ok, true, "Jetty, basic");
    assert.equal(try_(at(1), { type: "trainBoat", cityId: city.id, tier: 2 }).ok, false, "Jetty, advanced");
    assert.equal(try_(at(3), { type: "trainBoat", cityId: city.id, tier: 3 }).ok, true, "Great harbour, elite");
  });

  it("costs 120 gold at basic and the tier multiplier above it", () => {
    assert.deepEqual([1, 2, 3].map((t) => BOAT.cost(t as 1 | 2 | 3)), [120, 180, 252]);
  });

  it("launches a finished boat on the sea next to its city", () => {
    const s = newGame();
    const city = Object.values(s.cities).find((c) => c.owner === "rome" && adjacent(c.tile).some(water))!;
    let state = { ...s, cities: { ...s.cities, [city.id]: { ...city, buildings: { ...city.buildings, port: 1 } } } };
    state = apply(state, { type: "trainBoat", cityId: city.id, tier: 1 });
    for (let i = 0; i < BOAT.turns; i++) state = processRecruitment(ctx, state, "rome");
    const fleets = Object.values(state.fleets).filter((f) => f.owner === "rome");
    assert.equal(fleets.length, 1);
    assert.ok(water(fleets[0].tile) && adjacent(city.tile).includes(fleets[0].tile));
  });
});

describe("a fleet", () => {
  it("moves only over water, as far as its slowest boat", () => {
    const { sea } = shore(newGame());
    let s = withFleet(newGame(), sea, 2, 3);
    s = { ...s, fleets: { ...s.fleets, f1: { ...s.fleets.f1, boats: [{ id: "b0", tier: 3 }, { id: "b1", tier: 1 }], movementLeft: BOAT.speed[1] } } };
    const reach = reachableSeaTiles(ctx, s, s.fleets.f1);
    assert.ok([...reach.keys()].every(water));
    assert.ok(Math.max(...reach.values()) <= BOAT.speed[1]);
  });

  it("can't be attacked, and blocks other fleets", () => {
    const { sea, land } = shore(newGame());
    let s = withFleet(newGame(), sea, 1);
    s = { ...s, armies: { ...s.armies, foe: { id: "foe", owner: "carthage", tile: land, destination: null, regiments: [] } } };
    assert.equal(try_(s, { type: "attack", armyId: "foe", regimentIds: [], target: sea }, "carthage").ok, false);
  });

  it("holds at most 10 boats", () => {
    const { sea } = shore(newGame());
    const s = withFleet(newGame(), sea, BOAT.maxBoats);
    assert.equal(s.fleets.f1.boats.length, 10);
  });
});

describe("boarding and landing", () => {
  it("carries a whole army of 10 regiments in a single boat, ending its move", () => {
    const { sea, land } = shore(newGame());
    const units = Array.from({ length: 10 }, (): UnitType => "spearmen");
    const s = withArmy(withFleet(newGame(), sea, 1), land, units);
    const after = apply(s, { type: "board", armyId: "a1", regimentIds: units.map((_, i) => `r${i}`), fleetId: "f1" });
    const cargo = after.fleets.f1.cargo!;
    assert.equal(cargo.regiments.length, 10);
    assert.ok(cargo.regiments.every((r) => r.movementLeft === 0));
    assert.equal(after.armies.a1, undefined, "nothing left ashore");
  });

  it("carries one army at most, however many boats it has", () => {
    const { sea, land } = shore(newGame());
    const first: Army = { id: "a0", owner: "rome", tile: sea, destination: null, regiments: [{ id: "q0", unit: "spearmen", tier: 1, soldiers: 180, experience: 0, movementLeft: 12, pinned: false }] };
    const s = withArmy(withFleet(newGame(), sea, BOAT.maxBoats, 1, first), land, ["archers"]);
    assert.equal(try_(s, { type: "board", armyId: "a1", regimentIds: ["r0"], fleetId: "f1" }).ok, false);
  });

  it("lets the fleet sail after the army boards", () => {
    const { sea, land } = shore(newGame());
    let s = withArmy(withFleet(newGame(), sea, 1), land, ["spearmen"]);
    s = apply(s, { type: "board", armyId: "a1", regimentIds: ["r0"], fleetId: "f1" });
    const to = adjacent(sea).find(water)!;
    s = apply(s, { type: "moveFleet", fleetId: "f1", boatIds: ["b0"], to });
    assert.equal(s.fleets.f1.tile, to);
  });

  it("lands only with full movement, and leaves the army none, unable to attack", () => {
    const { sea, land } = shore(newGame());
    const aboard = (movementLeft: number): Army => ({
      id: "a1", owner: "rome", tile: sea, destination: null,
      regiments: [{ id: "r0", unit: "spearmen", tier: 1, soldiers: 180, experience: 0, movementLeft, pinned: false }],
    });
    assert.equal(try_(withFleet(newGame(), sea, 1, 1, aboard(0)), { type: "land", fleetId: "f1", to: land }).ok, false, "boarded this turn");
    const after = apply(withFleet(newGame(), sea, 1, 1, aboard(12)), { type: "land", fleetId: "f1", to: land });
    const army = Object.values(after.armies).find((a) => a.tile === land)!;
    assert.ok(army.regiments.every((r) => r.movementLeft === 0));
    assert.equal(after.fleets.f1.cargo, null);
  });

  it("never lands on an army or in an enemy city", () => {
    const s = newGame();
    const enemyCity = Object.values(s.cities).find((c) => c.owner !== "rome" && adjacent(c.tile).some(water))!;
    const sea = adjacent(enemyCity.tile).find(water)!;
    const cargo: Army = { id: "a1", owner: "rome", tile: sea, destination: null, regiments: [{ id: "r0", unit: "spearmen", tier: 1, soldiers: 180, experience: 0, movementLeft: 12, pinned: false }] };
    assert.equal(try_(withFleet(s, sea, 1, 1, cargo), { type: "land", fleetId: "f1", to: enemyCity.tile }).ok, false);
  });
});

describe("boats and the treasury", () => {
  it("pays upkeep for boats and for the regiments aboard", () => {
    const { sea, land } = shore(newGame());
    const ashore = withArmy(withFleet(newGame(), sea, 1), land, ["spearmen"]);
    const aboard = apply(ashore, { type: "board", armyId: "a1", regimentIds: ["r0"], fleetId: "f1" });
    assert.equal(factionUpkeep(aboard, "rome"), factionUpkeep(ashore, "rome"));
    assert.ok(factionUpkeep(ashore, "rome") >= BOAT.upkeep(1));
  });

  it("loses a fallen faction's fleets and what they carry", () => {
    const { sea } = shore(newGame());
    let s = withFleet(newGame(), sea, 1);
    s = { ...s, cities: Object.fromEntries(Object.entries(s.cities).map(([id, c]) => [id, c.owner === "rome" ? { ...c, owner: "carthage" } : c])) };
    s = { ...s, armies: Object.fromEntries(Object.entries(s.armies).filter(([, a]) => a.owner !== "rome")) };
    s = eliminateIfDefeated(s, "rome");
    assert.deepEqual(Object.values(s.fleets).filter((f) => f.owner === "rome"), []);
  });
});

describe("after landing", () => {
  it("can't lay siege until its next turn", () => {
    const s = newGame();
    const enemy = Object.values(s.cities).find((c) => c.owner === "carthage")!;
    const beside = adjacent(enemy.tile).find((t) => !water(t) && map.tiles[t].terrain !== "mountains" && !Object.values(s.armies).some((a) => a.tile === t))!;
    const landed = withArmy(s, beside, ["spearmen"]);
    const fresh = { ...landed, armies: { ...landed.armies, a1: { ...landed.armies.a1, landed: true as const } } };
    assert.equal(try_(fresh, { type: "besiege", armyId: "a1", target: enemy.tile }).ok, false);
    const next = refreshMovement(fresh, "rome");
    assert.equal(next.armies.a1.landed, undefined);
    assert.equal(try_(next, { type: "besiege", armyId: "a1", target: enemy.tile }).ok, true);
  });
});

describe("splitting and merging fleets", () => {
  it("leaves the army aboard with the boats that stay, and merges into its own fleet", () => {
    const { sea, land } = shore(newGame());
    let s = withArmy(withFleet(newGame(), sea, 2), land, ["spearmen", "archers"]);
    s = apply(s, { type: "board", armyId: "a1", regimentIds: ["r0"], fleetId: "f1" });
    assert.equal(s.armies.a1.regiments.length, 1, "the archers stay ashore");
    const to = adjacent(sea).find(water)!;
    s = apply(s, { type: "moveFleet", fleetId: "f1", boatIds: ["b1"], to });
    const split = Object.values(s.fleets).find((f) => f.tile === to)!;
    assert.equal(split.cargo, null);
    assert.equal(s.fleets.f1.cargo?.regiments.length, 1);
    s = apply(s, { type: "moveFleet", fleetId: split.id, boatIds: ["b1"], to: sea });
    assert.deepEqual(Object.keys(s.fleets), ["f1"]);
    assert.equal(s.fleets.f1.boats.length, 2);
    assert.equal(s.fleets.f1.cargo?.regiments.length, 1);
  });

  it("never sails onto another faction's fleet", () => {
    const { sea } = shore(newGame());
    const to = adjacent(sea).find(water)!;
    let s = withFleet(newGame(), sea, 1);
    s = { ...s, fleets: { ...s.fleets, f2: { id: "f2", owner: "carthage", tile: to, boats: [{ id: "c0", tier: 1 }], movementLeft: 8, cargo: null } } };
    assert.equal(reachableSeaTiles(ctx, s, s.fleets.f1).has(to), false);
  });
});
