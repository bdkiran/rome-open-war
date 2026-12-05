import { type FactionId, type GameState } from "@/core/state.js";
import { isRebels } from "@/data/rebels.js";
import { contrastText } from "@/render/colors.js";
import { emblemOrInitial } from "@/render/emblems.js";
import { escapeHtml } from "@/ui/html.js";

/** How many factions the turn bar shows on each side of the one taking its turn. */
const SIDE = 3;

/** A shield in a faction's colour bearing its emblem (or its initial), for the turn bar. */
function shield(id: string, color: string, initial: string): string {
  return `
    <svg viewBox="0 0 40 46" aria-hidden="true">
      <path d="M3 3h34v17c0 12-8 19-17 23C11 39 3 32 3 20z" fill="${escapeHtml(color)}" stroke="#1b252b" stroke-width="2.5"/>
      <path d="M6.5 6.5h27v13.5c0 9.5-6.2 15.3-13.5 18.8C12.7 35.3 6.5 29.5 6.5 20z" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1.2"/>
      <g transform="translate(8 8.4)">${emblemOrInitial(id, initial, contrastText(color), escapeHtml(color))}</g>
    </svg>`;
}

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
        ${shield(faction.id, faction.color, faction.shortName.charAt(0))}
        ${phase === "now" ? `<span class="turn-shield-name">${escapeHtml(faction.name)}</span>` : ""}
      </li>`;
  }).join("");
  // Empty places where a side has fewer than three, so the bar keeps its width and the current shield stays centred.
  const empty = (n: number) => `<li class="turn-shield empty" aria-hidden="true"></li>`.repeat(Math.max(0, n));
  const before = empty(SIDE - Math.min(SIDE, at));
  const after = empty(SIDE - Math.min(SIDE, order.length - 1 - at));
  return `<ol class="turn-bar-list" aria-label="Turn order">${before}${items}${after}</ol>`;
}
