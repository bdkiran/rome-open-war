import { armyAt, getFaction, type City, type GameState, type Regiment } from "@/core/state.js";
import { SIEGE } from "@/data/siege.js";
import { escapeHtml } from "@/ui/html.js";
import { commander, versus } from "@/ui/versus.js";

export interface SiegePanelElements {
  root: HTMLElement;
  title: HTMLElement;
  body: HTMLElement;
  continueSiege: HTMLButtonElement;
  storm: HTMLButtonElement;
  withdraw: HTMLButtonElement;
}

export interface SiegePanelInput {
  /** The game as the player sees it. */
  state: GameState;
  city: City;
  /** The player's regiments around the city. */
  besiegers: readonly Regiment[];
  /** Whether the player can see inside the city right now. */
  garrisonKnown: boolean;
  /** Why the player can't storm right now, when they can't. */
  stormBlocked: string | null;
  /** Points of siege works the player's armies around the city build each turn. */
  worksPerTurn: number;
}

/**
 * Shows the siege screen: the player's forces facing the garrison, and how
 * long the city can hold out. The player can continue the siege, storm the city (opening the battle panel), or
 * withdraw, which lifts the siege.
 */
export function showSiegePanel(el: SiegePanelElements, input: SiegePanelInput): void {
  const { state, city } = input;
  const owner = getFaction(state, city.owner);
  const garrison = armyAt(state, city.tile);

  el.title.textContent = `Siege of ${city.name}`;

  const garrisonNote = !input.garrisonKnown ? "Your scouts can't see inside the walls." : garrison ? "" : "Undefended";
  const theirs = commander(owner, input.garrisonKnown && garrison ? garrison.regiments : [], garrisonNote);
  const yours = commander(getFaction(state, city.besiegedBy ?? ""), input.besiegers);

  el.body.innerHTML = `
    ${versus(yours, theirs)}
    <dl class="siege-facts">${siegeFacts(input)}</dl>`;

  el.storm.disabled = Boolean(input.stormBlocked);
  el.continueSiege.disabled = city.besiegedBy === null;
  el.root.hidden = false;
  el.continueSiege.focus();
}

export function hideSiegePanel(el: SiegePanelElements): void {
  el.root.hidden = true;
}

/**
 * The siege at a glance, a fact to a row: when the city surrenders, the works
 * around its walls, and why it can't be stormed now, if it can't.
 */
function siegeFacts(input: SiegePanelInput): string {
  const { city } = input;
  const turns = `${city.supplies} turn${city.supplies === 1 ? "" : "s"}`;
  const rows = [city.besiegedBy ? `<dt>Surrenders in</dt><dd>${turns}</dd>` : `<dt>Supplies</dt><dd>${turns}</dd>`];
  if (city.buildings.walls > 0 && city.besiegedBy) {
    const step = SIEGE.worksSteps[Math.floor(city.siegeWorks)];
    const pace = city.siegeWorks < SIEGE.maxWorks ? ` <span class="muted">+${input.worksPerTurn.toFixed(1)} a turn</span>` : "";
    const title = `Now: ${step}. Storming needs ${city.buildings.walls} of ${SIEGE.maxWorks}. Each point takes ${Math.round(SIEGE.wallWeakeningPerWork * 100)}% off the walls. Lost if the siege ends.`;
    rows.push(`<dt>Siege works</dt><dd title="${escapeHtml(title)}">${city.siegeWorks.toFixed(1)} / ${SIEGE.maxWorks}${pace}</dd>`);
  }
  if (input.stormBlocked) rows.push(`<dt>Storm</dt><dd>${escapeHtml(input.stormBlocked)}</dd>`);
  return rows.join("");
}
