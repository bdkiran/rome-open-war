import type { GameContext } from "@/core/context.js";
import { GENERALS } from "@/data/generals.js";
import { isRebels } from "@/data/rebels.js";
import {
  armiesOf,
  armySoldiers,
  cityAt,
  citiesOf,
  currentFaction,
  getFaction,
  type FactionId,
  type GameState,
} from "@/core/state.js";
import { describeIncome, formatCompact, formatNumber, formatYear } from "@/render/format.js";
import { factionUpkeep, regimentUpkeep } from "@/systems/armies.js";
import { cityStats, factionIncome, factionPopulation } from "@/systems/cities.js";
import { placeName } from "@/systems/combat.js";
import { TAX_RATES } from "@/data/economy.js";
import { SCOUT } from "@/data/scouts.js";
import { scoutsOf } from "@/systems/scouts.js";
import { escapeHtml, signed } from "@/ui/html.js";
import { VICTORY } from "@/data/gameSetup.js";
import { keyCitiesCount, keyCitiesHeld, keyCityWinTurn, outcomeFor } from "@/systems/victory.js";

export interface TurnPanelElements {
  turnNumber: HTMLElement;
  turnStatus: HTMLElement;
  treasury: HTMLElement;
  factionList: HTMLOListElement;
  endTurnButton: HTMLButtonElement;
  /** "215 BC" under the End turn button in the bottom bar. */
  endTurnNumber: HTMLElement;
  prevCityButton: HTMLButtonElement;
  nextCityButton: HTMLButtonElement;
  breakdown: HTMLElement;
}

/** The year (turn number in its tooltip), treasury, turn order and the End turn button. */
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
      <button type="button" class="breakdown" data-toggle-breakdown aria-expanded="${!el.breakdown.hidden}"
        title="Where your money comes from and goes">Income +${income}, upkeep −${formatNumber(Math.round(upkeep))} ${el.breakdown.hidden ? "&#9662;" : "&#9652;"}</button>`;
    if (!el.breakdown.hidden) el.breakdown.innerHTML = moneyBreakdown(ctx, state, human.id);
  }

  el.factionList.replaceChildren(
    // The rebels are no faction in the race: they're left off the scoreboard.
    ...state.factions.filter((faction) => !isRebels(faction.id)).map((faction) => {
      const item = document.createElement("li");
      item.classList.toggle("current", faction.id === current.id);
      item.classList.toggle("defeated", !faction.alive);
      if (faction.id === current.id) item.setAttribute("aria-current", "true");

      const swatch = document.createElement("span");
      swatch.className = "swatch";
      swatch.style.background = faction.color;

      const name = document.createElement("span");
      name.className = "name";
      name.textContent = faction.shortName;
      name.title = faction.name;
      // "(you)" sits outside the name so a longer name (Carthage, Britannia) can't push it out of sight.
      const you = document.createElement("span");
      you.className = "you";
      you.textContent = faction.id === humanId ? "(you)" : "";

      // Key cities held, when they can win the game.
      const held = faction.alive && keyCitiesCount(state) ? keyCitiesHeld(state, faction.id) : 0;
      const keys = document.createElement("span");
      keys.className = "keys";
      keys.textContent = held > 0 ? `★${held}` : "";
      keys.title = `Key cities held (${VICTORY.keyCitiesNeeded} of ${state.victory.keyCities.length} for ${VICTORY.holdTurns} turns wins)`;

      const count = document.createElement("span");
      count.className = "count";
      count.textContent = faction.alive ? formatCompact(factionPopulation(state, faction.id)) : "";
      count.title = "Total population";

      const soldiers = document.createElement("span");
      soldiers.className = "count soldiers";
      soldiers.textContent = faction.alive
        ? formatCompact(armiesOf(state, faction.id).reduce((sum, a) => sum + armySoldiers(a), 0))
        : "";
      soldiers.title = "Soldiers under arms";

      const gold = document.createElement("span");
      gold.className = "gold";
      gold.textContent = faction.alive ? formatCompact(faction.gold) : "";
      gold.title = "Treasury (gold)";

      item.append(swatch, keys, name, you, count, soldiers, gold);
      return item;
    }),
  );
}

/**
 * Where the player's money comes from and goes, turn by turn: each city's
 * gold (its base, people, mine, farms, fishing and trade, its trade times its market, all times its taxes), each army's
 * upkeep (and how much of it is mercenaries' or a general's wages), and what's left.
 */
function moneyBreakdown(ctx: GameContext, state: GameState, factionId: FactionId): string {
  const cities = citiesOf(state, factionId).map((city) => {
    const { income } = cityStats(ctx, state, city);
    const how = describeIncome(income, `${TAX_RATES[city.taxRate].name.toLowerCase()} taxes`);
    return `
      <tr${city.besiegedBy ? ' class="lost"' : ""}>
        <th scope="row">${escapeHtml(city.name)}</th>
        <td class="how">${city.besiegedBy ? "Besieged: nothing this turn" : how}</td>
        <td class="amount">${city.besiegedBy ? "0" : `+${income.total}`}</td>
      </tr>`;
  }).join("");

  const armies = armiesOf(state, factionId).map((army) => {
    const where = cityAt(state, army.tile)?.name ?? placeName(state, army.tile).replace(/^(at|near|in) /, "");
    const cost = army.regiments.reduce((sum, r) => sum + regimentUpkeep(r), 0);
    const hired = army.regiments.filter((r) => r.mercenary);
    const hiredCost = hired.reduce((sum, r) => sum + regimentUpkeep(r), 0);
    const mercenaries = hired.length ? ` (${hired.length} mercenary, −${formatNumber(Math.round(hiredCost * 10) / 10)})` : "";
    const general = army.regiments.find((r) => r.general)?.general;
    const wages = general ? `, ${escapeHtml(general.name)}'s wages −${GENERALS.wages}` : "";
    return `
      <tr>
        <th scope="row">${escapeHtml(where)}</th>
        <td class="how">${formatNumber(armySoldiers(army))} soldiers, ${army.regiments.length} regiment${army.regiments.length === 1 ? "" : "s"}${mercenaries}${wages}</td>
        <td class="amount negative">−${formatNumber(Math.round(cost * 10) / 10)}</td>
      </tr>`;
  }).join("");

  const scouts = scoutsOf(state, factionId).length;
  const scoutRow = scouts === 0 ? "" : `
      <tr>
        <th scope="row">Scouts</th>
        <td class="how">${scouts} scout${scouts === 1 ? "" : "s"}</td>
        <td class="amount negative">−${formatNumber(scouts * SCOUT.upkeep)}</td>
      </tr>`;

  const income = factionIncome(ctx, state, factionId);
  const upkeep = factionUpkeep(state, factionId);
  return `
    <table>
      <caption>Income</caption>
      ${cities || `<tr><td colspan="3">No cities.</td></tr>`}
      <tr class="sum"><th scope="row">Total</th><td></td><td class="amount">+${income}</td></tr>
    </table>
    <table>
      <caption>Upkeep</caption>
      ${armies || scoutRow ? `${armies}${scoutRow}` : `<tr><td colspan="3">No armies.</td></tr>`}
      <tr class="sum"><th scope="row">Total</th><td></td><td class="amount negative">−${formatNumber(Math.round(upkeep))}</td></tr>
    </table>
    <p class="net">Each turn: ${signed(Math.round(income - upkeep))} gold</p>`;
}
