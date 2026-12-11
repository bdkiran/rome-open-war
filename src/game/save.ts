/**
 * Saved games: the whole GameState as JSON, with a header to check it against
 * and to label it by. No browser APIs here, so the tests can use it; where a
 * save is kept (the browser's storage, a file) is up to the UI.
 *
 * The map topology isn't saved: it's rebuilt from the scenario on load
 * (core/context.ts), which is why a save is refused for any other scenario.
 */
import type { Faction, GameState } from "@/core/state.js";
import { formatYear } from "@/core/calendar.js";

/**
 * The shape of the saved state. **Bump it whenever GameState's shape changes**
 * (a field added, removed, renamed or retyped anywhere in it): an older save
 * is then refused rather than loaded half-broken. Migrating old saves is work
 * for later.
 */
export const SAVE_VERSION = 10;

/** What a save says about itself: enough to check it and to label its slot. */
export interface SaveHeader {
  saveVersion: number;
  /** The scenario's name: the map and factions the state belongs to. */
  scenario: string;
  turn: number;
  /** The player's faction, by its short name, for the label ("Rome"). */
  faction: string;
}

export interface SaveFile extends SaveHeader {
  state: GameState;
}

export type LoadResult = { ok: true; save: SaveFile } | { ok: false; reason: string };

/** The faction the person at the keyboard plays: the one controlled by a human. */
export function playerFaction(state: GameState): Faction | undefined {
  return state.factions.find((f) => f.controller === "human");
}

/** Writes a game as a save, for the given scenario (its name). */
export function serialize(state: GameState, scenario: string): string {
  const save: SaveFile = {
    saveVersion: SAVE_VERSION,
    scenario,
    turn: state.turn,
    faction: playerFaction(state)?.shortName ?? "No player",
    state,
  };
  return JSON.stringify(save);
}

/**
 * Reads a save back, refusing anything that isn't one, one from another
 * version of the game, or one for another scenario. The reason is short
 * enough to show the player as it is.
 */
export function deserialize(json: string, scenario: string): LoadResult {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { ok: false, reason: NOT_A_SAVE };
  }
  if (!isRecord(data) || typeof data.saveVersion !== "number") return { ok: false, reason: NOT_A_SAVE };
  if (data.saveVersion !== SAVE_VERSION) return { ok: false, reason: "This save is from another version of the game." };
  if (data.scenario !== scenario) return { ok: false, reason: "This save is for another scenario." };
  const state = data.state;
  if (
    !isRecord(state) ||
    typeof state.turn !== "number" ||
    !Array.isArray(state.factions) ||
    !isRecord(state.cities) ||
    !isRecord(state.armies) ||
    typeof data.turn !== "number" ||
    typeof data.faction !== "string"
  ) {
    return { ok: false, reason: NOT_A_SAVE };
  }
  return { ok: true, save: data as unknown as SaveFile };
}

/** A save's label in a slot list: "Rome · 187 BC · turn 32". */
export function saveLabel(header: Pick<SaveHeader, "faction" | "turn">): string {
  return `${header.faction} · ${formatYear(header.turn)} · turn ${header.turn}`;
}

const NOT_A_SAVE = "This isn't a saved game.";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
