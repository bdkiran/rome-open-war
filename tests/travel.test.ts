/** Scouts and diplomats sent on journeys of several turns. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyAction } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import type { GameState } from "@/core/state.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { SCOUT } from "@/data/scouts.js";
import { refreshMovement } from "@/systems/armies.js";
import { continueTravels, travelRoute, type AgentKind } from "@/systems/travel.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const start = createGame(ctx, map, ROMAN_WORLD);
const city = (name: string) => Object.values(start.cities).find((c) => c.name === name)!;
const scout = Object.values(start.scouts).find((s) => s.owner === "rome")!;
const diplomat = Object.values(start.diplomats).find((d) => d.owner === "rome")!;
const far = city("Alesia").tile;
const besideFar = ctx.topology.neighbors(far).find((t) => map.tiles[t].terrain !== "water")!;

function send(state: GameState, agent: AgentKind, id: string, destination: string, faction = "rome") {
  return applyAction(ctx, state, faction, { type: "sendAgent", agent, id, destination });
}
function sent(state: GameState, agent: AgentKind, id: string, destination: string): GameState {
  const r = send(state, agent, id, destination);
  assert.ok(r.ok, r.ok ? "" : r.reason);
  return r.state;
}
/** Rome's turns pass until its journeys are over: the turns it took. */
function turnsUntilDone(state: GameState): { state: GameState; turns: number } {
  let turns = 0;
  while ([...Object.values(state.scouts), ...Object.values(state.diplomats)].some((a) => a.owner === "rome" && a.destination)) {
    state = continueTravels(ctx, refreshMovement(state, "rome"), "rome");
    assert.ok(++turns < 50, "it gets there");
  }
  return { state, turns };
}

describe("journeys of several turns", () => {
  it("a scout goes as far as it can at once, then on each turn, arriving when its route says", () => {
    const off = sent(start, "scout", scout.id, far);
    const going = off.scouts[scout.id];
    assert.notEqual(going.tile, scout.tile);
    assert.notEqual(going.tile, far);
    assert.equal(going.destination, far);
    const { route, turns } = travelRoute(ctx, off, "scout", going);
    assert.equal(route.at(-1), far);
    const done = turnsUntilDone(off);
    assert.equal(done.state.scouts[scout.id].tile, far);
    assert.equal("destination" in done.state.scouts[scout.id], false);
    assert.equal(done.turns, turns.at(-1));
  });

  it("goes on by itself as its owner's turn ends", () => {
    const off = refreshMovement(sent(start, "scout", scout.id, far), "rome");
    const ended = applyAction(ctx, off, "rome", { type: "endTurn" });
    assert.ok(ended.ok);
    assert.notEqual(ended.state.scouts[scout.id].tile, off.scouts[scout.id].tile);
  });

  it("a tile in reach this turn is an ordinary move", () => {
    const near = ctx.topology.neighbors(scout.tile).find((t) => map.tiles[t].terrain === "plains")!;
    const state = sent(start, "scout", scout.id, near);
    assert.equal(state.scouts[scout.id].tile, near);
    assert.equal("destination" in state.scouts[scout.id], false);
    assert.ok(state.scouts[scout.id].movementLeft < SCOUT.movement);
  });

  it("a diplomat travels, but never into another faction's city", () => {
    const refused = send(start, "diplomat", diplomat.id, far);
    assert.match(refused.ok ? "" : refused.reason, /can't enter/);
    const { state } = turnsUntilDone(sent(start, "diplomat", diplomat.id, besideFar));
    assert.equal(state.diplomats[diplomat.id].tile, besideFar);
  });

  it("stops when cancelled, or moved elsewhere", () => {
    const off = sent(start, "scout", scout.id, far);
    const halted = applyAction(ctx, off, "rome", { type: "haltAgent", agent: "scout", id: scout.id });
    assert.ok(halted.ok);
    assert.equal("destination" in halted.state.scouts[scout.id], false);
    const rested = refreshMovement(off, "rome");
    const near = ctx.topology.neighbors(rested.scouts[scout.id].tile).find((t) => map.tiles[t].terrain !== "water")!;
    const moved = applyAction(ctx, rested, "rome", { type: "moveScout", scoutId: scout.id, to: near });
    assert.ok(moved.ok);
    assert.equal("destination" in moved.state.scouts[scout.id], false);
  });

  it("gives up beside a tile another of its faction's scouts holds", () => {
    const other = { id: "s2", owner: "rome", tile: far, movementLeft: 0 };
    const { state } = turnsUntilDone(sent({ ...start, scouts: { ...start.scouts, s2: other } }, "scout", scout.id, far));
    assert.equal(ctx.topology.distance(state.scouts[scout.id].tile, far), 1);
  });

  it("a diplomat can leave a city lost around him", () => {
    const lost: GameState = { ...start, cities: { ...start.cities, [city("Roma").id]: { ...city("Roma"), owner: "carthage" } } };
    assert.equal(diplomat.tile, city("Roma").tile);
    assert.ok(send(lost, "diplomat", diplomat.id, besideFar).ok);
  });

  it("refuses sea, its own tile and other factions' agents", () => {
    const sea = ctx.topology.allTiles().find((t) => map.tiles[t].terrain === "water")!;
    assert.equal(send(start, "scout", scout.id, sea).ok, false);
    assert.equal(send(start, "scout", scout.id, scout.tile).ok, false);
    assert.equal(send(start, "scout", scout.id, "nowhere").ok, false);
    assert.equal(send(start, "scout", scout.id, far, "carthage").ok, false);
  });
});
