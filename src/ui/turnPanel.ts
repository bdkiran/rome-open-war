import type { GameContext } from "@/core/context.js";
import { citiesOf, currentFaction, getFaction, type FactionId, type GameState } from "@/core/state.js";
import { formatNumber, formatYear } from "@/render/format.js";
import { factionUpkeep } from "@/systems/armies.js";
import { factionIncome } from "@/systems/cities.js";
import { signed } from "@/ui/html.js";
import { VICTORY } from "@/data/gameSetup.js";
import { keyCityWinTurn, outcomeFor } from "@/systems/victory.js";

export interface TurnPanelElements {
  turnNumber: HTMLElement;
  turnStatus: HTMLElement;
  treasury: HTMLElement;
  endTurnButton: HTMLButtonElement;
  /** "215 BC" under the End turn button in the bottom bar. */
  endTurnNumber: HTMLElement;
  prevCityButton: HTMLButtonElement;
  nextCityButton: HTMLButtonElement;
}

/**
 * The plate in the top right (the year, with the turn number in its tooltip;
 * the treasury; whose turn it is) and the End turn button. The scoreboard and
 * the money breakdown live in the Overview window (`ui/overview.ts`).
 */
export function updateTurnPanel(el: TurnPanelElements, ctx: GameContext, state: GameState, humanId: FactionId | null): void {
  const current = currentFaction(state);
  const human = humanId ? getFaction(state, humanId) : undefined;
  const outcome = humanId ? outcomeFor(state, humanId) : null;
  const playerTurn = current.id === humanId && !outcome;

  // Each turn is a year; the turn number is in the tooltip.
  const year = formatYear(state.turn);
  el.turnNumber.textContent = year;
  el.turnNumber.title = `Turn ${state.turn}`;
  el.endTurnNumber.textContent = year;
  const holding = state.victory.holding;
  const holder = holding ? getFaction(state, holding.factionId) : undefined;
  if (outcome?.kind === "defeat") {
    el.turnStatus.textContent = outcome.winner && outcome.winner.reason !== "conquest" ? `${outcome.winner.faction.name} has won.` : `${outcome.faction.name} has fallen.`;
  } else if (outcome?.kind === "victory") {
    el.turnStatus.textContent =
      outcome.reason === "keyCities" ? "Victory. The key cities are yours." : "Victory. Every rival has fallen.";
  } else if (holding && holder) {
    // Someone is counting down to a key-city win: say so every turn until it's over.
    const mine = holder.id === humanId;
    el.turnStatus.textContent = `${mine ? "You win" : `${holder.shortName} wins`} after ${mine ? "your" : "its"} turn in ${formatYear(keyCityWinTurn(holding.since))} unless ${mine ? "you fall" : "it falls"} below ${VICTORY.keyCitiesNeeded} key cities.`;
  } else el.turnStatus.textContent = playerTurn ? "Your turn." : `${current.name} is taking its turn.`;
  el.endTurnButton.disabled = !playerTurn;
  const hasCities = humanId !== null && citiesOf(state, humanId).length > 0;
  el.prevCityButton.disabled = !hasCities;
  el.nextCityButton.disabled = !hasCities;

  el.treasury.hidden = !human;
  if (human) {
    const income = factionIncome(ctx, state, human.id);
    const upkeep = factionUpkeep(state, human.id);
    el.treasury.innerHTML = `
      <strong class="${human.gold < 0 ? "negative" : ""}">${human.gold.toLocaleString("en-US")}</strong> gold${human.gold < 0 ? " (in debt)" : ""}
      <span class="income ${income - upkeep < 0 ? "negative" : ""}">${signed(income - upkeep)} per turn</span>
      <button type="button" class="breakdown" data-open-overview="treasury"
        title="Where your money comes from and goes">Income +${income}, upkeep −${formatNumber(Math.round(upkeep))}</button>`;
  }
}
