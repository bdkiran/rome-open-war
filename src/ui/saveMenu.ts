/**
 * Saved games in the browser: the autosave and three slots kept in
 * localStorage, saves downloaded and uploaded as files, and the two places
 * the player reaches them (the start screen's Continue and Load, and the
 * Overview window's Game tab). What a save holds, and the checks on it, are in
 * game/save.ts.
 */
import type { GameState } from "@/core/state.js";
import { DIFFICULTIES, type Difficulty } from "@/data/difficulty.js";
import { deserialize, playerFaction, saveLabel, serialize, type SaveFile } from "@/game/save.js";
import { escapeHtml } from "@/ui/html.js";

/** Where a save is kept: the autosave, or one of the player's slots. */
export type SaveSlot = "auto" | "1" | "2" | "3";
const PLAYER_SLOTS: readonly SaveSlot[] = ["1", "2", "3"];
const ALL_SLOTS: readonly SaveSlot[] = ["auto", ...PLAYER_SLOTS];

/** What a slot holds, as the menus show it. */
interface SlotView {
  slot: SaveSlot;
  name: string;
  /** "Rome · 187 BC · turn 32", or null for an empty slot. */
  label: string | null;
  /** Why the save in it can't be loaded, if it can't. */
  problem: string | null;
}

const STORAGE_FAILED = "The browser's storage is full or turned off.";

function storageKey(slot: SaveSlot): string {
  return `open-war-rome:save:${slot}`;
}

function slotName(slot: SaveSlot): string {
  return slot === "auto" ? "Autosave" : `Slot ${slot}`;
}

/** Writes a game to a slot. Returns why it failed, or null. */
export function writeSlot(slot: SaveSlot, state: GameState, scenario: string): string | null {
  try {
    localStorage.setItem(storageKey(slot), serialize(state, scenario));
    return null;
  } catch {
    return `Couldn't save. ${STORAGE_FAILED}`;
  }
}

/** Reads a slot's save, checked. Null if the slot is empty. */
export function readSlot(slot: SaveSlot, scenario: string): { ok: true; save: SaveFile } | { ok: false; reason: string } | null {
  let json: string | null;
  try {
    json = localStorage.getItem(storageKey(slot));
  } catch {
    return { ok: false, reason: `Couldn't read saved games. ${STORAGE_FAILED}` };
  }
  return json === null ? null : deserialize(json, scenario);
}

function slotViews(scenario: string): SlotView[] {
  return ALL_SLOTS.map((slot) => {
    const read = readSlot(slot, scenario);
    const name = slotName(slot);
    if (!read) return { slot, name, label: null, problem: null };
    if (!read.ok) return { slot, name, label: "Can't be loaded", problem: read.reason };
    return { slot, name, label: saveLabel(read.save), problem: null };
  });
}

/** Offers the game as a .json file to download. */
export function downloadSave(state: GameState, scenario: string): void {
  const blob = new Blob([serialize(state, scenario)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const faction = (playerFaction(state)?.shortName ?? "game").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  link.href = url;
  link.download = `open-war-rome-${faction}-turn-${state.turn}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Asks the player for a save file through the page's file input, and reads
 * it, checked. Resolves with null if they pick nothing.
 */
export function uploadSave(input: HTMLInputElement, scenario: string): Promise<{ ok: true; save: SaveFile } | { ok: false; reason: string } | null> {
  return new Promise((resolve) => {
    input.value = "";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      try {
        resolve(deserialize(await file.text(), scenario));
      } catch {
        resolve({ ok: false, reason: "Couldn't read that file." });
      }
    };
    input.click();
  });
}

// ---- The Overview window's Game tab ----------------------------------------

/**
 * The Game tab: the saved games, each slot with Save (on the player's turn
 * only) and Load, Download and Upload for files; and whether the AI answers
 * enemy attacks for the player (`autoAnswer`). The difficulty is shown, not changed.
 */
export function renderGameMenu(scenario: string, canSave: boolean, difficulty: Difficulty, autoAnswer = false): string {
  const rows = slotViews(scenario)
    .map((s) => {
      const save = s.slot === "auto"
        ? `<span></span>`
        : `<button type="button" class="secondary" data-save-slot="${s.slot}"${canSave ? "" : ` disabled title="Save on your turn."`}>Save</button>`;
      return `
        <li class="save-slot">
          <span class="save-slot-name">${escapeHtml(s.name)}</span>
          <span class="save-slot-label${s.label ? "" : " muted"}"${s.problem ? ` title="${escapeHtml(s.problem)}"` : ""}>${escapeHtml(s.label ?? "Empty")}</span>
          ${save}
          <button type="button" class="secondary" data-load-slot="${s.slot}"${s.label && !s.problem ? "" : " disabled"}>Load</button>
        </li>`;
    })
    .join("");
  return `
    <h3 class="overview-section">Saved games</h3>
    <ul class="save-slots">${rows}</ul>
    <div class="game-menu-files">
      <button type="button" class="secondary" data-download-save title="Save this game as a file">Download</button>
      <button type="button" class="secondary" data-upload-save title="Load a game from a file">Upload</button>
    </div>
    <h3 class="overview-section">Battles</h3>
    <label class="game-menu-option" title="When an enemy attacks your armies, the AI picks your stance (or withdraws) and the game doesn't stop to ask.">
      <input type="checkbox" data-auto-answer${autoAnswer ? " checked" : ""}> Answer enemy attacks for me
    </label>
    <h3 class="overview-section">Difficulty</h3>
    <p class="game-menu-option" title="${escapeHtml(DIFFICULTIES[difficulty].summary)}">${escapeHtml(DIFFICULTIES[difficulty].name)}</p>`;
}

// ---- The start screen ------------------------------------------------------

export interface StartSavesElements {
  /** The start screen, hidden once a game is loaded. */
  root: HTMLElement;
  /** Where Continue, Load and the list of saves go. */
  saves: HTMLElement;
  /** The page's file input, for loading from a file. */
  file: HTMLInputElement;
}

/**
 * Adds Continue (the autosave) and Load (a slot or a file) to the start
 * screen. Resolves with the save the player loads; never, if they start a
 * new game instead.
 */
export function offerSavedGames(el: StartSavesElements, scenario: string): Promise<SaveFile> {
  let listOpen = false;
  let message = "";
  const draw = () => {
    const views = slotViews(scenario);
    const auto = views.find((s) => s.slot === "auto")!;
    const list = views
      .map(
        (s) => `
          <button type="button" class="secondary save-choice" data-load-slot="${s.slot}"${s.label && !s.problem ? "" : " disabled"}${s.problem ? ` title="${escapeHtml(s.problem)}"` : ""}>
            <span>${escapeHtml(s.name)}</span><span class="muted">${escapeHtml(s.label ?? "Empty")}</span>
          </button>`,
      )
      .join("");
    el.saves.innerHTML = `
      <div class="start-save-buttons">
        <button type="button" class="secondary" data-load-slot="auto"${auto.label && !auto.problem ? "" : " disabled"}${auto.problem ? ` title="${escapeHtml(auto.problem)}"` : ""}>Continue${auto.label && !auto.problem ? ` <span class="muted">${escapeHtml(auto.label)}</span>` : ""}</button>
        <button type="button" class="secondary" data-toggle-saves aria-expanded="${listOpen}">Load</button>
      </div>
      ${listOpen ? `<div class="start-save-list">${list}<button type="button" class="secondary save-choice" data-upload-save>From a file…</button></div>` : ""}
      ${message ? `<p class="start-save-message" role="alert">${escapeHtml(message)}</p>` : ""}`;
  };
  draw();
  return new Promise((resolve) => {
    const done = (save: SaveFile) => {
      el.saves.removeEventListener("click", onClick);
      el.root.hidden = true;
      resolve(save);
    };
    const onClick = async (e: MouseEvent) => {
      const button = e.target instanceof Element ? e.target.closest<HTMLButtonElement>("button") : null;
      if (!button) return;
      if (button.dataset.toggleSaves !== undefined) {
        listOpen = !listOpen;
        message = "";
        draw();
        return;
      }
      const read = button.dataset.loadSlot
        ? readSlot(button.dataset.loadSlot as SaveSlot, scenario)
        : button.dataset.uploadSave !== undefined
          ? await uploadSave(el.file, scenario)
          : null;
      if (!read) return;
      if (read.ok) return done(read.save);
      message = read.reason;
      draw();
    };
    el.saves.addEventListener("click", onClick);
  });
}
