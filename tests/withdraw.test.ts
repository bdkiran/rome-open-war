/**
 * Withdrawing from an attack: an army that's attacked may fall back instead
 * of fighting, losing nothing, once until its owner's next turn. The attack
 * waits for the defender's answer, and nothing else happens meanwhile.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nextAction } from "@/ai/ai.js";
import { applyAction, type Action } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { armyAt, cityAt, currentFaction, type Army, type GameState, type Regiment } from "@/core/state.js";
import { COMBAT, STANCES, type Stance } from "@/data/combat.js";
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
function regiments(unit: UnitType, count: number): Regiment[] {
  return Array.from({ length: count }, () => ({
    id: `w${next++}`,
    unit,
    tier: 1 as const,
    soldiers: regimentSize(unit),
    experience: 0,
    movementLeft: 12,
    pinned: false,
  }));
}

function withArmy(state: GameState, id: string, owner: string, tile: string, regs: Regiment[]): GameState {
  const army: Army = { id, owner, tile, destination: null, regiments: regs };
  return { ...state, armies: { ...state.armies, [id]: army } };
}

/** Tiles within `radius` steps of a tile. */
function around(tile: string, radius: number): string[] {
  const seen = new Set([tile]);
  let edge = [tile];
  for (let i = 0; i < radius; i++) edge = edge.flatMap((t) => topo.neighbors(t)).filter((t) => !seen.has(t) && seen.add(t));
  return [...seen];
}

/** Open land with no city and no sea within `radius` tiles. */
function openGround(state: GameState, radius = 5): string {
  return topo.allTiles().find((t) => around(t, radius).every((u) => TERRAIN[state.tiles[u].terrain].passable && !cityAt(state, u)))!;
}

function apply(state: GameState, factionId: string, action: Action): GameState {
  const result = applyAction(ctx, state, factionId, action);
  assert.ok(result.ok, result.ok ? "" : result.reason);
  return result.state;
}

/** An attack by all of an army; with a stance, as the AI gives one, it's fought as soon as the defender stands. */
function attackAction(state: GameState, armyId: string, target: string, stance?: Stance): Action {
  return { type: "attack", armyId, regimentIds: state.armies[armyId].regiments.map((r) => r.id), target, ...(stance ? { stance } : {}) };
}

/** Steps as the crow flies from a tile to the nearest city of `owner`. */
function homeDistance(state: GameState, owner: string, tile: string): number {
  return Math.min(...Object.values(state.cities).filter((c) => c.owner === owner).map((c) => topo.distance(tile, c.tile)));
}

/**
 * An attack the defence can't withdraw from still waits, for the defender's
 * stance: Withdraw is refused, Fight is one battle.
 */
function mustFight(after: GameState, battles: number): void {
  const pending = after.pendingAttack;
  assert.ok(pending, "the attack waits for the defender's stance");
  const withdraw = applyAction(ctx, after, pending.defender, { type: "answerAttack", choice: "withdraw" });
  assert.ok(!withdraw.ok, "it can't withdraw");
  const stood = apply(after, pending.defender, { type: "answerAttack", choice: "fight" });
  const fought = stood.pendingAttack ? apply(stood, pending.attacker, { type: "pressAttack", stance: "steady" }) : stood;
  assert.equal(fought.pendingAttack, null);
  assert.equal(fought.nextBattleNumber, battles + 1);
}

const soldiersOf = (army: Army | undefined) => army?.regiments.reduce((sum, r) => sum + r.soldiers, 0) ?? 0;

/** Rome's army next to a lone Carthaginian army on open ground, Rome to move. */
function standoff(romans = 4, carthaginians = 1): { state: GameState; here: string; there: string } {
  let state = emptyGame();
  const here = openGround(state);
  const there = topo.neighbors(here)[0];
  state = withArmy(state, "rome-a", "rome", here, regiments("spearmen", romans));
  state = withArmy(state, "carth-a", "carthage", there, regiments("militia", carthaginians));
  return { state, here, there };
}

describe("an attack on an army that could withdraw", () => {
  it("waits for the defender's answer: no battle yet, and the attacker keeps its movement", () => {
    const { state, there } = standoff();
    const after = apply(state, "rome", attackAction(state, "rome-a", there));
    assert.deepEqual(after.pendingAttack, { attacker: "rome", defender: "carthage", armyId: "rome-a", regimentIds: state.armies["rome-a"].regiments.map((r) => r.id), target: there });
    assert.equal(after.nextBattleNumber, state.nextBattleNumber);
    assert.deepEqual(after.armies["rome-a"].regiments.map((r) => r.movementLeft), state.armies["rome-a"].regiments.map((r) => r.movementLeft));
    assert.deepEqual(brokenRules(after), []);
  });

  it("lets nothing else happen until the defender answers", () => {
    const { state, there } = standoff();
    const after = apply(state, "rome", attackAction(state, "rome-a", there));
    for (const [faction, action] of [
      ["rome", { type: "endTurn" }],
      ["rome", { type: "answerAttack", choice: "fight" }],
      ["carthage", { type: "endTurn" }],
    ] as const) {
      const result = applyAction(ctx, after, faction, action);
      assert.ok(!result.ok, `${faction} ${action.type} was allowed`);
    }
  });

  it("withdrawn, falls back up to the withdrawal distance, losing nothing", () => {
    const { state, there } = standoff();
    const paused = apply(state, "rome", attackAction(state, "rome-a", there));
    const after = apply(paused, "carthage", { type: "answerAttack", choice: "withdraw" });
    const moved = after.armies["carth-a"];
    assert.equal(after.pendingAttack, null);
    assert.equal(after.nextBattleNumber, state.nextBattleNumber, "no battle");
    assert.ok(moved.withdrew);
    assert.ok(topo.distance(there, moved.tile) <= COMBAT.withdrawTiles && moved.tile !== there);
    assert.ok(homeDistance(state, "carthage", moved.tile) < homeDistance(state, "carthage", there), "toward home");
    assert.equal(soldiersOf(moved), soldiersOf(state.armies["carth-a"]));
    assert.ok(after.log.some((e) => e.text.includes("withdrew before")));
    assert.equal(currentFaction(after).id, "rome", "still Rome's turn");
    assert.deepEqual(brokenRules(after), []);
  });

  it("stood, waits for the attacker's stance; then it's a battle, and the attacker pays for it", () => {
    const { state, there } = standoff();
    const paused = apply(state, "rome", attackAction(state, "rome-a", there));
    const stood = apply(paused, "carthage", { type: "answerAttack", choice: "fight", stance: "aggressive" });
    assert.equal(stood.pendingAttack?.defenderStance, "aggressive");
    assert.equal(stood.nextBattleNumber, state.nextBattleNumber, "no battle yet");
    assert.equal(applyAction(ctx, stood, "carthage", { type: "answerAttack", choice: "withdraw" }).ok, false, "it can't take its answer back");
    assert.deepEqual(brokenRules(stood), []);
    const after = apply(stood, "rome", { type: "pressAttack", stance: "skirmish" });
    assert.equal(after.pendingAttack, null);
    const battle = after.battles.at(-1)!;
    assert.deepEqual([battle.attackerStance, battle.defenderStance], ["skirmish", "aggressive"]);
    assert.equal(after.nextBattleNumber, state.nextBattleNumber + 1);
    const attackers = Object.values(after.armies).filter((a) => a.owner === "rome");
    assert.ok(attackers.every((a) => a.regiments.every((r) => r.movementLeft <= 12 - COMBAT.attackMovementCost)));
  });

  it("stood, can be called off by the attacker: no battle, nothing lost", () => {
    const { state, there } = standoff();
    const paused = apply(state, "rome", attackAction(state, "rome-a", there));
    const stood = apply(paused, "carthage", { type: "answerAttack", choice: "fight" });
    assert.equal(applyAction(ctx, stood, "carthage", { type: "callOffAttack" }).ok, false, "only the attacker calls it off");
    const after = apply(stood, "rome", { type: "callOffAttack" });
    assert.equal(after.pendingAttack, null);
    assert.equal(after.nextBattleNumber, state.nextBattleNumber);
    assert.deepEqual(after.armies, stood.armies);
    assert.deepEqual(brokenRules(after), []);
  });

  it("given a stance with the attack, is fought as soon as the defender stands", () => {
    const { state, there } = standoff();
    const paused = apply(state, "rome", attackAction(state, "rome-a", there, "aggressive"));
    const after = apply(paused, "carthage", { type: "answerAttack", choice: "fight" });
    assert.equal(after.pendingAttack, null);
    assert.equal(after.nextBattleNumber, state.nextBattleNumber + 1);
  });

  it("can't withdraw twice before its owner's next turn, and may again after it", () => {
    const { state, there } = standoff();
    let s = apply(state, "rome", attackAction(state, "rome-a", there));
    s = apply(s, "carthage", { type: "answerAttack", choice: "withdraw" });
    const fled = s.armies["carth-a"];
    // Another Roman army next to it attacks: it may only pick its stance and fight.
    const beside = topo.neighbors(fled.tile).find((t) => !armyAt(s, t) && TERRAIN[s.tiles[t].terrain].passable && !cityAt(s, t))!;
    s = withArmy(s, "rome-b", "rome", beside, regiments("spearmen", 4));
    mustFight(apply(s, "rome", attackAction(s, "rome-b", fled.tile)), s.nextBattleNumber);

    // At the start of Carthage's turn the mark goes.
    let t = s;
    while (currentFaction(t).id !== "carthage") t = apply(t, currentFaction(t).id, { type: "endTurn" });
    assert.equal(t.armies["carth-a"].withdrew, undefined);
  });

  it("starts its owner's next turn with only part of its movement; one that fought keeps it all", () => {
    const toCarthage = (s: GameState) => {
      while (currentFaction(s).id !== "carthage") s = apply(s, currentFaction(s).id, { type: "endTurn" });
      return s;
    };
    const { state, there } = standoff();
    const paused = apply(state, "rome", attackAction(state, "rome-a", there));
    const withdrawn = toCarthage(apply(paused, "carthage", { type: "answerAttack", choice: "withdraw" }));
    const reduced = Math.floor(12 * COMBAT.withdrawMovement * 2) / 2;
    assert.ok(withdrawn.armies["carth-a"].regiments.every((r) => r.movementLeft === reduced));

    const strong = standoff(1, 8);
    const pausedStrong = apply(strong.state, "rome", attackAction(strong.state, "rome-a", strong.there, "steady"));
    const held = toCarthage(apply(pausedStrong, "carthage", { type: "answerAttack", choice: "fight" }));
    // Full movement (a general who rose in the battle rides faster).
    assert.ok(held.armies["carth-a"].regiments.every((r) => r.movementLeft >= 12));
  });

  it("isn't offered to an army cut off from home in the attacker's land", () => {
    const { state, there } = standoff();
    // Carthage has lost its cities, and everything around is Roman land.
    const cities = Object.fromEntries(Object.entries(state.cities).map(([id, c]) => [id, c.owner === "carthage" ? { ...c, owner: "macedon" } : c]));
    const territory = { ...state.territory };
    const romanCity = Object.values(state.cities).find((c) => c.owner === "rome")!.id;
    for (const t of around(there, COMBAT.withdrawTiles + 1)) territory[t] = { owner: "rome", cityId: romanCity };
    const cutOff = { ...state, cities, territory };
    mustFight(apply(cutOff, "rome", attackAction(cutOff, "rome-a", there)), state.nextBattleNumber);
  });

  it("isn't offered to a garrison, or to a defence that a garrison joins", () => {
    let state = emptyGame();
    const carthago = Object.values(state.cities).find((c) => c.name === "Carthago")!;
    const outside = topo.neighbors(carthago.tile).find((t) => TERRAIN[state.tiles[t].terrain].passable && !cityAt(state, t))!;
    state = withArmy(state, "rome-a", "rome", outside, regiments("spearmen", 4));
    state = withArmy(state, "carth-g", "carthage", carthago.tile, regiments("militia", 1));
    mustFight(apply(state, "rome", attackAction(state, "rome-a", carthago.tile)), state.nextBattleNumber);

    // A field army next to Carthago, with the garrison beside it: they all fight.
    const field = topo.neighbors(carthago.tile).find((t) => t !== outside && TERRAIN[state.tiles[t].terrain].passable && !cityAt(state, t) && topo.distance(t, outside) === 1);
    if (field) {
      const s = withArmy(state, "carth-f", "carthage", field, regiments("militia", 1));
      mustFight(apply(s, "rome", attackAction(s, "rome-a", field)), s.nextBattleNumber);
    }
  });
});

describe("besiegers", () => {
  it("can't withdraw from a sally: they fight", () => {
    let state = emptyGame();
    const carthago = Object.values(state.cities).find((c) => c.name === "Carthago")!;
    const outside = topo.neighbors(carthago.tile).find((t) => TERRAIN[state.tiles[t].terrain].passable && !cityAt(state, t))!;
    state = withArmy(state, "rome-a", "rome", outside, regiments("spearmen", 1));
    state = withArmy(state, "carth-g", "carthage", carthago.tile, regiments("spearmen", 8));
    state = apply(state, "rome", { type: "besiege", armyId: "rome-a", target: carthago.tile });
    while (currentFaction(state).id !== "carthage") state = apply(state, currentFaction(state).id, { type: "endTurn" });
    mustFight(apply(state, "carthage", attackAction(state, "carth-g", outside)), state.nextBattleNumber);
  });

  it("beaten by a sally, can't withdraw from the follow-up attack", () => {
    let state = emptyGame();
    const carthago = Object.values(state.cities).find((c) => c.name === "Carthago")!;
    const outside = topo.neighbors(carthago.tile).find((t) => TERRAIN[state.tiles[t].terrain].passable && !cityAt(state, t))!;
    state = withArmy(state, "rome-a", "rome", outside, regiments("spearmen", 3));
    state = withArmy(state, "carth-g", "carthage", carthago.tile, regiments("spearmen", 10));
    state = apply(state, "rome", { type: "besiege", armyId: "rome-a", target: carthago.tile });
    while (currentFaction(state).id !== "carthage") state = apply(state, currentFaction(state).id, { type: "endTurn" });
    let s = apply(state, "carthage", attackAction(state, "carth-g", outside, "steady"));
    s = apply(s, "rome", { type: "answerAttack", choice: "fight" });
    const fled = Object.values(s.armies).find((a) => a.owner === "rome");
    assert.ok(fled, "the besiegers got away");
    assert.equal(fled.fled, true);
    assert.equal(fled.withdrew, undefined);

    // Another Carthaginian army catches them: they may only pick a stance and fight.
    const beside = topo.neighbors(fled.tile).find((t) => !armyAt(s, t) && TERRAIN[s.tiles[t].terrain].passable && !cityAt(s, t))!;
    s = withArmy(s, "carth-b", "carthage", beside, regiments("spearmen", 4));
    mustFight(apply(s, "carthage", attackAction(s, "carth-b", fled.tile)), s.nextBattleNumber);
  });
});

describe("the AI as defender", () => {
  it("withdraws when it's badly outmatched, and fights when it isn't", () => {
    const weak = standoff(8, 1);
    const paused = apply(weak.state, "rome", attackAction(weak.state, "rome-a", weak.there));
    assert.deepEqual(nextAction(ctx, paused, "carthage"), { type: "answerAttack", choice: "withdraw" });

    const strong = standoff(1, 8);
    const pausedStrong = apply(strong.state, "rome", attackAction(strong.state, "rome-a", strong.there));
    const answer = nextAction(ctx, pausedStrong, "carthage");
    assert.ok(answer.type === "answerAttack" && answer.choice === "fight" && answer.stance && STANCES.includes(answer.stance));
  });
});
