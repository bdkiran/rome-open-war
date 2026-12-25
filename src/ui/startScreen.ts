import { VICTORY, VICTORY_PRESETS, type VictoryPreset } from "@/data/gameSetup.js";
import { DEFAULT_DIFFICULTY, DIFFICULTIES, type Difficulty } from "@/data/difficulty.js";
import { CULTURE_NAMES, eliteUnits, type Culture } from "@/data/cultures.js";
import { UNITS } from "@/data/units.js";
import { factionShieldSvg } from "@/render/emblems.js";
import { escapeHtml } from "@/ui/html.js";

export interface StartScreenElements {
  root: HTMLElement;
  options: HTMLElement;
}

/**
 * Shows the start screen, a button per way to win, and resolves with the
 * one the player picks. The default is focused, so Enter starts it.
 */
export function chooseVictoryPreset(el: StartScreenElements, keyCities: readonly string[]): Promise<VictoryPreset> {
  const presets = Object.keys(VICTORY_PRESETS) as VictoryPreset[];
  el.options.innerHTML = presets
    .map((preset) => {
      const { name, summary } = VICTORY_PRESETS[preset];
      const title = preset === "long" ? `${summary} Key cities: ${keyCities.join(", ")}.` : preset === "short" ? `${summary} Each faction's rivals are listed with it above.` : summary;
      return `
        <button type="button" class="start-option${preset === VICTORY.defaultPreset ? "" : " secondary"}" data-preset="${preset}" title="${escapeHtml(title)}">
          <span class="start-option-name">${escapeHtml(name)}</span>
          <span class="start-option-summary">${escapeHtml(summary)}</span>
        </button>`;
    })
    .join("");
  el.root.hidden = false;
  el.options.querySelector<HTMLButtonElement>(`[data-preset="${VICTORY.defaultPreset}"]`)?.focus();
  return new Promise((resolve) => {
    el.options.addEventListener("click", function pick(e) {
      const button = e.target instanceof Element ? e.target.closest<HTMLButtonElement>("button[data-preset]") : null;
      if (!button) return;
      el.options.removeEventListener("click", pick);
      el.root.hidden = true;
      resolve(button.dataset.preset as VictoryPreset);
    });
  });
}

// ---- Difficulty ----------------------------------------------------------

/**
 * Fills the start screen's difficulty row, the default chosen until the player
 * clicks another. Returns the current choice.
 */
export function showDifficultyPicker(row: HTMLElement): () => Difficulty {
  let chosen = DEFAULT_DIFFICULTY;
  row.innerHTML = (Object.keys(DIFFICULTIES) as Difficulty[])
    .map((id) => `<button type="button" class="start-difficulty secondary" data-difficulty="${id}" aria-pressed="${id === chosen}" title="${escapeHtml(DIFFICULTIES[id].summary)}">${escapeHtml(DIFFICULTIES[id].name)}</button>`)
    .join("");
  row.addEventListener("click", (e) => {
    const button = e.target instanceof Element ? e.target.closest<HTMLButtonElement>("button[data-difficulty]") : null;
    if (!button) return;
    chosen = button.dataset.difficulty as Difficulty;
    for (const b of row.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b === button));
  });
  return () => chosen;
}

// ---- Faction picker ------------------------------------------------------

/** One row of the faction list: who they are and how big a start they have. */
export interface FactionChoice {
  id: string;
  name: string;
  color: string;
  culture: Culture;
  cities: number;
  /** Its rivals' short names: who must fall for it to win a short campaign. */
  rivals: readonly string[];
}

/** The faction list's entry that leaves the choice to the seed. */
export const RANDOM_FACTION = "random";

/**
 * Fills the start screen's faction list: one entry per faction, its shield
 * (colour and emblem) with its city count, culture and rivals, then "Random". The first faction
 * (the scenario's own player) is chosen until the player clicks another.
 * Returns the current choice: a faction id or RANDOM_FACTION.
 */
export function showFactionPicker(list: HTMLElement, factions: readonly FactionChoice[]): () => string {
  let chosen = factions[0]?.id ?? RANDOM_FACTION;
  const entry = (id: string, color: string, name: string, detail: string, rivals: string, elites = "") => `
    <button type="button" class="start-faction secondary" data-faction="${escapeHtml(id)}" aria-pressed="${id === chosen}" style="--faction: ${escapeHtml(color)}"${rivals ? ` title="${escapeHtml(`Short campaign: ${rivals} must fall.\nElite units: ${elites}.`)}"` : ""}>
      <span class="start-faction-shield">${factionShieldSvg(id, color, id === RANDOM_FACTION ? "?" : name.charAt(0))}</span>
      <span class="start-faction-name">${escapeHtml(name)}</span>
      <span class="start-faction-detail">${escapeHtml(detail)}</span>
      ${rivals ? `<span class="start-faction-detail">Rivals: ${escapeHtml(rivals)}</span>` : ""}
    </button>`;
  list.innerHTML =
    factions
      .map((f) => entry(f.id, f.color, f.name, `${f.cities} ${f.cities === 1 ? "city" : "cities"} · ${CULTURE_NAMES[f.culture]}`, f.rivals.join(", "), eliteUnits(f.culture).map((unit) => UNITS[unit].name.toLowerCase()).join(", ")))
      .join("") + entry(RANDOM_FACTION, "#888888", "Random", "Any faction", "");
  list.addEventListener("click", (e) => {
    const button = e.target instanceof Element ? e.target.closest<HTMLButtonElement>("button[data-faction]") : null;
    if (!button) return;
    chosen = button.dataset.faction!;
    for (const b of list.querySelectorAll<HTMLButtonElement>("button[data-faction]")) {
      b.setAttribute("aria-pressed", String(b === button));
    }
  });
  return () => chosen;
}
