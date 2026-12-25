/**
 * Plays a whole game with the AI controlling every faction except the
 * player, who just ends their turns (occupying any city that falls to them),
 * or, with `runaway`, is played by the AI too, from a head start.
 * Runs the real game code in Node, with no browser. Used by the test suite
 * (tests/) and the balance report (tools/simulate.ts).
 */
import { applyAction, type Action } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { armyAt, citiesOf, currentFaction, type GameState } from "@/core/state.js";
import { nextAction } from "@/ai/ai.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import type { Difficulty } from "@/data/difficulty.js";
import { regimentSize, type UnitType } from "@/data/units.js";
import type { VictoryPreset } from "@/data/gameSetup.js";
import { winner } from "@/systems/victory.js";

export interface SimulationOptions {
  /** Play until this turn is over (or the game is won). */
  turns: number;
  /** How the game can be won. Defaults to a long campaign, so whole games run their length whatever the start screen's default. */
  victory?: VictoryPreset;
  /** The passive player's faction. Defaults to the scenario's human (Rome). */
  playerFaction?: string;
  /** How the AI treats the player and the strongest faction. Defaults to the start screen's default. */
  difficulty?: Difficulty;
  /** Seeds the battles. Defaults to the scenario's own seed. */
  seed?: number;
  /** Give the passive player a strong garrison in each city, so the AIs fight each other. */
  garrison?: boolean;
  /**
   * Stand in for a strong human: the player's faction is played by the AI,
   * with a head start (RUNAWAY below), so it expands the way a good player
   * would and the AI's answer to a runaway player can be measured. Not with
   * `garrison`.
   */
  runaway?: boolean;
  /** Freeze every state, so any rule that mutates state instead of copying it throws. */
  freeze?: boolean;
  /** Plays on from this state (a loaded save) instead of starting a new game; `garrison` and `victory` then don't apply. */
  from?: GameState;
  /** Changes the starting state before play begins (for tests that need a particular situation). */
  prepare?: (ctx: GameContext, state: GameState) => GameState;
  /** Called at the start of every round, whether or not the player is still alive. */
  onRound?: (state: GameState) => void;
  /** Called after each AI action that went through, with the state before and after it. */
  onAction?: (before: GameState, action: Action, factionId: string, after: GameState) => void;
}

export interface SimulationResult {
  ctx: GameContext;
  state: GameState;
  /** Every action the AI tried that applyAction refused. Should be empty. */
  invalid: string[];
  /** AI turns that hit the action limit without ending. Should be empty. */
  stuck: string[];
  actions: number;
  actionsByType: Record<string, number>;
  mostActionsInOneTurn: number;
  /** Attacks on the passive player's armies that it could have withdrawn from: the prompts a player would have seen. It always fights. */
  prompts: number;
  /** Who won, how and on which turn, if the game ended before the turn limit. */
  winner: { factionId: string; reason: string; turn: number } | null;
  ms: number;
}

/** AI actions allowed in one turn before it's treated as stuck. */
const ACTION_LIMIT = 200;

/** Plays a game: see the top of this file. */
export function simulate(options: SimulationOptions): SimulationResult {
  const scenario = { ...ROMAN_WORLD, seed: options.seed ?? ROMAN_WORLD.seed };
  const map = scenario.mapEngine.createMap();
  const ctx: GameContext = { topology: map.topology };
  const keep = (s: GameState) => (options.freeze ? deepFreeze(s) : s);
  let state = options.from ?? createGame(ctx, map, scenario, { victory: options.victory ?? "long", playerFaction: options.playerFaction, difficulty: options.difficulty });
  const player = state.factions.find((f) => f.controller === "human")!.id;
  if (options.garrison && !options.from) state = garrisonCities(state, player);
  if (options.runaway && !options.from) state = headStart(state, player);
  if (options.prepare) state = options.prepare(ctx, state);
  state = keep(state);

  const result: Omit<SimulationResult, "state" | "ms" | "winner"> = {
    ctx,
    invalid: [],
    stuck: [],
    actions: 0,
    actionsByType: {},
    mostActionsInOneTurn: 0,
    prompts: 0,
  };
  const started = performance.now();

  // Once a round, at its start, whoever is still alive: in an open game the
  // player is often conquered early, and the round must still be counted.
  let lastRound = 0;
  while (state.turn <= options.turns && !winner(state)) {
    if (state.turn !== lastRound) {
      lastRound = state.turn;
      options.onRound?.(state);
    }
    const faction = currentFaction(state);
    if (faction.controller === "human" && !options.runaway) {
      for (const city of citiesOf(state, faction.id).filter((c) => c.unsettled)) {
        state = keep(mustApply(ctx, state, faction.id, { type: "settleCity", cityId: city.id, choice: "occupy" }));
      }
      // It refuses every treaty offered to it, and never attacks: wars with it are the AIs' doing.
      for (const offer of state.offers.filter((o) => o.to === faction.id)) {
        state = keep(mustApply(ctx, state, faction.id, { type: "answerOffer", offerId: offer.id, accept: false }));
      }
      state = keep(mustApply(ctx, state, faction.id, { type: "endTurn" }));
      continue;
    }

    let taken = 0;
    while (currentFaction(state).id === faction.id) {
      if (taken === ACTION_LIMIT) {
        result.stuck.push(`${faction.id} on turn ${state.turn}`);
        state = keep(mustApply(ctx, state, faction.id, { type: "endTurn" }));
        break;
      }
      const action = nextAction(ctx, state, faction.id);
      result.actionsByType[action.type] = (result.actionsByType[action.type] ?? 0) + 1;
      taken++;
      const applied = applyAction(ctx, state, faction.id, action);
      if (!applied.ok) {
        result.invalid.push(`${faction.id} on turn ${state.turn}: ${JSON.stringify(action)}: ${applied.reason}`);
        state = keep(mustApply(ctx, state, faction.id, { type: "endTurn" }));
        break;
      }
      options.onAction?.(state, action, faction.id, applied.state);
      state = keep(applied.state);
      result.actions++;
      // An attack waiting on its defender: the AI answers for itself, the passive player always fights.
      while (state.pendingAttack) {
        const defender = state.pendingAttack.defender;
        const human = defender === player && !options.runaway;
        if (human) result.prompts++;
        const answer: Action = human ? { type: "answerAttack", choice: "fight" } : nextAction(ctx, state, defender);
        result.actionsByType[answer.type] = (result.actionsByType[answer.type] ?? 0) + 1;
        const answered = applyAction(ctx, state, defender, answer);
        if (!answered.ok) {
          result.invalid.push(`${defender} on turn ${state.turn}: ${JSON.stringify(answer)}: ${answered.reason}`);
          state = keep(mustApply(ctx, state, defender, { type: "answerAttack", choice: "fight" }));
          continue;
        }
        options.onAction?.(state, answer, defender, answered.state);
        state = keep(answered.state);
      }
    }
    result.mostActionsInOneTurn = Math.max(result.mostActionsInOneTurn, taken);
  }

  const won = winner(state);
  return {
    ...result,
    state,
    winner: won ? { factionId: won.faction.id, reason: won.reason, turn: state.victory.winner?.turn ?? state.turn } : null,
    ms: performance.now() - started,
  };
}

function mustApply(ctx: GameContext, state: GameState, factionId: string, action: Action): GameState {
  const applied = applyAction(ctx, state, factionId, action);
  if (!applied.ok) throw new Error(`${factionId} couldn't ${action.type}: ${applied.reason}`);
  return applied.state;
}

/**
 * The runaway player's head start: its gold times RUNAWAY.gold, and every
 * army it starts with filled to the 10-regiment limit with copies of its own
 * regiments (the general aside).
 */
const RUNAWAY = { gold: 3 };

function headStart(state: GameState, player: string): GameState {
  const armies = { ...state.armies };
  let next = state.nextRegimentNumber;
  for (const army of Object.values(state.armies)) {
    if (army.owner !== player) continue;
    const own = army.regiments.filter((r) => !r.general);
    const copies = Array.from({ length: Math.max(0, 10 - army.regiments.length) }, (_, i) => ({ ...own[i % own.length], id: `reg${next++}` }));
    armies[army.id] = { ...army, regiments: [...army.regiments, ...copies] };
  }
  const factions = state.factions.map((f) => (f.id === player ? { ...f, gold: f.gold * RUNAWAY.gold } : f));
  return { ...state, armies, factions, nextRegimentNumber: next };
}

/** Replaces the army in each of the player's cities with six full regiments. */
function garrisonCities(state: GameState, player: string): GameState {
  const armies = { ...state.armies };
  const units: UnitType[] = ["spearmen", "spearmen", "archers", "archers", "cavalry", "cavalry"];
  for (const city of citiesOf(state, player)) {
    const here = armyAt(state, city.tile);
    if (here) delete armies[here.id];
    const id = `g${city.id}`;
    armies[id] = {
      id,
      owner: player,
      tile: city.tile,
      destination: null,
      regiments: units.map((unit, i) => ({
        id: `${id}r${i}`,
        unit,
        tier: 1 as const,
        soldiers: regimentSize(unit),
        experience: 0,
        movementLeft: 0,
        pinned: false,
      })),
    };
  }
  return { ...state, armies };
}

/** Freezes an object and everything in it, skipping anything already frozen (shared with an earlier state). */
function deepFreeze<T>(value: T): T {
  if (typeof value !== "object" || value === null || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const child of Object.values(value)) deepFreeze(child);
  return value;
}
