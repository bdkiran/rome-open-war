import type { GameContext } from "@/core/context.js";
import { GENERALS } from "@/data/generals.js";
import { isRebels } from "@/data/rebels.js";
import { OPINIONS } from "@/data/opinions.js";
import { TAX_RATES } from "@/data/economy.js";
import { BOAT } from "@/data/boats.js";
import { SCOUT } from "@/data/scouts.js";
import { VICTORY } from "@/data/gameSetup.js";
import {
  allArmiesOf,
  armySoldiers,
  cityAt,
  citiesOf,
  currentFaction,
  getFaction,
  type Faction,
  type FactionId,
  type GameState,
} from "@/core/state.js";
import { describeIncome, formatCompact, formatNumber } from "@/render/format.js";
import { factionUpkeep, regimentUpkeep } from "@/systems/armies.js";
import { cityStats, factionIncome, factionPopulation } from "@/systems/cities.js";
import { placeName } from "@/systems/combat.js";
import { scoutsOf } from "@/systems/scouts.js";
import { keyCitiesCount, keyCitiesHeld, rivalsCount, rivalsStanding } from "@/systems/victory.js";
import { DIPLOMACY } from "@/data/diplomacy.js";
import { alliesOf, canEndPact, tradePartnersOf, warsOf } from "@/systems/diplomacy.js";
import { opinionOf, reputationOf, viewOf } from "@/systems/opinions.js";
import { factionShieldSvg } from "@/render/emblems.js";
import { citiesTable, DEFAULT_CITY_SORT, type CitySort } from "@/ui/citiesTable.js";
import { standing } from "@/ui/dock.js";
import { escapeHtml, signed } from "@/ui/html.js";

/** The Overview window's tabs: every faction side by side, the player's own cities and money, and the game itself (saves, settings). */
export type OverviewTab = "factions" | "cities" | "treasury" | "game";

const TABS: { id: OverviewTab; label: string }[] = [
  { id: "factions", label: "Factions" },
  { id: "cities", label: "Cities" },
  { id: "treasury", label: "Treasury" },
  { id: "game", label: "Game" },
];

/**
 * The Overview window, opened from the bottom bar (or with O): a header with
 * its tabs and a close button, over the chosen tab. The Cities and Treasury tabs are
 * offered only while the player has a faction to count. The Game tab's body
 * (`gameTab`, from `ui/saveMenu.ts`) is drawn by the caller, which keeps it
 * from re-reading every save on each step of an AI turn.
 */
export function renderOverview(ctx: GameContext, state: GameState, humanId: FactionId | null, tab: OverviewTab, gameTab: string, citySort: CitySort = DEFAULT_CITY_SORT): string {
  const tabs = TABS.filter((t) => (t.id !== "treasury" && t.id !== "cities") || humanId !== null);
  const shown = tabs.some((t) => t.id === tab) ? tab : tabs[0].id;
  const tabButtons = tabs
    .map((t) => `<button type="button" role="tab" class="city-tab" data-overview-tab="${t.id}" aria-selected="${t.id === shown}">${t.label}</button>`)
    .join("");
  const body =
    shown === "game" ? `<div class="game-tab">${gameTab}</div>`
    : shown === "cities" && humanId ? citiesTable(ctx, state, humanId, citySort)
    : shown === "treasury" && humanId ? moneyBreakdown(ctx, state, humanId)
    : factionTable(state, humanId);
  return `
    <div class="overview-card" role="dialog" aria-label="Overview">
      <header class="overview-header">
        <h2>Overview</h2>
        <div class="city-tabs" role="tablist">${tabButtons}</div>
        <button type="button" class="city-screen-close" data-close-overview aria-label="Back to the map" title="Back to the map (Esc)">&times;</button>
      </header>
      <div class="overview-body" role="tabpanel">${body}</div>
    </div>`;
}

/** A faction's wars and pacts in a line, e.g. "At war with Rome. Allied with Numidia. Trades with Egypt." */
function relationsOf(state: GameState, factionId: FactionId): string {
  const names = (ids: FactionId[]) => ids.map((id) => getFaction(state, id)?.shortName ?? id).join(", ");
  const parts = [
    [warsOf(state, factionId), "At war with"],
    [alliesOf(state, factionId), "Allied with"],
    [tradePartnersOf(state, factionId), "Trades with"],
  ] as const;
  const lines = parts.filter(([ids]) => ids.length > 0).map(([ids, label]) => `${label} ${names(ids)}.`);
  return lines.length > 0 ? lines.join(" ") : "At peace with all.";
}

/** A short campaign's cell for a faction: the shields of its rivals still standing, or a mark once all have fallen. */
function goalCell(state: GameState, faction: Faction): string {
  if (!faction.alive) return "";
  const standingRivals = rivalsStanding(state, faction.id);
  return standingRivals.length === 0
    ? "★"
    : standingRivals.map((f) => `<span class="rival" role="img" aria-label="${escapeHtml(f.shortName)}" title="${escapeHtml(f.shortName)}">${factionShieldSvg(f.id, f.color, f.shortName.charAt(0))}</span>`).join("");
}

/** How a faction views the player: a signed number, coloured when it's bad enough to end pacts or good enough to ally, its two parts in the tooltip. */
function viewCell(state: GameState, viewer: FactionId, humanId: FactionId): string {
  const shown = (x: number) => signed(Math.round(x) || 0);
  const view = viewOf(state, viewer, humanId);
  const mood = view < OPINIONS.endPactAt ? " war" : view >= OPINIONS.allyAt ? " ally" : "";
  const parts = `Its opinion of you ${shown(opinionOf(state, viewer, humanId))}, your reputation ${shown(reputationOf(state, humanId))}`;
  return `<td class="view${mood}" title="${escapeHtml(parts)}">${shown(view)}</td>`;
}

/** The button that ends the player's pacts with a faction, on their turn while there's one to end. */
function endPactButton(state: GameState, humanId: FactionId, other: FactionId): string {
  if (currentFaction(state).id !== humanId || !canEndPact(state, humanId, other).ok) return "";
  return ` <button type="button" class="end-pact" data-end-pact="${other}" title="Attacking them within ${DIPLOMACY.pactFaithTurns} turns still breaks faith">End pact</button>`;
}

/**
 * Every faction in turn order: how near the campaign's goal it is (key
 * cities held in a long campaign, rivals still standing in a short one), cities, people, soldiers,
 * gold, where it stands with the player (its wars and pacts in the
 * tooltip) and how it views them, the one whose turn it is marked. The rebels are no faction in
 * the race, so they're left off.
 */
function factionTable(state: GameState, humanId: FactionId | null): string {
  const current = currentFaction(state);
  const keysInPlay = Boolean(keyCitiesCount(state));
  const rivalsInPlay = rivalsCount(state);
  const rows = state.factions.filter((faction) => !isRebels(faction.id)).map((faction) => {
    const alive = faction.alive;
    const held = alive && keysInPlay ? keyCitiesHeld(state, faction.id) : 0;
    const soldiers = allArmiesOf(state, faction.id).reduce((sum, a) => sum + armySoldiers(a), 0);
    const stance = alive && humanId && faction.id !== humanId ? standing(state, humanId, faction.id) : "";
    const classes = [faction.id === current.id ? "current" : "", alive ? "" : "defeated"].filter(Boolean).join(" ");
    return `
      <tr${classes ? ` class="${classes}"` : ""}${faction.id === current.id ? ' aria-current="true"' : ""}>
        <th scope="row" title="${escapeHtml(faction.name)}">
          <span class="swatch" style="background: ${escapeHtml(faction.color)}"></span>${escapeHtml(faction.shortName)}${faction.id === humanId ? ' <span class="you">(you)</span>' : ""}
        </th>
        <td class="relation${stance.startsWith("War") ? " war" : stance.startsWith("Ally") ? " ally" : ""}" title="${escapeHtml(alive ? relationsOf(state, faction.id) : "")}">${escapeHtml(stance)}${stance && humanId ? endPactButton(state, humanId, faction.id) : ""}</td>
        ${humanId ? (stance ? viewCell(state, faction.id, humanId) : "<td></td>") : ""}
        <td class="keys">${rivalsInPlay ? goalCell(state, faction) : held > 0 ? `★${held}` : ""}</td>
        <td>${alive ? citiesOf(state, faction.id).length : ""}</td>
        <td>${alive ? formatCompact(factionPopulation(state, faction.id)) : ""}</td>
        <td>${alive ? formatCompact(soldiers) : ""}</td>
        <td class="gold">${alive ? formatCompact(faction.gold) : ""}</td>
      </tr>`;
  }).join("");
  const keysTitle = rivalsInPlay
    ? `Rivals still standing (all fallen, and ${VICTORY.shortCities} cities, wins)`
    : `Key cities held (${VICTORY.keyCitiesNeeded} of ${state.victory.keyCities.length}, with ${VICTORY.longCities} cities, for ${VICTORY.holdTurns} turns wins)`;
  return `
    <table class="faction-table" aria-label="Turn order">
      <thead>
        <tr>
          <th scope="col">Faction</th>
          <th scope="col" class="relation" title="Where each faction stands with you. Hover a row for its wars and pacts.">You</th>
          ${humanId ? `<th scope="col" title="How each faction views you, from -100 to 100: its opinion of you plus your reputation">View</th>` : ""}
          <th scope="col" title="${escapeHtml(keysTitle)}">${rivalsInPlay ? "Rivals" : "Key"}</th>
          <th scope="col">Cities</th>
          <th scope="col" title="Total population">People</th>
          <th scope="col" title="Soldiers under arms">Soldiers</th>
          <th scope="col" title="Treasury (gold)">Gold</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;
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

  const armies = allArmiesOf(state, factionId).map((army) => {
    const aboard = state.tiles[army.tile].terrain === "water";
    const where = aboard ? "At sea" : cityAt(state, army.tile)?.name ?? placeName(state, army.tile).replace(/^(at|near|in) /, "");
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

  const boats = Object.values(state.fleets).filter((f) => f.owner === factionId).flatMap((f) => f.boats);
  const boatRow = boats.length === 0 ? "" : `
      <tr>
        <th scope="row">Boats</th>
        <td class="how">${boats.length} boat${boats.length === 1 ? "" : "s"}</td>
        <td class="amount negative">−${formatNumber(boats.reduce((sum, b) => sum + BOAT.upkeep(b.tier), 0))}</td>
      </tr>`;

  const income = factionIncome(ctx, state, factionId);
  const upkeep = factionUpkeep(state, factionId);
  return `
    <div class="money-breakdown">
    <table>
      <caption>Income</caption>
      ${cities || `<tr><td colspan="3">No cities.</td></tr>`}
      <tr class="sum"><th scope="row">Total</th><td></td><td class="amount">+${income}</td></tr>
    </table>
    <table>
      <caption>Upkeep</caption>
      ${armies || scoutRow || boatRow ? `${armies}${scoutRow}${boatRow}` : `<tr><td colspan="3">No armies.</td></tr>`}
      <tr class="sum"><th scope="row">Total</th><td></td><td class="amount negative">−${formatNumber(Math.round(upkeep))}</td></tr>
    </table>
    <p class="net">Each turn: ${signed(Math.round(income - upkeep))} gold</p>
    </div>`;
}
