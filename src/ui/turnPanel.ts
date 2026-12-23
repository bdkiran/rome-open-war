import type { GameContext } from "@/core/context.js";
import { citiesOf, currentFaction, getFaction, type Faction, type FactionId, type GameState } from "@/core/state.js";
import { formatNumber, formatYear } from "@/render/format.js";
import { factionUpkeep } from "@/systems/armies.js";
import { factionIncome } from "@/systems/cities.js";
import { signed } from "@/ui/html.js";
import { VICTORY } from "@/data/gameSetup.js";
import { keyCityWinTurn, outcomeFor } from "@/systems/victory.js";

export interface TurnPanelElements {
  /** The strip over the bar: how near someone is to the campaign's goal, or how the game ended; hidden otherwise. */
  turnStatus: HTMLElement;
  treasury: HTMLElement;
  endTurnButton: HTMLButtonElement;
  /** "End turn", or whose turn it is while the others play. */
  endTurnLabel: HTMLElement;
  /** "215 BC" under the End turn button in the bottom bar. */
  endTurnNumber: HTMLElement;
  prevCityButton: HTMLButtonElement;
  nextCityButton: HTMLButtonElement;
}

/**
 * The bottom bar's right end: the treasury (opening the Overview's Treasury
 * tab), the city selector, and the End turn button with the year under it
 * (turn number in its tooltip), which names whose turn it is while the others
 * play. A key-city countdown or the game's end shows in a strip over the bar.
 * The scoreboard and money breakdown live in the Overview window (`ui/overview.ts`).
 */
export function updateTurnPanel(el: TurnPanelElements, ctx: GameContext, state: GameState, humanId: FactionId | null): void {
  const current = currentFaction(state);
  const human = humanId ? getFaction(state, humanId) : undefined;
  const outcome = humanId ? outcomeFor(state, humanId) : null;
  const playerTurn = current.id === humanId && !outcome;

  // Each turn is a season; the turn number is in the tooltip.
  const year = formatYear(state.turn);
  el.endTurnNumber.textContent = year;
  el.endTurnNumber.title = `Turn ${state.turn}`;
  el.endTurnLabel.textContent = playerTurn || outcome ? "End turn" : `${current.shortName}${current.shortName.endsWith("s") ? "'" : "'s"} turn`;
  el.endTurnButton.title = playerTurn ? "End turn (Enter)" : `Waiting for ${current.name}.`;
  const holding = state.victory.holding;
  const holder = holding ? getFaction(state, holding.factionId) : undefined;
  // Short campaign: of the factions whose rivals have fallen, the one nearest its city count.
  const nearest = state.victory.rivalsDown
    .map((id) => getFaction(state, id))
    .filter((f): f is Faction => Boolean(f?.alive))
    .sort((a, b) => citiesOf(state, b.id).length - citiesOf(state, a.id).length)[0];
  if (outcome?.kind === "defeat") {
    el.turnStatus.textContent = outcome.winner && outcome.winner.reason !== "conquest" ? `Victory for ${outcome.winner.faction.name}.` : `${outcome.faction.name} fell.`;
  } else if (outcome?.kind === "victory") {
    el.turnStatus.textContent =
      outcome.reason === "long" ? "Victory. The key cities are yours." : outcome.reason === "rivals" ? "Victory. Your rivals have fallen." : "Victory. You're the last standing.";
  } else if (holding && holder) {
    // Someone is counting down to a long campaign's win: say so every turn until it's over.
    const mine = holder.id === humanId;
    el.turnStatus.textContent = `${mine ? "You win" : `Victory for ${holder.shortName}`} after ${mine ? "your" : "their"} turn in ${formatYear(keyCityWinTurn(holding.since))} unless ${mine ? "you fall" : "they fall"} below ${VICTORY.longCities} cities or ${VICTORY.keyCitiesNeeded} key cities.`;
  } else if (nearest) {
    // Someone's rivals have fallen: only the city count stands between them and a short campaign's win.
    const mine = nearest.id === humanId;
    const held = citiesOf(state, nearest.id).length;
    el.turnStatus.textContent = mine
      ? `Your rivals have fallen: ${VICTORY.shortCities} cities wins. You hold ${held}.`
      : `${nearest.shortName} wins at ${VICTORY.shortCities} cities: holds ${held}.`;
  } else el.turnStatus.textContent = "";
  el.turnStatus.hidden = el.turnStatus.textContent === "";
  el.endTurnButton.disabled = !playerTurn;
  const hasCities = humanId !== null && citiesOf(state, humanId).length > 0;
  el.prevCityButton.disabled = !hasCities;
  el.nextCityButton.disabled = !hasCities;

  el.treasury.hidden = !human;
  if (human) {
    const income = factionIncome(ctx, state, human.id);
    const upkeep = factionUpkeep(state, human.id);
    el.treasury.innerHTML = `
      <button type="button" class="treasury-button" data-open-overview="treasury"
        title="${human.gold < 0 ? "In debt. " : ""}Income +${income}, upkeep −${formatNumber(Math.round(upkeep))} per turn: where it comes from and goes">
        <strong class="${human.gold < 0 ? "negative" : ""}">${human.gold.toLocaleString("en-US")}</strong> gold
        <span class="income ${income - upkeep < 0 ? "negative" : ""}">${signed(income - upkeep)}</span>
      </button>`;
  }
}
