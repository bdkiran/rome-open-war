import { getFaction, type Army, type Faction, type GameState, type Regiment } from "@/core/state.js";
import { regimentName, type Culture } from "@/data/cultures.js";
import type { Tier, UnitType } from "@/data/units.js";
import type { Land } from "@/data/lands.js";
import { factionShieldSvg } from "@/render/emblems.js";
import { formatNumber } from "@/render/format.js";
import { portraitSvg } from "@/render/portraits.js";
import { generalOf } from "@/systems/generals.js";
import { traitEffects } from "@/ui/generalCard.js";
import { escapeHtml } from "@/ui/html.js";

/** Two sides facing each other across crossed swords, yours on the left: the top of every battle and siege screen. */
export function versus(yours: string, theirs: string): string {
  return `<div class="versus">${yours}${CROSSED_SWORDS}${theirs}</div>`;
}

/**
 * An army as it faces the other: its general (portrait, name, a star for each
 * point of Command) or, without one, its faction's shield; and its men, with
 * what troops they are in a tooltip.
 */
export function commander(side: Faction | undefined, regiments: readonly Regiment[], note = ""): string {
  const lead = generalOf(regiments)?.general;
  const color = side?.color ?? "#888888";
  const culture = side?.culture ?? "roman";
  const face = lead
    ? `<span class="commander-face" style="border-color:${color}" title="${escapeHtml(traitEffects(lead))}">${portraitSvg(lead.name, culture, color)}</span>`
    : shield(side);
  return `
    <section class="commander">
      ${face}
      <h3>${escapeHtml(lead?.name ?? side?.name ?? "")}</h3>
      ${lead ? `<p class="commander-faction">${escapeHtml(side?.name ?? "")}</p>${stars(lead.command)}` : ""}
      ${regiments.length > 0 ? `<p class="commander-men" title="${escapeHtml(troopList(regiments, culture))}">${men(regiments)}</p>` : ""}
      ${note ? `<p class="commander-note">${escapeHtml(note)}</p>` : ""}
    </section>`;
}

/** The faction's shield where a general's portrait would be. */
export function shield(side: Faction | undefined): string {
  const name = side?.name ?? "";
  return `<span class="commander-shield">${factionShieldSvg(side?.id ?? "", side?.color ?? "#888888", name.charAt(0))}</span>`;
}

/** The armies joining a side: each one's general (or faction) and its men. Nothing without any. */
export function joining(state: GameState, armies: readonly { army: Army; regiments: readonly Regiment[] }[]): string {
  if (armies.length === 0) return "";
  const rows = armies.map(({ army, regiments }) => {
    const side = getFaction(state, army.owner);
    const name = generalOf(regiments)?.general?.name ?? side?.name ?? "";
    return `<li title="${escapeHtml(troopList(regiments, side?.culture ?? "roman"))}"><span class="swatch" style="background:${side?.color ?? "#888888"}"></span>${escapeHtml(name)}<span class="joining-men">${men(regiments)}</span></li>`;
  });
  return `<h4>Joining</h4><ul>${rows.join("")}</ul>`;
}

/** "1,480 men". */
export function men(regiments: readonly Regiment[]): string {
  return `${formatNumber(regiments.reduce((sum, r) => sum + r.soldiers, 0))} men`;
}

/** A star for each point of a general's Command. */
function stars(command: number): string {
  return command > 0 ? `<p class="commander-stars" title="Command ${command}" aria-label="Command ${command}">${"★".repeat(command)}</p>` : "";
}

/** Soldiers of one kind in an army: a unit at a tier, mercenaries apart. */
interface TroopKind {
  unit: UnitType;
  tier: Tier;
  mercenary?: Land;
  soldiers: number;
}

/** An army's troops by kind, most soldiers first. */
function troopKinds(regiments: readonly Regiment[]): TroopKind[] {
  const kinds = new Map<string, TroopKind>();
  for (const { unit, tier, mercenary, soldiers } of regiments) {
    const key = `${unit}:${tier}:${mercenary ?? ""}`;
    const kind = kinds.get(key);
    if (kind) kind.soldiers += soldiers;
    else kinds.set(key, { unit, tier, soldiers, ...(mercenary ? { mercenary } : {}) });
  }
  return [...kinds.values()].sort((a, b) => b.soldiers - a.soldiers);
}

/** An army's troops in words, a kind to a line, for a tooltip. */
function troopList(regiments: readonly Regiment[], culture: Culture): string {
  return troopKinds(regiments).map((k) => `${formatNumber(k.soldiers)} ${regimentName(culture, k)}`).join("\n");
}

const SWORD = `<path d="M5 3l2.6 1 14.6 16.4-1.8 1.8L4 7.6z"/><path d="M17.6 24.6l7-7" stroke-width="2.6" stroke-linecap="round"/><path d="M22.4 22.4l5 5" stroke-width="3" stroke-linecap="round"/>`;
const CROSSED_SWORDS = `<svg class="versus-swords" viewBox="0 0 32 32" fill="currentColor" stroke="currentColor" stroke-width="0" aria-hidden="true"><g>${SWORD}</g><g transform="matrix(-1 0 0 1 32 0)">${SWORD}</g></svg>`;
