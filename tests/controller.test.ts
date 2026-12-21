/** The game controller: AI turns, and the playback hook the browser uses to show them. */
import assert from "node:assert/strict";
import { it } from "node:test";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { applyAction } from "@/core/actions.js";
import { cityAt, currentFaction, type Army, type GameState } from "@/core/state.js";
import { TERRAIN } from "@/data/terrain.js";
import { regimentSize } from "@/data/units.js";
import { deserialize, serialize } from "@/game/save.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { GameController, type AiStep, type ControllerOptions } from "@/game/controller.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };

/** Ends the player's turn and waits until it comes round again. */
function playRound(options: ControllerOptions): Promise<GameState> {
  const controller = new GameController(ctx, createGame(ctx, map, ROMAN_WORLD), options);
  const player = currentFaction(controller.getState()).id;
  return new Promise((done) => {
    controller.subscribe((state) => {
      if (state.turn > 1 && currentFaction(state).id === player) done(state);
    });
    const result = controller.dispatch(player, { type: "endTurn" });
    assert.ok(result.ok);
  });
}

it("shows every AI action to the playback hook, in order, then plays on", async () => {
  const steps: AiStep[] = [];
  const final = await playRound({ aiTurnDelayMs: 0, showAiAction: async (step) => void steps.push(step) });
  assert.ok(steps.length > 13, `${steps.length} AI actions`);
  for (let i = 1; i < steps.length; i++) assert.equal(steps[i].before, steps[i - 1].after, `step ${i} starts where ${i - 1} ended`);
  const ais = final.factions.filter((f) => f.controller === "ai" && f.alive).length;
  assert.equal(steps.filter((s) => s.action.type === "endTurn").length, ais, "every AI ends its turn once");
  assert.equal(steps[steps.length - 1].after, final);
});

it("plays the same game with or without the hook", async () => {
  const watched = await playRound({ aiTurnDelayMs: 0, showAiAction: async () => {} });
  const plain = await playRound({ aiTurnDelayMs: 0 });
  assert.deepEqual(watched, plain);
});

it("loading a game while AI turns run drops the old game's turns and plays on from the loaded one", async () => {
  const fresh = createGame(ctx, map, ROMAN_WORLD);
  const player = currentFaction(fresh).id;
  let release: () => void = () => {};
  let paused = false;
  const controller = new GameController(ctx, fresh, {
    aiTurnDelayMs: 0,
    // The first AI action waits until the game has been loaded.
    showAiAction: () => {
      if (paused) return Promise.resolve();
      paused = true;
      return new Promise<void>((done) => (release = done));
    },
  });
  assert.ok(controller.dispatch(player, { type: "endTurn" }).ok);
  while (!paused) await new Promise((done) => setTimeout(done, 0));

  // Load the game as it was at the start, mid-way through the first AI's turn.
  controller.load(fresh);
  assert.equal(controller.getState(), fresh);
  release();
  await new Promise((done) => setTimeout(done, 10));
  assert.equal(controller.getState(), fresh, "the old game's AI turns don't touch the loaded one");

  // The loaded game plays on as any other.
  const round = new Promise<GameState>((done) =>
    controller.subscribe((state) => {
      if (state.turn > 1 && currentFaction(state).id === player) done(state);
    }),
  );
  assert.ok(controller.dispatch(player, { type: "endTurn" }).ok);
  assert.deepEqual(await round, await playRound({ aiTurnDelayMs: 0 }));
});

/**
 * A game paused on an AI's turn: Carthage has just attacked a lone Roman army
 * that could withdraw, and waits for the player's answer.
 */
function attackOnPlayer(): GameState {
  const fresh = createGame(ctx, map, ROMAN_WORLD);
  const topo = ctx.topology;
  const open = (t: string) => TERRAIN[fresh.tiles[t].terrain].passable && !cityAt(fresh, t);
  const here = topo.allTiles().find((t) => open(t) && topo.neighbors(t).every(open) && topo.neighbors(t).every((n) => topo.neighbors(n).every(open)))!;
  const there = topo.neighbors(here)[0];
  const regiment = (id: string) => ({ id, unit: "spearmen" as const, tier: 1 as const, soldiers: regimentSize("spearmen"), experience: 0, movementLeft: 12, pinned: false });
  const romans: Army = { id: "t-rome", owner: "rome", tile: here, destination: null, regiments: [regiment("t-r1")] };
  const carthaginians: Army = { id: "t-carth", owner: "carthage", tile: there, destination: null, regiments: [regiment("t-c1"), regiment("t-c2")] };
  let state: GameState = { ...fresh, armies: { [romans.id]: romans, [carthaginians.id]: carthaginians } };
  state = { ...state, currentFactionIndex: state.factions.findIndex((f) => f.id === "carthage") };
  const attacked = applyAction(ctx, state, "carthage", { type: "attack", armyId: "t-carth", regimentIds: ["t-c1", "t-c2"], target: here, stance: "steady" });
  assert.ok(attacked.ok && attacked.state.pendingAttack?.defender === "rome");
  return attacked.state;
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

it("waits during an AI's turn for the player to answer an attack, then carries on", async () => {
  const paused = attackOnPlayer();
  const controller = new GameController(ctx, paused, { aiTurnDelayMs: 0 });
  controller.start();
  await tick();
  assert.equal(controller.getState(), paused, "nothing moves while the player is asked");

  const back = new Promise<GameState>((done) =>
    controller.subscribe((state) => {
      if (currentFaction(state).id === "rome") done(state);
    }),
  );
  assert.ok(controller.dispatch("rome", { type: "answerAttack", choice: "withdraw" }).ok);
  const state = await back;
  assert.equal(state.pendingAttack, null);
  assert.ok(state.log.some((e) => e.text === "Rome withdrew before Carthage's attack."));
});

it("reopens on the question when a game saved while it was asked is loaded", async () => {
  const loaded = deserialize(serialize(attackOnPlayer(), ROMAN_WORLD.name), ROMAN_WORLD.name);
  assert.ok(loaded.ok);
  const controller = new GameController(ctx, createGame(ctx, map, ROMAN_WORLD), { aiTurnDelayMs: 0 });
  controller.load(loaded.save.state);
  await tick();
  assert.deepEqual(controller.getState().pendingAttack, attackOnPlayer().pendingAttack);
  assert.ok(controller.dispatch("rome", { type: "answerAttack", choice: "fight" }).ok);
});

it("waits for the player's stance even when the army attacked can't withdraw", async () => {
  // The Roman army already withdrew once this round: it may only pick a stance and fight.
  const asked = attackOnPlayer();
  const marked = { ...asked, armies: { ...asked.armies, "t-rome": { ...asked.armies["t-rome"], withdrew: true as const } } };
  const controller = new GameController(ctx, marked, { aiTurnDelayMs: 0 });
  controller.start();
  await tick();
  assert.equal(controller.getState(), marked, "nothing moves while the player is asked");
  assert.ok(!controller.dispatch("rome", { type: "answerAttack", choice: "withdraw" }).ok, "it can't withdraw");
  assert.ok(controller.dispatch("rome", { type: "answerAttack", choice: "fight", stance: "skirmish" }).ok);
  const battle = controller.getState().battles.at(-1)!;
  assert.equal(battle.defenderStance, "skirmish");
  assert.equal(battle.attackerStance, "steady");
});
