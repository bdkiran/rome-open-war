import type { GameContext } from "@/core/context.js";
import {
  armyAt,
  cityAt,
  getFaction,
  type Army,
  type City,
  type FactionId,
  type GameState,
  type Regiment,
  type RegimentId,
  type Scout,
  type ScoutId,
  type DiplomatId,
} from "@/core/state.js";
import { TERRAIN } from "@/data/terrain.js";
import { ARMY_RULES, LINE_UNITS, MERCENARIES, TIERS, UNIT_TYPES, UNITS, type UnitType, regimentSize } from "@/data/units.js";
import { inRoster, mercenaryName, plainUnitName, regimentName as nameOf, unitName, type Culture } from "@/data/cultures.js";
import { TAX_ORDER, TAX_RATES, type TaxRate } from "@/data/economy.js";
import {
  BUILDING_EFFECTS,
  BUILDING_ORDER,
  BUILDINGS,
  CONSTRUCTION_QUEUE_SIZE,
  LEVEL_POPULATION,
  LEVEL_POPULATION_LIMIT,
  type BuildingType,
} from "@/data/buildings.js";
import { buildingAvailable, canBuild, cityLevel, nextLevel, plannedLevel } from "@/systems/buildings.js";
import { cityDefense, defenseBonusAt } from "@/systems/combat.js";
import { enterCost, isRoadTile } from "@/systems/pathfinding.js";
import { buildingSvg } from "@/ui/buildingArt.js";
import type { TileId } from "@/map/topology.js";
import { describeAttackArmor, describeSpecials, formatMultiplier, formatNumber, formatPercent } from "@/render/format.js";
import { boatSvg, diplomatSvg, figureSvg, scoutSvg } from "@/render/figures.js";
import { besiegedCity, mercenaryCost, regimentCost, upkeepFor } from "@/systems/armies.js";
import { canHire, canTopUp, territoryOf, topUpPlan } from "@/systems/mercenaries.js";
import { canRetrain, canTrain, canTrainBoat, canTrainDiplomat, canTrainScout, cityCulture, retrainCost, trainableOptions } from "@/systems/recruitment.js";
import { DIPLOMAT } from "@/data/diplomacy.js";
import { besiegeTargets, maxSupplies } from "@/systems/siege.js";
import { SIEGE } from "@/data/siege.js";
import { ORDER, ORDER_BAND_NAMES, orderBand } from "@/data/order.js";
import { capitalMoveEffect, cityOrder, unrestThreat } from "@/systems/order.js";
import { isRebels } from "@/data/rebels.js";
import { canMoveCapital, cityStats, mineableTiles, plainsTiles, tradeRoutes, type CityStats, type TradeRoute } from "@/systems/cities.js";
import { canBuildWatchtower, towerOwner, towerSighter } from "@/systems/watchtowers.js";
import { BOAT } from "@/data/boats.js";
import { SCOUT } from "@/data/scouts.js";
import { VISION } from "@/data/vision.js";
import { WATCHTOWER } from "@/data/watchtowers.js";
import { levelPips, regimentBox, tierMark } from "@/ui/boxes.js";
import { escapeHtml, signed } from "@/ui/html.js";

/** Which tab of the city panel is showing. Kept between redraws. */
export type CityTab = "construction" | "recruitment" | "retraining";

export interface InfoPanelInput {
  ctx: GameContext;
  /** The game as the player sees it: enemy armies out of sight are left out. */
  state: GameState;
  /** Tiles the player can see, or null to show everything. */
  visible: ReadonlySet<TileId> | null;
  tile: TileId | null;
  humanId: FactionId | null;
  playerTurn: boolean;
  cityTab: CityTab;
  /** Regiments queued for retraining in the selected city. */
  retrainQueue: ReadonlySet<RegimentId>;
  /** Regiments of the selected army that will move or attack together. */
  chosenRegiments: ReadonlySet<RegimentId>;
  /** Whether the player's agent on the tile (scout or diplomat, see agentKind) is ticked to take orders (its card in the Agents tab). */
  agentPicked: boolean;
  /** Which of the player's agents on the tile the Agents tab picks: the scout, or the diplomat. */
  agentKind: "scout" | "diplomat";
  /** The player's scout taking orders, if one is: the bottom bar shows it, with Dismiss. */
  orderedScout: ScoutId | null;
  /** The player's diplomat taking orders, if one is: the bottom bar shows his offers, and Dismiss. */
  orderedDiplomat: DiplomatId | null;
  /** Dismiss was clicked once: the panel asks to confirm it. */
  confirmDismiss: boolean;
  /** Disband was clicked once for the ticked regiments: the bar asks to confirm it. */
  confirmDisband: boolean;
}

export function suppliesText(city: City): string {
  return `it surrenders in ${city.supplies} turn${city.supplies === 1 ? "" : "s"}`;
}

/** A warning line for a besieged city. */
export function siegeStatus(state: GameState, city: City): string {
  if (!city.besiegedBy) return "";
  const by = escapeHtml(getFaction(state, city.besiegedBy)?.shortName ?? "the enemy");
  const turns = `${city.supplies} turn${city.supplies === 1 ? "" : "s"}`;
  const garrison = Math.round(SIEGE.garrisonAttrition * 100);
  return `<p class="siege-warning">Besieged by ${by}: surrenders in ${turns}.</p>`;
}

/**
 * The city screen: a compact window over the map for one of the player's own
 * cities, in one column: its name between the previous / next city arrows,
 * its details two to a row, the tax rate, then the Construction, Recruitment
 * and Retraining tabs. Empty unless it's the player's turn and the selected
 * tile is one of their cities.
 */
export function renderCityScreen(input: InfoPanelInput): string {
  const city = input.tile ? cityAt(input.state, input.tile) : undefined;
  if (!city || city.owner !== input.humanId || !input.playerTurn) return "";
  return `
    <div class="city-screen-card" role="dialog" aria-modal="true" aria-label="${escapeHtml(city.name)}">
      <header class="city-screen-header">
        <button type="button" class="tax-arrow" data-city-step="-1" aria-label="Previous city" title="Previous city (Shift+Tab)">&#9664;</button>
        ${cityHeading(city)}
        <button type="button" class="tax-arrow" data-city-step="1" aria-label="Next city" title="Next city (Tab)">&#9654;</button>
        <button type="button" class="city-screen-close" data-close-city-screen aria-label="Back to the map" title="Back to the map (Esc)">&times;</button>
      </header>
      <div class="city-screen-body">
        <section class="city-screen-facts settlement">
          <h3 class="city-screen-section">Settlement details</h3>
          ${cityDetails(input, city)}
          <div class="city-screen-taxes">
            ${taxToggle(input, city)}
            ${capitalButton(input, city)}
          </div>
        </section>
        <section class="city-screen-main">${cityTabs(input, city)}</section>
      </div>
    </div>`;
}

/**
 * "Make capital", for the player's other cities: free, at any time. The
 * tooltip says what it does to order across the faction, or why it's blocked.
 */
function capitalButton(input: InfoPanelInput, city: City): string {
  if (city.isCapital || !input.humanId) return "";
  const check = canMoveCapital(input.state, input.humanId, city.id);
  const enabled = check.ok && input.playerTurn;
  const title = check.ok ? capitalMoveSummary(input, city) : check.reason;
  return `<button type="button" class="secondary make-capital" data-make-capital="${city.id}" ${enabled ? "" : "disabled"} title="${escapeHtml(title)}">Make capital</button>`;
}

/** "Order: +8 in 4 cities, −6 in 3." */
function capitalMoveSummary(input: InfoPanelInput, city: City): string {
  const effects = capitalMoveEffect(input.ctx, input.state, city.owner, city.id);
  const cities = (n: number) => `${n} ${n === 1 ? "city" : "cities"}`;
  const ups = effects.filter((e) => e.moved > e.now);
  const downs = effects.filter((e) => e.moved < e.now);
  const up = ups.reduce((sum, e) => sum + e.moved - e.now, 0);
  const down = downs.reduce((sum, e) => sum + e.now - e.moved, 0);
  const parts = [ups.length ? `+${up} in ${cities(ups.length)}` : "", downs.length ? `−${down} in ${cities(downs.length)}` : ""].filter(Boolean);
  return parts.length ? `Order: ${parts.join(", ")}.` : "No change to order.";
}

/** The city's name, level and whether it's a capital. */
function cityHeading(city: City): string {
  return `<h2>${escapeHtml(city.name)}<span class="rank">Level ${cityLevel(city)}${city.isCapital ? ", capital" : ""}</span></h2>`;
}

/**
 * The city's figures, two to a row: income (how it's reached in the
 * tooltip), people, order, growth, supplies, capacity, defence and walls;
 * then what the next level needs, and any unrest or siege. The owner (the
 * player) and the tax rate (the selector below) aren't repeated.
 */
function cityDetails(input: InfoPanelInput, city: City): string {
  const { state, humanId } = input;
  const stats = cityStats(input.ctx, state, city);
  const mine = city.owner === humanId;
  const besieged = Boolean(city.besiegedBy);
  // A rebel city is frozen: it pays no one and doesn't grow.
  const rebel = isRebels(city.owner);

  const growth = rebel
    ? "None"
    : besieged
      ? "None while besieged"
      : `${formatPercent(stats.growth / Math.max(1, city.population))} <span class="muted">(${signed(stats.growth)})</span>`;

  // What it takes to advance the city.
  const nextGov = nextLevel(city, "government");
  const advance = nextGov
    ? `Level ${nextGov.level} at ${formatNumber(LEVEL_POPULATION[nextGov.level])} people (has ${formatNumber(city.population)}).`
    : "";

  return `
      <dl class="settlement-details">
        <dt>Income</dt><dd title="${escapeHtml(incomeSummary(stats, besieged))}">${besieged || rebel ? "None" : `+${stats.gold}`}</dd>
        <dt>Population</dt><dd>${formatNumber(city.population)}</dd>
        ${mine ? orderFact(input, city) : `<dt>Order</dt><dd>—</dd>`}
        <dt>Growth</dt><dd>${growth}</dd>
        <dt>Supplies</dt><dd>${city.supplies}/${maxSupplies(city)} turns</dd>
        <dt>Capacity</dt><dd${stats.limitedByLevel ? ` class="limited" title="Its ${escapeHtml(BUILDINGS.government.levels[city.buildings.government - 1].name)} limits it to ${formatNumber(stats.capacity)}; its land could hold ${formatNumber(stats.landCapacity)}. Raise its government to let it grow."` : ""}>${formatNumber(stats.capacity)}${stats.limitedByLevel ? " &#9888;" : ""}</dd>
        <dt>Defense</dt><dd>+${Math.round(cityDefense(city) * 100)}%</dd>
        <dt>Walls</dt><dd>${city.buildings.walls ? escapeHtml(BUILDINGS.walls.levels[city.buildings.walls - 1].name) : "None"}</dd>
      </dl>
      ${advance ? `<p class="city-screen-advance">${advance}</p>` : ""}
      ${mine ? unrestWarning(input, city) : ""}
      ${besieged ? `<p class="hint">Besieged: no gold this turn.</p>` : ""}
      ${siegeStatus(state, city)}`;
}

/**
 * The city's public order and its band, with what makes it up in the
 * tooltip. Only the owner sees it.
 */
/** What Uneasy costs, for the order tooltip; nothing to say if it costs nothing. */
function uneasyNote(): string {
  const costs = [
    ORDER.uneasy.gold === 1 ? "" : `×${ORDER.uneasy.gold} gold`,
    ORDER.uneasy.growth === 1 ? "" : `×${ORDER.uneasy.growth} growth`,
  ].filter(Boolean);
  return costs.length > 0 ? ` Under ${ORDER.bands.content}%: ${costs.join(", ")}.` : "";
}

export function orderFact(input: InfoPanelInput, city: City): string {
  const t = cityOrder(input.ctx, input.state, city);
  const band = orderBand(t.total);
  const parts: string[] = [];
  const part = (label: string, n: number) => {
    const points = Math.round(n);
    if (points !== 0) parts.push(`${label} ${points > 0 ? "+" : "−"}${Math.abs(points)}`);
  };
  parts.push(`Base ${t.base}`);
  part(`${TAX_RATES[city.taxRate].name} taxes`, t.taxes);
  part("Capital", t.capital);
  part("Conquered", t.conquered);
  part("Capital fell", t.capitalFell);
  part("Revolt put down", t.cowed);
  part(city.eventOrder?.label ?? (t.event > 0 ? "Good harvest" : "Poor harvest"), t.event);
  part("Siege", t.siege);
  part(`${t.tilesFromCapital} tiles from the capital`, t.distance);
  part("Squalor", t.squalor);
  part("Temple", t.temples);
  part("General", t.general);
  part("Triumph", t.triumph);
  if (t.soldiers > 0) part(`${formatNumber(t.soldiers)} soldiers, ${(t.soldierShare * 100).toFixed(1)}% of the people:`, t.garrison);
  const capped = t.sum > 100 ? ", capped at 100" : t.sum < 0 ? ", but never below 0" : "";
  const title = `${parts.join(", ")}${capped}.${band === "unrest" ? ` Under ${ORDER.bands.unrest}%: no growth; it riots, then revolts, if it stays.` : band === "uneasy" ? uneasyNote() : ""}`;
  const warn = band === "unrest" ? " &#9888;" : "";
  return `<dt>Order</dt><dd class="order-${band}" title="${escapeHtml(title)}">${t.total}% · ${ORDER_BAND_NAMES[band]}${warn}</dd>`;
}

/** "Riot next turn." or "Rioting: revolt next turn.", under the facts, while one is coming. */
export function unrestWarning(input: InfoPanelInput, city: City): string {
  const threat = unrestThreat(input.ctx, input.state, city);
  if (!threat) return "";
  return `<p class="hint order-warning">${threat === "revolt" ? "Rioting: revolt next turn." : "Riot next turn."}</p>`;
}

/**
 * How the city's income is reached, for the Income tooltip: its base,
 * people, mine and farms, the market on those, its trade and the market on
 * that, then taxes and order. A multiplier's part shows the gold it adds.
 * Each part is the change in the rounded running total, so they always add
 * up to the total shown.
 */
function incomeSummary(stats: CityStats, besieged: boolean): string {
  const i = stats.income;
  const parts: string[] = [];
  let running = 0;
  const part = (label: string, after: number, factor?: number) => {
    const added = Math.round(after) - Math.round(running);
    running = after;
    parts.push(`${label}${factor !== undefined ? ` ${formatMultiplier(factor)}` : ""} ${added < 0 ? "−" : "+"}${Math.abs(added)}`);
  };
  part("Base", i.base);
  part("People", running + i.people);
  if (i.mine) part("Mine", running + i.mine);
  if (i.farms) part("Farms", running + i.farms);
  if (i.port) part("Fishing", running + i.port);
  if (i.trade) part("Trade", running + i.trade);
  if (i.trade && i.tradeMarket !== 1) part("Market on trade", running + i.trade * (i.tradeMarket - 1), i.tradeMarket);
  if (i.taxes !== 1) part("Taxes", running * i.taxes, i.taxes);
  if (i.order !== 1) part("Order", running * i.order, i.order);
  return `${parts.join(", ")}: ${besieged ? "normally " : ""}${i.total} gold a turn.`;
}

/** ◀ Normal tax rate ▶, what the current rate does in its tooltip. The arrows' tooltips say what they'd do to order. */
function taxToggle(input: InfoPanelInput, city: City): string {
  const enabled = input.playerTurn;
  const index = TAX_ORDER.indexOf(city.taxRate);
  const lower = TAX_ORDER[index - 1];
  const higher = TAX_ORDER[index + 1];
  const tax = TAX_RATES[city.taxRate];
  const effect =
    city.taxRate === "normal"
      ? "Standard gold and growth."
      : `${tax.gold > 1 ? "+" : ""}${Math.round((tax.gold - 1) * 100)}% gold, ${tax.growth > 1 ? "+" : ""}${Math.round((tax.growth - 1) * 100)}% growth.`;
  const now = cityOrder(input.ctx, input.state, city).total;
  const tip = (rate: TaxRate | undefined, label: string) =>
    rate ? `${label}: order ${now}% → ${cityOrder(input.ctx, input.state, city, { taxRate: rate }).total}%` : label;

  return `
    <div class="tax-toggle">
      <button type="button" class="tax-arrow" data-tax="${lower ?? ""}" ${lower && enabled ? "" : "disabled"} aria-label="Lower taxes" title="${tip(lower, "Lower taxes")}">&#9664;</button>
      <div class="tax-label" title="${escapeHtml(effect)}"><strong>${tax.name} tax rate</strong></div>
      <button type="button" class="tax-arrow" data-tax="${higher ?? ""}" ${higher && enabled ? "" : "disabled"} aria-label="Raise taxes" title="${tip(higher, "Raise taxes")}">&#9654;</button>
    </div>`;
}

/** The Construction, Recruitment and Retraining tabs of the city screen. */
function cityTabs(input: InfoPanelInput, city: City): string {
  const tab = input.cityTab;
  const tabButton = (id: CityTab, label: string) =>
    `<button type="button" role="tab" class="city-tab" data-city-tab="${id}" aria-selected="${tab === id}">${label}</button>`;
  return `
    <div class="city-tabs" role="tablist">
      ${tabButton("construction", "Construction")}
      ${tabButton("recruitment", "Recruitment")}
      ${tabButton("retraining", "Retraining")}
    </div>
    <div class="city-tab-panel" role="tabpanel">
      ${tab === "construction" ? constructionTab(input, city) : tab === "recruitment" ? recruitmentTab(input, city) : retrainingTab(input, city)}
    </div>`;
}

/**
 * A box per building the city can build next, with what it costs (click to
 * queue it), and the construction queue: what's being built, and how long it
 * has to go. Buildings it can't build yet are left out; one it can't afford
 * is greyed out. What's already built is in the bottom bar's Town tab.
 */
function constructionTab(input: InfoPanelInput, city: City): string {
  const { state, humanId } = input;
  if (!humanId) return "";

  // A siege or a full queue holds up every building: say so once.
  const heldUp = city.besiegedBy
    ? `${city.name} can't build while it's besieged.`
    : city.constructionQueue.length >= CONSTRUCTION_QUEUE_SIZE
      ? `The construction queue is full.`
      : "";

  const boxes = BUILDING_ORDER.filter((building) => buildingAvailable(state, city.id, building)).map((building) => {
    const def = BUILDINGS[building];
    const built = city.buildings[building];
    const next = nextLevel(city, building)!;
    const check = canBuild(state, humanId, city.id, building);
    const queued = plannedLevel(city, building) - built;
    // One name per box, the building's: the level's own name (Palisade, Forum...) is in the tooltip, and the pips show the level.
    const status = `${formatNumber(next.def.cost)} gold · ${next.def.turns}t`;
    // A mine's, farms' or port's gold depends on the land: say what the next level would earn.
    const goldNote = landGoldSummary(state, city, building, next.level);
    // Everything beyond the name, level and price is in the tooltip: what it does, what the land would earn, why it's blocked.
    const title = `${def.name}, level ${next.level}: ${next.def.name}. ${formatNumber(next.def.cost)} gold, ${next.def.turns} turns. ${def.purpose} ${goldNote} ${check.ok ? `Click to queue it.` : check.reason}`;
    // Short of gold: the price turns red. (A siege or full queue is said once, below.)
    const short = (getFaction(state, humanId)?.gold ?? 0) < next.def.cost;
    return `
      <button type="button" class="building-box" data-build="${building}" ${check.ok ? "" : "disabled"} title="${escapeHtml(title)}">
        ${buildingSvg(building)}
        <span class="unit-name">${def.name}</span>
        ${levelPips(built)}
        ${queued > 0 ? `<span class="unit-stat">+${queued} queued</span>` : ""}
        <span class="building-next${short ? " short" : ""}">${status}</span>
      </button>`;
  }).join("");
  const options = boxes
    ? `<div class="box-grid buildings">${boxes}</div>${heldUp ? `<p class="hint">${escapeHtml(heldUp)}</p>` : ""}`
    : `<p class="hint">Nothing more to build right now.</p>`;

  // The queue: the first building is under way, the rest start in turn.
  let turnsSoFar = 0;
  const items = city.constructionQueue.map((work, index) => {
    const name = BUILDINGS[work.building].levels[work.level - 1].name;
    turnsSoFar += work.turnsLeft;
    const total = BUILDINGS[work.building].levels[work.level - 1].turns;
    const done = index === 0 ? Math.round(((total - work.turnsLeft) / total) * 100) : 0;
    const when = city.besiegedBy ? "Halted by the siege" : `Done in ${turnsSoFar} turn${turnsSoFar === 1 ? "" : "s"}`;
    return `
      <div class="queue-entry" title="${escapeHtml(`${name}: ${formatNumber(work.cost)} gold. Cancel to refund it.`)}">
        ${buildingSvg(work.building)}
        <span class="queue-entry-name">${escapeHtml(name)}</span>
        <span class="reg-status">${escapeHtml(when)}</span>
        <span class="strength"><span style="width:${done}%"></span></span>
        <button type="button" class="queue-cancel" data-cancel-construction="${index}" aria-label="Cancel ${escapeHtml(name)}">&times;</button>
      </div>`;
  }).join("");
  const queue = items || `<div class="queue-slot empty">Empty</div>`;

  return `
    ${options}
    <h4 class="queue-title">Construction queue <span class="queue-count">${city.constructionQueue.length}/${CONSTRUCTION_QUEUE_SIZE}</span></h4>
    <div class="queue-row">${queue}</div>`;
}

/**
 * For a mine or farms: the tiles it earns from and the gold the next level
 * would bring. For roads or a port: its trade routes and the trade gold the
 * next level would bring. Before taxes and the market; empty for other
 * buildings.
 */
function landGoldSummary(state: GameState, city: City, building: BuildingType, nextLevelNumber: number | null): string {
  if (building === "roads" || building === "port") return tradeSummary(state, city, building, nextLevelNumber);
  const kinds = {
    mine: { tiles: mineableTiles(state, city.id), perTile: BUILDING_EFFECTS.mineGoldPerTile as readonly number[], what: "to dig", none: "No hills or mountains to mine." },
    farms: { tiles: plainsTiles(state, city.id), perTile: BUILDING_EFFECTS.farmsGoldPerPlainsTile as readonly number[], what: "of plains", none: "No plains to farm for gold." },
  };
  if (building !== "mine" && building !== "farms") return "";
  const { tiles, perTile, what, none } = kinds[building];
  if (tiles === 0) return none;
  const gold = (level: number) => Math.round(tiles * perTile[level]);
  const now = gold(city.buildings[building]);
  const count = `${tiles} tile${tiles === 1 ? "" : "s"} ${what}`;
  return nextLevelNumber
    ? `${count}: +${gold(nextLevelNumber)} gold a turn${now ? ` (now +${now})` : ""}.`
    : `${count}: +${now} gold a turn.`;
}

/** Roads' or a port's trade: its routes now, or at the next level, and their gold before taxes and the market. */
function tradeSummary(state: GameState, city: City, building: "roads" | "port", nextLevelNumber: number | null): string {
  const by = building === "roads" ? "land" : "sea";
  const at = (level: number) => tradeRoutes(state, { ...city, buildings: { ...city.buildings, [building]: level } }).filter((r) => r.by === by);
  const gold = (routes: TradeRoute[]) => Math.round(routes.reduce((sum, r) => sum + r.gold, 0));
  const now = at(city.buildings[building]);
  const next = nextLevelNumber ? at(nextLevelNumber) : now;
  if (next.length === 0) return building === "roads" ? "No roads to trade with." : "No port in range.";
  const cut = next.filter((r) => r.cut).length;
  const routes = `${next.length} trade route${next.length === 1 ? "" : "s"} by ${by}${cut ? ` (${cut} cut by enemies)` : ""}`;
  return nextLevelNumber
    ? `${routes}: +${gold(next)} gold a turn${now.length ? ` (now +${gold(now)})` : ""}.`
    : `${routes}: +${gold(now)} gold a turn.`;
}

/**
 * A box per unit type and tier the city can train (click one to queue a
 * regiment of it), what its buildings would unlock next, and the city's
 * recruitment queue, shared with retraining.
 */
function recruitmentTab(input: InfoPanelInput, city: City): string {
  const { state, humanId } = input;
  if (!humanId) return "";
  const color = getFaction(state, humanId)?.color ?? "#888888";
  const culture = cityCulture(state, city);
  const options = trainableOptions(culture, city);

  const boxes = options.map(({ unit, tier }) => {
    const def = UNITS[unit];
    const name = unitName(culture, unit, tier);
    const plain = plainUnitName(unit, tier);
    const cost = regimentCost(unit, tier);
    const check = canTrain(input.ctx, state, humanId, city.id, unit, tier);
    const specials = describeSpecials(unit, tier);
    const stats = `${describeAttackArmor(unit, tier)}${specials ? ` · ${specials}` : ""}.`;
    const drilled = tier > 1 ? ` Stats ×${TIERS[tier].stats}.` : "";
    // Name and price on the tile; the rest (soldiers, people, upkeep, movement, stats, or why it's blocked) in the tooltip.
    const info = `${name}${name === plain ? "" : ` (${plain.toLowerCase()})`}: ${regimentSize(unit)} soldiers, ${cost.gold} gold, ${cost.population} people, upkeep ${formatUpkeep(upkeepFor(unit, regimentSize(unit), tier))} a turn. Move ${def.movement}. ${stats}${drilled}`;
    return `
      <button type="button" class="unit-box" data-train="${unit}" data-tier="${tier}" ${check.ok ? "" : "disabled"}
        title="${escapeHtml(`${info} ${check.ok ? "Click to queue a regiment." : check.reason}`)}">
        ${tierMark(tier)}
        ${figureSvg(unit, color, tier, culture)}
        <span class="unit-name">${escapeHtml(name)}</span>
        <span class="unit-stat">${formatNumber(cost.gold)} gold</span>
      </button>`;
  }).join("");

  const scoutCheck = canTrainScout(state, humanId, city.id);
  const scoutBox = `
      <button type="button" class="unit-box" data-train-scout="${city.id}" ${scoutCheck.ok ? "" : "disabled"}
        title="${escapeHtml(`Scout: 1 rider, ${SCOUT.cost} gold, upkeep ${SCOUT.upkeep} a turn. Move ${SCOUT.movement}, sees ${VISION.scout} tiles, goes anywhere, never fights and can't be killed. ${scoutCheck.ok ? "Click to queue one." : scoutCheck.reason}`)}">
        ${scoutSvg(color)}
        <span class="unit-name">Scout</span>
        <span class="unit-stat">${SCOUT.cost} gold</span>
      </button>`;

  const diplomatCheck = canTrainDiplomat(state, humanId, city.id);
  const diplomatBox = `
      <button type="button" class="unit-box" data-train-diplomat="${city.id}" ${diplomatCheck.ok ? "" : "disabled"}
        title="${escapeHtml(`Diplomat: ${DIPLOMAT.cost} gold, upkeep ${DIPLOMAT.upkeep} a turn. Move ${DIPLOMAT.movement}. In another faction's land, he offers it peace, an alliance or a trade pact. Never fights and can't be caught. ${diplomatCheck.ok ? "Click to queue one." : diplomatCheck.reason}`)}">
        ${diplomatSvg(color)}
        <span class="unit-name">Diplomat</span>
        <span class="unit-stat">${DIPLOMAT.cost} gold</span>
      </button>`;
  // Boats, one box a tier, in a city with sea to build a port on.
  const boatBoxes = city.coast === 0 ? "" : ([1, 2, 3] as const).map((tier) => {
    const check = canTrainBoat(state, humanId, city.id, tier);
    const facts = `${BOAT.cost(tier)} gold, upkeep ${BOAT.upkeep(tier)} a turn, ${BOAT.turns} turns. Sails ${BOAT.speed[tier]} sea tiles a turn; one boat carries a whole army.`;
    return `
      <button type="button" class="unit-box" data-train-boat="${city.id}" data-tier="${tier}" ${check.ok ? "" : "disabled"}
        title="${escapeHtml(`${BOAT.names[tier]}: ${facts} ${check.ok ? "Click to queue one." : check.reason}`)}">
        ${boatSvg(color, tier)}
        <span class="unit-name">${BOAT.names[tier]}</span>
        <span class="unit-stat">${BOAT.cost(tier)} gold</span>
      </button>`;
  }).join("");

  const checks = options.map(({ unit, tier }) => canTrain(input.ctx, state, humanId, city.id, unit, tier));
  const blocked = checks.find((c) => !c.ok);
  const note = checks.every((c) => !c.ok) && blocked && !blocked.ok ? escapeHtml(blocked.reason) : "";
  // What its buildings would unlock next: the lowest tier it lacks, cheapest unit first.
  let next = "";
  for (const tier of [1, 2, 3] as const) {
    // Only what its owner's culture trains at all.
    const unit = LINE_UNITS.find((u) => inRoster(culture, u, tier) && city.buildings[UNITS[u].building!] < tier);
    const building = unit ? UNITS[unit].building : null;
    if (unit && building) {
      const name = BUILDINGS[building].levels[tier - 1].name;
      next = `Next: ${unitName(culture, unit, tier)}, with ${/^[AEIOU]/.test(name) ? "an" : "a"} ${name}.`;
      break;
    }
  }

  return `
    <div class="box-grid units">${boxes}${scoutBox}${diplomatBox}${boatBoxes}</div>
    ${next ? `<p class="hint">${escapeHtml(next)}</p>` : ""}
    ${recruitQueue(city, color, cityCulture(state, city))}
    ${note ? `<p class="hint">${note}</p>` : ""}`;
}

/**
 * Mercenaries for hire where your army stands (or in your empty city): how
 * many the territory has, a box per unit (click to hire a basic regiment at
 * once), and a button to top up the army's damaged mercenaries. Empty when
 * you have nothing here or it's not your turn.
 */
export function mercenarySection(input: InfoPanelInput, tile: TileId): string {
  const { state, humanId, playerTurn } = input;
  if (!humanId || !playerTurn) return "";
  const army = armyAt(state, tile);
  const city = cityAt(state, tile);
  if (army ? army.owner !== humanId : city?.owner !== humanId) return "";
  const territory = territoryOf(state, tile);
  if (!territory) return "";
  const color = getFaction(state, humanId)?.color ?? "#888888";
  const boxes = LINE_UNITS.map((unit) => {
    const gold = mercenaryCost(unit);
    const upkeep = upkeepFor(unit, regimentSize(unit), 1, true);
    const check = canHire(state, humanId, tile, unit);
    const name = mercenaryName(unit);
    return `
      <button type="button" class="unit-box" data-hire="${unit}" ${check.ok ? "" : "disabled"}
        title="${escapeHtml(check.ok ? `Hire ${name} (basic ${UNITS[unit].name.toLowerCase()}) now: ${gold} gold, no people, upkeep ${formatUpkeep(upkeep)} a turn. They can't move until next turn.` : check.reason)}">
        <span class="merc-mark">&#9679;</span>
        ${figureSvg(unit, color, 1, "mercenary")}
        <span class="unit-name">${escapeHtml(name)}</span>
        <span class="unit-stat">${regimentSize(unit)} soldiers</span>
        <span class="unit-stat">${formatNumber(gold)} gold</span>
      </button>`;
  }).join("");
  const plan = army ? topUpPlan(state, army) : null;
  const check = army ? canTopUp(state, humanId, army.id) : null;
  const topUpButton =
    army && plan && plan.soldiers > 0
      ? `<button type="button" class="action secondary" data-top-up="${army.id}" ${check?.ok ? "" : "disabled"}
          title="${escapeHtml(check?.ok ? "Fill the damaged mercenary regiments from this territory's mercenaries, at once." : check?.reason ?? "")}">
          Top up ${formatNumber(plan.soldiers)} mercenaries: ${formatNumber(plan.gold)} gold</button>`
      : "";
  return `
    <h4 class="queue-title">Mercenaries <span class="queue-count" title="Soldiers for hire around ${escapeHtml(territory.name)}. Every round adds ${MERCENARIES.refillPerTurn}, up to ${MERCENARIES.supply}.">${formatNumber(territory.mercenarySupply)} for hire around ${escapeHtml(territory.name)}</span></h4>
    <div class="box-grid units mercs">${boxes}</div>
    ${topUpButton}`;
}

/**
 * A box per regiment stationed in the city: click damaged ones to choose
 * them, then queue them for retraining. Retraining shares the recruitment
 * queue: one order a turn.
 */
function retrainingTab(input: InfoPanelInput, city: City): string {
  const { state, humanId, retrainQueue: chosen } = input;
  if (!humanId) return "";
  const color = getFaction(state, humanId)?.color ?? "#888888";
  const army = armyAt(state, city.tile);
  if (!army || army.owner !== humanId) {
    return `<p class="hint">No army here.</p>
      ${recruitQueue(city, color, cityCulture(state, city))}`;
  }

  const queued = new Set(city.recruitQueue.flatMap((o) => (o.kind === "retrain" ? [o.regimentId] : [])));
  const regimentName = (r: Regiment) => nameOf(cityCulture(state, city), r);
  const damaged = (r: Regiment) => r.soldiers < regimentSize(r.unit);
  const boxes = army.regiments
    .map((r) => {
      const choosable = damaged(r) && !queued.has(r.id) && !r.mercenary;
      return regimentBox(r, color, getFaction(state, army.owner)?.culture ?? "roman", {
        status: queued.has(r.id) ? "Queued" : r.mercenary && damaged(r) ? "Hired" : damaged(r) ? `${formatNumber(retrainCost(r))} gold` : "Full",
        title: queued.has(r.id)
          ? `${regimentName(r)}: queued for retraining`
          : r.mercenary && damaged(r)
            ? `${regimentName(r)}: ${r.soldiers} of ${regimentSize(r.unit)}. Top them up from the army's panel, not here.`
            : queued.has(r.id)
          ? `${regimentName(r)}: queued for retraining`
          : damaged(r)
            ? `${regimentName(r)}: ${r.soldiers} of ${regimentSize(r.unit)}. ${chosen.has(r.id) ? "Click to leave it out." : "Click to choose it for retraining."}`
            : `${regimentName(r)}: at full strength`,
        attr: choosable ? `data-retrain="${r.id}"` : "",
        pressed: choosable ? chosen.has(r.id) : null,
        dim: !choosable,
      });
    })
    .join("");

  const picked = army.regiments.filter((r) => chosen.has(r.id));
  const gold = picked.reduce((sum, r) => sum + retrainCost(r), 0);
  const check = canRetrain(state, humanId, city.id, picked.map((r) => r.id));
  const anyChoosable = army.regiments.some((r) => damaged(r) && !queued.has(r.id) && !r.mercenary);
  return `
    <div class="box-grid">${boxes}</div>
    ${anyChoosable ? `
      <div class="queue-actions">
        <button type="button" class="action" data-replenish="${city.id}" ${check.ok ? "" : "disabled"}>
          Queue ${picked.length || ""} for retraining${picked.length ? `: ${formatNumber(gold)} gold` : ""}
        </button>
        <button type="button" class="action secondary" data-queue-all="${city.id}">Choose all damaged</button>
      </div>
      ${picked.length > 0 && !check.ok ? `<p class="hint">${escapeHtml(check.reason)}</p>` : ""}` : ""}
    ${recruitQueue(city, color, cityCulture(state, city))}
    ${anyChoosable ? "" : `<p class="hint">Nothing needs retraining.</p>`}`;
}

/**
 * The city's recruitment queue, shared by training and retraining: one order
 * is completed at the end of each turn. Each entry can be cancelled for a
 * refund.
 */
function recruitQueue(city: City, color: string, culture: Culture): string {
  const spare = city.population - ARMY_RULES.minCityPopulation;
  // Every retrain is done next turn; new regiments come one a turn, in order.
  let people = city.recruitQueue
    .filter((o) => o.kind === "retrain")
    .reduce((sum, o) => sum + o.soldiers * ARMY_RULES.populationPerSoldier, 0);
  const retrainPeople = people;
  let trainingAhead = 0;
  const items = city.recruitQueue.map((order, index) => {
    if (order.kind === "boat") {
      const ahead = trainingAhead;
      trainingAhead += order.turnsLeft;
      const when = city.besiegedBy ? "Halted by the siege" : ahead + order.turnsLeft === 1 ? "Next turn" : `In ${ahead + order.turnsLeft} turns`;
      return `
      <div class="queue-entry" title="${escapeHtml(`Building ${BOAT.names[order.tier].toLowerCase()}: ${formatNumber(order.cost)} gold. Cancel to refund it.`)}">
        ${boatSvg(color, order.tier)}
        <span class="queue-entry-name">${escapeHtml(BOAT.names[order.tier])}</span>
        <span class="reg-status">${escapeHtml(when)}</span>
        <button type="button" class="queue-cancel" data-cancel-recruit="${index}" aria-label="Cancel ${escapeHtml(BOAT.names[order.tier])}">&times;</button>
      </div>`;
    }
    if (order.kind === "scout" || order.kind === "diplomat") {
      const when = city.besiegedBy ? "Halted by the siege" : trainingAhead === 0 ? "Next turn" : `In ${trainingAhead + 1} turns`;
      trainingAhead++;
      const label = order.kind === "scout" ? "Scout" : "Diplomat";
      return `
      <div class="queue-entry" title="${escapeHtml(`Training a ${label.toLowerCase()}: ${formatNumber(order.cost)} gold. Cancel to refund it.`)}">
        ${order.kind === "scout" ? scoutSvg(color) : diplomatSvg(color)}
        <span class="queue-entry-name">${label}</span>
        <span class="reg-status">${escapeHtml(when)}</span>
        <button type="button" class="queue-cancel" data-cancel-recruit="${index}" aria-label="Cancel ${label}">&times;</button>
      </div>`;
    }
    let when: string;
    if (city.besiegedBy) when = "Halted by the siege";
    else if (order.kind === "retrain") when = retrainPeople > spare ? "Waiting for people" : "Next turn";
    else {
      people += regimentSize(order.unit) * ARMY_RULES.populationPerSoldier;
      when = people > spare ? "Waiting for people" : trainingAhead === 0 ? "Next turn" : `In ${trainingAhead + 1} turns`;
      trainingAhead++;
    }
    const name = order.kind === "train" ? unitName(culture, order.unit, order.tier) : UNITS[order.unit].name;
    const label = order.kind === "train" ? name : `+${order.soldiers} ${name}`;
    return `
      <div class="queue-entry" title="${escapeHtml(`${order.kind === "train" ? "Training" : "Retraining"} ${name}: ${formatNumber(order.cost)} gold. Cancel to refund it.`)}">
        ${figureSvg(order.unit, color, order.kind === "train" ? order.tier : 1, order.kind === "train" ? culture : null)}
        <span class="queue-entry-name">${escapeHtml(label)}</span>
        <span class="reg-status">${escapeHtml(when)}</span>
        <button type="button" class="queue-cancel" data-cancel-recruit="${index}" aria-label="Cancel ${escapeHtml(label)}">&times;</button>
      </div>`;
  }).join("");
  return `
    <h4 class="queue-title">Recruitment queue <span class="queue-count">${city.recruitQueue.length}/${ARMY_RULES.recruitQueueSize}</span></h4>
    <div class="queue-row">${items || `<div class="queue-slot empty">Empty</div>`}</div>`;
}

/** Upkeep can be fractional for small regiments: show one decimal below 10. */
export function formatUpkeep(n: number): string {
  return n < 10 ? String(Math.round(n * 10) / 10) : formatNumber(Math.round(n));
}
