import { type FactionId, type GameState } from "@/core/state.js";
import { isRebels } from "@/data/rebels.js";
import { factionShieldSvg } from "@/render/emblems.js";
import { escapeHtml } from "@/ui/html.js";

/** How many factions the turn bar shows on each side of the one taking its turn. */
const SIDE = 3;

/**
 * The bar across the top while the other factions take their turns: shields
 * in turn order, the one playing now larger and named, the ones that have
 * played this round dimmed to its left and the ones still to come to its
 * right, at most three each side. Only factions still in the game count, and
 * not the rebels. Empty when it's the player's turn or there's no one to show.
 */
export function renderTurnBar(state: GameState, humanId: FactionId | null): string {
  const current = state.factions[state.currentFactionIndex];
  if (!current || current.id === humanId) return "";
  // Turn order from the start of the round: the factions in the game, in the order they play.
  const order = state.factions
    .map((faction, index) => ({ faction, index }))
    .filter(({ faction }) => faction.alive && !isRebels(faction.id));
  const at = order.findIndex(({ faction }) => faction.id === current.id);
  if (at < 0) return "";
  const shown = order.slice(Math.max(0, at - SIDE), at + SIDE + 1);
  const items = shown.map(({ faction, index }) => {
    const phase = index < state.currentFactionIndex ? "done" : index === state.currentFactionIndex ? "now" : "next";
    const you = faction.id === humanId ? " (you)" : "";
    return `
      <li class="turn-shield ${phase}" title="${escapeHtml(faction.name + you)}">
        ${factionShieldSvg(faction.id, faction.color, faction.shortName.charAt(0))}
        ${phase === "now" ? `<span class="turn-shield-name">${escapeHtml(faction.name)}</span>` : ""}
      </li>`;
  }).join("");
  // Empty places where a side has fewer than three, so the bar keeps its width and the current shield stays centred.
  const empty = (n: number) => `<li class="turn-shield empty" aria-hidden="true"></li>`.repeat(Math.max(0, n));
  const before = empty(SIDE - Math.min(SIDE, at));
  const after = empty(SIDE - Math.min(SIDE, order.length - 1 - at));
  return `<ol class="turn-bar-list" aria-label="Turn order">${before}${items}${after}</ol>`;
}
