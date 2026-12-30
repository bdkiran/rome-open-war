import { armyAt, armySoldiers, atWar, cityAt, getFaction, relationOf, type Army, type City, type Diplomat, type Faction, type Fleet, type GameState, type Scout } from "@/core/state.js";
import { BRIBE, DIPLOMAT } from "@/data/diplomacy.js";
import { bribeChance, bribePrice, canBribe } from "@/systems/bribes.js";
import { diplomatAt } from "@/systems/diplomats.js";
import { BUILDING_ORDER, BUILDINGS, CONSTRUCTION_QUEUE_SIZE, type BuildingType } from "@/data/buildings.js";
import { experienceLevel, MAX_EXPERIENCE_LEVEL } from "@/data/experience.js";
import { TRAIT_INFO } from "@/data/generals.js";
import { BOAT } from "@/data/boats.js";
import { SCOUT } from "@/data/scouts.js";
import { TERRAIN } from "@/data/terrain.js";
import { ARMY_RULES, TIERS, regimentSize } from "@/data/units.js";
import { regimentName } from "@/data/cultures.js";
import { VISION } from "@/data/vision.js";
import { WATCHTOWER } from "@/data/watchtowers.js";
import { TAX_RATES } from "@/data/economy.js";
import type { TileId } from "@/map/topology.js";
import { describeAttackArmor, describeSpecials, formatNumber } from "@/render/format.js";
import { portraitSvg } from "@/render/portraits.js";
import { boatSvg, diplomatSvg, scoutSvg } from "@/render/figures.js";
import { besiegedCity, canDisband, canMerge, disbandCity, regimentUpkeep } from "@/systems/armies.js";
import { cityLevel } from "@/systems/buildings.js";
import { cityStats } from "@/systems/cities.js";
import { cityDefense, defenseBonusAt } from "@/systems/combat.js";
import { ageOf, freshMovement, generalOf, hasTrait } from "@/systems/generals.js";
import { troopsOf } from "@/data/lands.js";
import { territoryOf } from "@/systems/mercenaries.js";
import { enterCost } from "@/systems/pathfinding.js";
import { isRebels } from "@/data/rebels.js";
import { scoutAt } from "@/systems/scouts.js";
import { fleetAt, fleetSpeed } from "@/systems/boats.js";
import { besiegeTargets, maxSupplies } from "@/systems/siege.js";
import { canBuildWatchtower, towerOwner, towerSighter } from "@/systems/watchtowers.js";
import { buildingSvg } from "@/ui/buildingArt.js";
import { levelPips, regimentBox } from "@/ui/boxes.js";
import type { AgentKind } from "@/systems/travel.js";
import { generalTitle, statLine, traitEffects } from "@/ui/generalCard.js";
import { isDisloyal } from "@/systems/loyalty.js";
import { escapeHtml } from "@/ui/html.js";
import {
  incomeSummary,
  mercenarySection,
  orderFact,
  siegeStatus,
  unrestWarning,
  type InfoPanelInput,
} from "@/ui/infoPanel.js";

/** Which tab of the bar's middle is showing: an army's regiments, a town's buildings, or the player's scout there. */
export type DockTab = "army" | "town" | "agents";

/** A small panel over the bar, opened by one of its order buttons. */
export type DockPopup = "hire" | "besiege" | "bribe" | null;

/**
 * The tabs the bar's middle offers for a tile: Army for an army or any city
 * (its garrison, empty or out of sight), Town for a city's buildings, Agents
 * for the player's scout or diplomat inside an army or a town. An agent on
 * its own, an empty tile or no selection has no tabs.
 */
export function dockTabs(input: InfoPanelInput, tile: TileId | null): DockTab[] {
  if (!tile) return [];
  const city = cityAt(input.state, tile);
  const tabs: DockTab[] = [];
  if (armyAt(input.state, tile) || city) tabs.push("army");
  if (city) tabs.push("town");
  const agent = input.humanId && (scoutAt(input.state, tile, input.humanId) || diplomatAt(input.state, tile, input.humanId));
  if (tabs.length > 0 && agent) tabs.push("agents");
  return tabs;
}

/**
 * The bar along the bottom of the screen, apart from its End turn corner:
 * what's selected on the left, its regiments or buildings in the middle,
 * and the orders it can take on the right. Every selection keeps the same
 * four order slots; orders that don't apply right now are disabled, and
 * slots with nothing to offer stay empty. A part with nothing in it is left
 * out, so the map shows there; with nothing selected, that's all of it.
 */
export function renderDock(input: InfoPanelInput, tab: DockTab): string {
  const tile = input.tile;
  const tabs = dockTabs(input, tile);
  const shown = tabs.includes(tab) ? tab : tabs[0];
  const scout = input.orderedScout ? input.state.scouts[input.orderedScout] : undefined;
  const diplomat = input.orderedDiplomat ? input.state.diplomats[input.orderedDiplomat] : undefined;
  const city = tile ? cityAt(input.state, tile) : undefined;
  const army = tile ? armyAt(input.state, tile) : undefined;
  const fleet = tile ? fleetAt(input.state, tile) : undefined;

  let selection: string;
  let middle: string;
  let orders: string;
  if (!tile) return ""; // Nothing selected: the map has the room.
  if (scout && (shown === "agents" || tabs.length === 0)) {
    selection = scoutFacts(input, scout);
    middle = tabs.length > 0 || diplomatAt(input.state, tile, scout.owner)
      ? tabbed(input, tabs, "agents", agentSlots(input, tile))
      : "";
    orders = scoutOrders(input, scout);
  } else if (diplomat && (shown === "agents" || tabs.length === 0)) {
    selection = diplomatFacts(input, diplomat);
    middle = tabs.length > 0 || scoutAt(input.state, tile, diplomat.owner)
      ? tabbed(input, tabs, "agents", agentSlots(input, tile))
      : "";
    orders = diplomatOrders(input, diplomat);
  } else if (city) {
    selection = cityFacts(input, city);
    middle = tabbed(input, tabs, shown, shown === "town" ? townSlots(city) : armySlots(input, army, city));
    orders = cityOrders(input, city);
  } else if (army) {
    selection = armyFacts(input, army);
    middle = tabbed(input, tabs, shown, armySlots(input, army, undefined));
    orders = armyOrders(input, army);
  } else if (fleet) {
    selection = fleetFacts(input, fleet);
    middle = fleetSlots(input, fleet);
    orders = "";
  } else {
    selection = tileFacts(input, tile);
    middle = "";
    orders = tileOrders(input, tile);
  }
  return `
    <div class="dock-selection">${selection}</div>
    ${middle ? `<div class="dock-middle">${middle}</div>` : ""}
    ${orders ? `<div class="dock-orders">${orders}</div>` : ""}`;
}

/** The panel an order button opened over the bar: mercenaries for hire, or which city to besiege. */
export function renderDockPopup(input: InfoPanelInput, popup: DockPopup): string {
  const tile = input.tile;
  if (!popup || !tile || !input.playerTurn) return "";
  const close = `<button type="button" class="dock-popup-close" data-close-popup aria-label="Close" title="Close (Esc)">&times;</button>`;
  if (popup === "hire") {
    const body = mercenarySection(input, tile);
    return body ? `${close}${body}` : "";
  }
  const diplomat = input.orderedDiplomat ? input.state.diplomats[input.orderedDiplomat] : undefined;
  if (popup === "bribe") {
    if (!diplomat) return "";
    return `${close}${bribePopup(input, diplomat)}`;
  }
  const army = armyAt(input.state, tile);
  if (!army || army.owner !== input.humanId) return "";
  const targets = besiegeTargets(input.ctx, input.state, army).filter((c) => !c.besiegedBy);
  if (targets.length < 2) return "";
  return `${close}
    <h4 class="queue-title">Besiege which city?</h4>
    <div class="dock-popup-list">${targets.map((c) => `<button type="button" class="action secondary" data-besiege="${c.tile}">${escapeHtml(c.name)}</button>`).join("")}</div>`;
}

// ---- The left: what's selected ---------------------------------------------

/** "Hills near Roma", "Plains" or "Roma": where a tile is, for an army or scout standing on it. */
function placeName(state: GameState, tile: TileId): string {
  const city = cityAt(state, tile);
  if (city) return city.name;
  const terrain = TERRAIN[state.tiles[tile].terrain].name;
  const near = state.cities[state.territory[tile]?.cityId ?? state.regions[tile] ?? ""];
  return near ? `${terrain} near ${near.name}` : terrain;
}

function ownerChip(faction: Faction | undefined, text: string, title = ""): string {
  return `<p class="dock-owner"${title ? ` title="${escapeHtml(title)}"` : ""}><span class="swatch" style="background:${faction?.color ?? "#888888"}"></span>${escapeHtml(text)}</p>`;
}

/** "For hire here: Hoplites, Mamertines (advanced), Tarentine horse (elite)": who a city's land offers, for a tooltip. */
function forHire(city: City): string {
  const troops = troopsOf(city.land).map((t) => (t.tier === 1 ? t.name : `${t.name} (${TIERS[t.tier].name.toLowerCase()})`));
  return `For hire here: ${troops.join(", ")}`;
}

function facts(rows: [string, string][]): string {
  return `<dl class="dock-facts">${rows.map(([dt, dd]) => `<dt>${dt}</dt><dd>${dd}</dd>`).join("")}</dl>`;
}

/** A city: its name, level and owner, and the figures worth a glance. The rest is in the city screen. */
function cityFacts(input: InfoPanelInput, city: City): string {
  const { state } = input;
  const owner = getFaction(state, city.owner);
  const mine = city.owner === input.humanId;
  const rebel = isRebels(city.owner);
  const stats = cityStats(input.ctx, state, city);
  const gold = city.besiegedBy || rebel ? "None" : `+${stats.gold}`;
  const rows: string[] = [
    `<dt>People</dt><dd>${formatNumber(city.population)}</dd>`,
    `<dt>Gold</dt><dd${rebel ? "" : ` title="${escapeHtml(incomeSummary(stats, Boolean(city.besiegedBy)))}"`}>${gold}</dd>`,
    // The bar has room for the band only ("Content"); the percentage and its make-up are in the tooltip.
    mine ? orderFact(input, city).replace(/>\d+% · /, ">") : `<dt>Defense</dt><dd>+${Math.round(cityDefense(city) * 100)}%</dd>`,
    `<dt>Supply</dt><dd>${city.supplies}/${maxSupplies(city)}</dd>`,
    `<dt>Taxes</dt><dd>${rebel ? "—" : TAX_RATES[city.taxRate].name}</dd>`,
  ];
  if (mine) rows.push(`<dt>Defense</dt><dd>+${Math.round(cityDefense(city) * 100)}%</dd>`);
  return `
    <div class="dock-heading"><h2>${escapeHtml(city.name)}</h2><span class="rank">Level ${cityLevel(city)}${city.isCapital ? " · capital" : ""}</span></div>
    ${ownerChip(owner, owner?.name ?? "Unknown", forHire(city))}
    <dl class="dock-facts">${rows.join("")}</dl>
    ${mine ? unrestWarning(input, city) : ""}
    ${siegeStatus(state, city)}`;
}

/** An army outside a city: its general if it has one (portrait, name, traits), where it is, and its strength. */
function armyFacts(input: InfoPanelInput, army: Army): string {
  const { state } = input;
  const owner = getFaction(state, army.owner);
  const mine = army.owner === input.humanId;
  const lead = generalOf(army.regiments)?.general;
  const soldiers = army.regiments.reduce((n, r) => n + r.soldiers, 0);
  const swift = hasTrait(army.regiments, "swift");
  const moves = Math.min(...army.regiments.map((r) => r.movementLeft));
  const fresh = Math.min(...army.regiments.map((r) => freshMovement(r, swift)));
  const upkeep = Math.round(army.regiments.reduce((n, r) => n + regimentUpkeep(r), 0));
  const defense = defenseBonusAt(state, army.tile);
  const rows: [string, string][] = [["Soldiers", formatNumber(soldiers)]];
  if (mine) rows.push(["Moves", `${moves}/${fresh}`], ["Upkeep", `−${formatNumber(upkeep)}`]);
  rows.push(["Defense", defense > 0 ? `+${Math.round(defense * 100)}%` : "None"]);

  const heading = lead
    ? `<div class="dock-general" title="${escapeHtml(traitEffects(lead))}">
        <span class="dock-portrait" style="border-color:${owner?.color ?? "#888888"}">${portraitSvg(lead.name, owner?.culture ?? "roman", owner?.color ?? "#888888")}</span>
        <div class="dock-general-text">
          <h2>${escapeHtml(lead.name)}, ${ageOf(lead, state.turn)}${isDisloyal(lead) ? ` <span class="disloyal" title="Disloyal: he may rebel">&#9888;</span>` : ""}</h2>
          <span class="rank">${escapeHtml(statLine(lead))}</span>
          ${lead.traits.length ? `<span class="rank">${escapeHtml(lead.traits.map((t) => TRAIT_INFO[t].name).join(", "))}</span>` : ""}
          ${ownerChip(owner, placeName(state, army.tile))}
        </div>
      </div>`
    : `<div class="dock-heading"><h2>Army of ${escapeHtml(owner?.shortName ?? "unknown")}</h2></div>${ownerChip(owner, placeName(state, army.tile))}`;
  return `${heading}${facts(rows)}${mine ? armyStatus(input, army) : ""}`;
}

/** One line on the army's march, or what's stopping its ticked regiments, when there's something to say. */
function armyStatus(input: InfoPanelInput, army: Army): string {
  const { state, chosenRegiments } = input;
  let line = "";
  if (army.destination) line = `Marching to ${placeName(state, army.destination)}.`;
  const ticked = army.regiments.filter((r) => chosenRegiments.has(r.id));
  if (army.regiments.every((r) => r.movementLeft <= 0)) line = line || "No moves left this turn.";
  else if (besiegedCity(state, army)) line = "Besieged: can only attack the besiegers.";
  else if (ticked.some((r) => r.pinned)) line = "Held by an enemy's zone of control.";
  const sieges = besiegeTargets(input.ctx, state, army)
    .filter((c) => c.besiegedBy === input.humanId)
    .map((c) => `Besieging ${escapeHtml(c.name)}: ${c.supplies} turn${c.supplies === 1 ? "" : "s"} left.`);
  return [line ? escapeHtml(line) : "", ...sieges].filter(Boolean).map((l) => `<p class="dock-status">${l}</p>`).join("");
}

/** The player's scout: where it is, its moves, sight and upkeep. */
function scoutFacts(input: InfoPanelInput, scout: Scout): string {
  const owner = getFaction(input.state, scout.owner);
  return `
    <div class="dock-heading" title="Right-click a tile to send it there."><h2>Scout</h2></div>
    ${ownerChip(owner, placeName(input.state, scout.tile))}
    ${facts([
      ["Moves", `${scout.movementLeft}/${SCOUT.movement}`],
      ["Sight", String(VISION.scout)],
      ["Upkeep", `−${SCOUT.upkeep}`],
    ])}
    ${travelStatus(input, scout)}`;
}

/** The player's diplomat: where he is, his moves and upkeep, and where the faction whose land he's in stands with you. */
function diplomatFacts(input: InfoPanelInput, diplomat: Diplomat): string {
  const { state } = input;
  const owner = getFaction(state, diplomat.owner);
  const host = getFaction(state, state.territory[diplomat.tile]?.owner ?? "");
  const rows: [string, string][] = [
    ["Moves", `${diplomat.movementLeft}/${DIPLOMAT.movement}`],
    ["Upkeep", `−${DIPLOMAT.upkeep}`],
  ];
  if (host && host.id !== diplomat.owner) rows.push(["In", `${host.shortName}: ${standing(state, diplomat.owner, host.id)}`]);
  return `
    <div class="dock-heading" title="Right-click a tile to send him there. In another faction's land, he can offer it a treaty; next to an army led by a general, a bribe."><h2>Diplomat</h2></div>
    ${ownerChip(owner, placeName(state, diplomat.tile))}
    ${facts(rows)}
    ${travelStatus(input, diplomat)}`;
}

/** Where a scout or diplomat on a journey is going. */
function travelStatus(input: InfoPanelInput, agent: Scout | Diplomat): string {
  return agent.destination ? `<p class="dock-status">Travelling to ${escapeHtml(placeName(input.state, agent.destination))}.</p>` : "";
}

/** Stops a scout's or diplomat's journey: an empty slot unless he's on one. */
function haltButton(input: InfoPanelInput, kind: AgentKind, agent: Scout | Diplomat): string {
  if (!agent.destination) return emptySlots(1);
  return orderButton({ icon: "cancel", label: "Cancel journey", sub: placeName(input.state, agent.destination), attr: `data-halt-agent="${agent.id}" data-agent="${kind}"`, title: input.playerTurn ? `Stop this ${kind}'s journey` : "Not your turn", enabled: input.playerTurn });
}

/** Where two factions stand, in a word or two: "War", "Peace", "Ally", with "trade" if they have a pact. */
export function standing(state: GameState, a: string, b: string): string {
  if (atWar(state, a, b)) return "War";
  const r = relationOf(state, a, b);
  const base = r.alliance ? "Ally" : "Peace";
  return r.trade ? `${base}, trade` : base;
}

/** A fleet: whose, where, its moves, upkeep and the army aboard. */
function fleetFacts(input: InfoPanelInput, fleet: Fleet): string {
  const { state } = input;
  const owner = getFaction(state, fleet.owner);
  const mine = fleet.owner === input.humanId;
  const cargo = fleet.cargo;
  const aboard = cargo ? `${cargo.regiments.length} regiment${cargo.regiments.length === 1 ? "" : "s"}` : "None";
  const rows: [string, string][] = [["Aboard", aboard]];
  const soldiers = cargo ? ` title="${formatNumber(armySoldiers(cargo))} soldiers aboard"` : "";
  if (mine) {
    rows.unshift(["Moves", `${fleet.movementLeft}/${fleetSpeed(fleet.boats)}`]);
    rows.push(["Upkeep", `−${fleet.boats.reduce((n, b) => n + BOAT.upkeep(b.tier), 0)}`]);
  }
  const boarded = mine && cargo?.regiments.some((r) => r.movementLeft <= 0);
  const how = !mine ? "" : cargo ? "Right-click a highlighted shore to land (it takes the army's turn)." : "Right-click a highlighted sea tile to sail. An army boards from the shore next to it.";
  return `
    <div class="dock-heading" title="${escapeHtml(how)}"><h2>Fleet</h2></div>
    ${ownerChip(owner, `${fleet.boats.length} boat${fleet.boats.length === 1 ? "" : "s"}, at sea`)}
    <div${soldiers}>${facts(rows)}</div>
    ${boarded ? `<p class="dock-status">Boarded this turn: it lands next turn.</p>` : ""}`;
}

/** A fleet's boats as boxes in the middle's slots. */
function fleetSlots(input: InfoPanelInput, fleet: Fleet): string {
  const color = getFaction(input.state, fleet.owner)?.color ?? "#888888";
  const boats = fleet.boats.map((b) => `
    <div class="reg-box" title="${escapeHtml(`${BOAT.names[b.tier]}: sails ${BOAT.speed[b.tier]} sea tiles a turn, upkeep ${BOAT.upkeep(b.tier)}.`)}">
      ${boatSvg(color, b.tier)}
      <span class="reg-name">${escapeHtml(BOAT.names[b.tier])}</span>
    </div>`);
  return `
    <div class="dock-tabs" role="tablist"><span class="dock-tab" aria-selected="true">Boats</span></div>
    <div class="dock-slots">${fill(boats, BOAT.maxBoats)}</div>`;
}

/** A tile with no army, city or scout of yours: its terrain, whose land it is, and anything else there. */
function tileFacts(input: InfoPanelInput, tile: TileId): string {
  const { state } = input;
  const terrain = TERRAIN[state.tiles[tile].terrain];
  const claim = state.territory[tile];
  const regionCity = state.cities[claim?.cityId ?? state.regions[tile] ?? ""];
  const owner = regionCity ? getFaction(state, regionCity.owner) : undefined;
  const ownerText = !regionCity || !owner ? "" : claim ? `${owner.name}, ${regionCity.name}` : `Near ${regionCity.name}, not worked`;
  const defense = defenseBonusAt(state, tile);
  const rows: [string, string][] = [["Defense", defense > 0 ? `+${Math.round(defense * 100)}%` : "None"]];
  if (terrain.passable) rows.push(["Move cost", String(enterCost(state, tile))]);
  else rows.push(["Move cost", "Impassable"]);
  const extras: string[] = [];
  if (state.watchtowers[tile]) {
    const towerBy = getFaction(state, towerOwner(state, tile) ?? "");
    const sighter = towerSighter(state, tile);
    const held = sighter && sighter !== towerBy?.id ? `, held by ${getFaction(state, sighter)?.shortName ?? "an enemy"}` : "";
    extras.push(`Watchtower${towerBy ? ` (${towerBy.shortName})` : ""}${held}.`);
  }
  const strangers = Object.values(state.scouts).filter((s) => s.tile === tile && s.owner !== input.humanId);
  if (strangers.length > 0) extras.push(`${strangers.map((s) => `Scout (${getFaction(state, s.owner)?.shortName ?? "enemy"})`).join(", ")}.`);
  const envoys = Object.values(state.diplomats).filter((d) => d.tile === tile && d.owner !== input.humanId);
  if (envoys.length > 0) extras.push(`${envoys.map((d) => `Diplomat (${getFaction(state, d.owner)?.shortName ?? "foreign"})`).join(", ")}.`);
  if (input.ctx.topology.links?.().some(([a, b]) => a === tile || b === tile)) extras.push("Sea crossing.");
  return `
    <div class="dock-heading" title="${escapeHtml(`Supports ${formatNumber(terrain.capacity)} people, ${Math.round(terrain.growth * 1000) / 10}% growth.${terrain.mineable ? " A city's mine earns gold here." : ""}`)}"><h2>${escapeHtml(terrain.name)}</h2></div>
    ${owner ? ownerChip(owner, ownerText, regionCity ? forHire(regionCity) : "") : ""}
    ${facts(rows)}
    ${extras.map((e) => `<p class="dock-status">${escapeHtml(e)}</p>`).join("")}`;
}

// ---- The middle: regiments and buildings ------------------------------------

/**
 * The tabs over the middle's slots (ten for an army's regiments, one per
 * building in Town), with the army's own orders (Merge, Disband, Cancel march)
 * on the right of the tab row.
 */
function tabbed(input: InfoPanelInput, tabs: DockTab[], shown: DockTab, slots: string): string {
  const army = input.tile ? armyAt(input.state, input.tile) : undefined;
  // Empty slots aren't drawn, so the tab says how full the army is.
  const names: Record<DockTab, string> = { army: army ? `Army ${army.regiments.length}/${ARMY_RULES.maxRegiments}` : "Army", town: "Town", agents: "Agents" };
  const tabButton = (id: DockTab) =>
    `<button type="button" role="tab" class="dock-tab" data-bar-tab="${id}" aria-selected="${shown === id}">${names[id]}</button>`;
  return `
    <div class="dock-tabs" role="tablist">${tabs.map(tabButton).join("")}<span class="dock-tab-actions">${tabActions(input, shown)}</span></div>
    <div class="dock-slots${shown === "town" ? " town" : ""}" role="tabpanel"${shown === "town" ? ` style="--slots: ${Math.max(TOWN_COLUMNS, input.tile ? builtIn(cityAt(input.state, input.tile)).length : 0)}"` : ""}>${slots}</div>`;
}

function tabActions(input: InfoPanelInput, shown: DockTab): string {
  const { state, humanId, playerTurn, tile } = input;
  if (!tile) return "";
  const army = armyAt(state, tile);
  const city = cityAt(state, tile);
  if (shown === "town" && city && city.owner === humanId) return underWay(city);
  if (shown !== "army" || !army || army.owner !== humanId || !playerTurn) return "";
  const parts: string[] = [];
  // A field army's march is cancelled from its order slots; a garrison's, here.
  if (city && army.destination) parts.push(`<button type="button" class="bar-action" data-cancel-march="${army.id}">Cancel march</button>`);
  if (canMerge(army)) parts.push(`<button type="button" class="bar-action" data-merge="${army.id}" title="Merge damaged regiments of the same type into fuller ones. Free, and takes no movement.">Merge</button>`);
  parts.push(disbandAction(input, army));
  return parts.join("");
}

/**
 * Disband for the ticked regiments, which asks first: "Disband 2 regiments?
 * 440 go home to Capua." Greyed out, with the reason, where it isn't allowed.
 */
function disbandAction(input: InfoPanelInput, army: Army): string {
  const ids = army.regiments.filter((r) => input.chosenRegiments.has(r.id)).map((r) => r.id);
  if (ids.length === 0) return "";
  const check = canDisband(input.state, input.humanId!, army.id, ids);
  if (!check.ok) return `<button type="button" class="bar-action" disabled title="${escapeHtml(check.reason)}">Disband</button>`;
  const soldiers = army.regiments.filter((r) => input.chosenRegiments.has(r.id)).reduce((sum, r) => sum + r.soldiers, 0);
  const home = disbandCity(input.state, army.tile)?.name ?? "";
  const what = ids.length === 1 ? "1 regiment" : `${ids.length} regiments`;
  if (!input.confirmDisband) {
    return `<button type="button" class="bar-action" data-ask-disband title="Disband the ticked regiments: their upkeep stops and the soldiers go home to ${escapeHtml(home)}. No refund.">Disband</button>`;
  }
  return `<span class="dock-tab-note">Disband ${what}? ${formatNumber(soldiers)} go home to ${escapeHtml(home)}.</span>` +
    `<button type="button" class="bar-action" data-disband="${army.id}">Disband</button>` +
    `<button type="button" class="bar-action" data-keep-army>Keep</button>`;
}

/** "Building Farms: 2 turns" for the first thing in the city's construction queue. */
function underWay(city: City): string {
  const work = city.constructionQueue[0];
  if (!work) return `<span class="dock-tab-note">Construction queue empty</span>`;
  const more = city.constructionQueue.length - 1;
  return `<span class="dock-tab-note">Building ${escapeHtml(BUILDINGS[work.building].levels[work.level - 1].name)}: ${work.turnsLeft} turn${work.turnsLeft === 1 ? "" : "s"}${more ? `, ${more} more queued` : ""}</span>`;
}

function emptySlot(): string {
  return `<div class="dock-slot-empty" aria-hidden="true"></div>`;
}

function fill(cards: string[], size: number): string {
  return cards.join("") + Array.from({ length: Math.max(0, size - cards.length) }, emptySlot).join("");
}

/** The army's regiments in the bar's ten slots. Your own can be clicked to tick or untick them for orders. */
function armySlots(input: InfoPanelInput, army: Army | undefined, city: City | undefined): string {
  const { state, humanId, playerTurn, chosenRegiments, visible } = input;
  if (!army) {
    const hidden = city && city.owner !== humanId && visible && !visible.has(city.tile);
    return hidden ? `<p class="dock-slots-note">Garrison out of sight</p>` : fill([], ARMY_RULES.maxRegiments);
  }
  const mine = army.owner === humanId;
  const canOrder = mine && playerTurn;
  const owner = getFaction(state, army.owner);
  const color = owner?.color ?? "#888888";
  const swift = hasTrait(army.regiments, "swift");
  const cards = army.regiments.map((r) => {
    const full = freshMovement(r, swift);
    const status = !mine ? "" : r.pinned ? "Held" : `${r.movementLeft}/${full}`;
    const specials = describeSpecials(r.unit, r.tier);
    const level = experienceLevel(r.experience);
    const veteran = level > 0 ? `, experience level ${level} of ${MAX_EXPERIENCE_LEVEL}` : "";
    const title = r.general
      ? `${generalTitle({ ...r, general: r.general }, generalOf(army.regiments)?.id === r.id, input.state.turn)}${canOrder ? "\nClick to tick or untick him." : ""}`
      : `${regimentName(owner?.culture ?? "roman", r)}: ${r.soldiers} of ${regimentSize(r.unit)} soldiers${veteran}, ${describeAttackArmor(r.unit, r.tier, level).toLowerCase()}${specials ? `, ${specials.toLowerCase()}` : ""}${mine ? `, ${r.movementLeft} of ${full} movement` : ""}${canOrder ? ". Click to tick or untick it." : ""}`;
    return regimentBox(r, color, owner?.culture ?? "roman", {
      status,
      title,
      attr: canOrder ? `data-regiment="${r.id}"` : "",
      pressed: canOrder ? chosenRegiments.has(r.id) : null,
      dim: mine && r.movementLeft <= 0,
    });
  });
  return fill(cards, ARMY_RULES.maxRegiments);
}

/** The Town tab's narrowest row: with fewer buildings, their cards don't stretch. */
const TOWN_COLUMNS = 8;

function builtIn(city: City | undefined): BuildingType[] {
  return city ? BUILDING_ORDER.filter((b) => city.buildings[b] > 0) : [];
}

/** A card for each building the city has built, at its current level, in a slot each. */
function townSlots(city: City): string {
  return builtIn(city).map((building) => {
    const def = BUILDINGS[building];
    const built = city.buildings[building];
    const level = def.levels[built - 1];
    return `
      <div class="town-card" title="${escapeHtml(`${level.name}: ${def.purpose}`)}">
        ${buildingSvg(building)}
        <span class="town-card-name">${escapeHtml(level.name)}</span>
        ${levelPips(built)}
      </div>`;
  }).join("");
}

/** The player's scout and diplomat on the tile as boxes, in the Agents tab: the ticked one takes the orders. */
function agentSlots(input: InfoPanelInput, tile: TileId): string {
  const cards: string[] = [];
  const scout = input.humanId ? scoutAt(input.state, tile, input.humanId) : undefined;
  const diplomat = input.humanId ? diplomatAt(input.state, tile, input.humanId) : undefined;
  if (scout) cards.push(scoutSlot(input, scout));
  if (diplomat) cards.push(diplomatSlot(input, diplomat));
  return fill(cards, ARMY_RULES.maxRegiments);
}

/** The player's scout as a box: ticked, it takes the orders. */
function scoutSlot(input: InfoPanelInput, scout: Scout): string {
  const color = getFaction(input.state, scout.owner)?.color ?? "#888888";
  const canOrder = input.playerTurn;
  const title = `Scout: sees ${VISION.scout} tiles, goes anywhere, never fights and can't be killed. Upkeep ${SCOUT.upkeep} a turn, ${scout.movementLeft} of ${SCOUT.movement} movement.${canOrder ? " Click to tick or untick it." : ""}`;
  const tag = canOrder ? "button" : "div";
  const picked = input.agentPicked && input.agentKind === "scout";
  const attrs = canOrder ? `type="button" data-pick-scout="${scout.id}" aria-pressed="${picked}"` : "";
  return `
    <${tag} ${attrs} class="reg-box${scout.movementLeft <= 0 ? " dim" : ""}" title="${escapeHtml(title)}">
      ${scoutSvg(color)}
      <span class="reg-count">Scout</span>
      <span class="reg-status">${scout.movementLeft}/${SCOUT.movement}</span>
    </${tag}>`;
}

/** The player's diplomat as a box: ticked, he takes the orders. */
function diplomatSlot(input: InfoPanelInput, diplomat: Diplomat): string {
  const color = getFaction(input.state, diplomat.owner)?.color ?? "#888888";
  const canOrder = input.playerTurn;
  const title = `Diplomat: offers treaties to the faction whose land he stands in. Goes anywhere, never fights and can't be caught. Upkeep ${DIPLOMAT.upkeep} a turn, ${diplomat.movementLeft} of ${DIPLOMAT.movement} movement.${canOrder ? " Click to tick or untick him." : ""}`;
  const tag = canOrder ? "button" : "div";
  const picked = input.agentPicked && input.agentKind === "diplomat";
  const attrs = canOrder ? `type="button" data-pick-diplomat="${diplomat.id}" aria-pressed="${picked}"` : "";
  return `
    <${tag} ${attrs} class="reg-box${diplomat.movementLeft <= 0 ? " dim" : ""}" title="${escapeHtml(title)}">
      ${diplomatSvg(color)}
      <span class="reg-count">Diplomat</span>
      <span class="reg-status">${diplomat.movementLeft}/${DIPLOMAT.movement}</span>
    </${tag}>`;
}

// ---- The right: orders ------------------------------------------------------

/**
 * The orders' pictures, filled shapes in the buildings' colours: wood (w),
 * metal (m), red (a), stone (s), parchment (p) and gold (g).
 */
const ICONS = {
  build: `<path class="w" d="M10 9.5l4 4-8 8L2.5 18z"/><path class="m" d="M9.5 5L14 2.5l7.5 7.5-2 2-1.8-.3-3 3L8 8.2z"/>`,
  recruit: `<path class="a" d="M3 4.5h11v8c0 4-2.6 6.6-5.5 8.5C5.6 19.1 3 16.5 3 12.5z"/><circle class="m" cx="8.5" cy="11" r="2.3"/><path class="w" d="M17.8 9h1.8v12.5h-1.8z"/><path class="m" d="M18.7 1.5l1.9 5-1 3h-1.8l-1-3z"/>`,
  retrain: `<path class="s" d="M2.5 16.5h19l-2 5h-15z"/><path class="m" d="M21.5 2l-1 3.5-9.3 9.5-2.5-2.5L18 3z"/><path class="w" d="M6.2 10.2l1.5-1.5 7.2 7.2-1.5 1.5-2.5-2.5-2.3 2.1-1.8-1.8 2-2.3z"/>`,
  hire: `<path class="w" d="M9 8.5h6c3.2 2.4 5.5 5.3 5.5 8 0 3.6-3.2 5-8.5 5s-8.5-1.4-8.5-5c0-2.7 2.3-5.6 5.5-8z"/><path class="w" d="M7.5 2.5L10 3.8l2-1.3 2 1.3 2.5-1.3-1.5 4H9z"/><path class="a" d="M8 6.3h8v2.2H8z"/><circle class="g" cx="12" cy="15" r="3.6"/>`,
  tower: `<path class="w" d="M8.8 10.5h6.4l1.3 11h-9z"/><path class="s" d="M6 7.8h12v3H6z"/><path class="a" d="M12 1.5l7.5 6.3h-15z"/>`,
  siege: `<path class="a" d="M2 10.5L10 4l8 6.5z"/><path class="w" d="M3 12h14v4H3z"/><path class="m" d="M17 11l5.5 3-5.5 3z"/><circle class="s" cx="6.5" cy="19" r="2.5"/><circle class="s" cx="13.5" cy="19" r="2.5"/>`,
  cancel: `<path class="a" d="M5.5 3L12 9.5 18.5 3 21 5.5 14.5 12l6.5 6.5-2.5 2.5-6.5-6.5L5.5 21 3 18.5 9.5 12 3 5.5z"/>`,
  keep: `<path class="m" d="M4 3h16v9c0 5-4 8-8 10-4-2-8-5-8-10z"/><path class="a" d="M6 5h12v7c0 3.8-3 6.2-6 7.8-3-1.6-6-4-6-7.8z"/>`,
  treaty: `<path class="p" d="M6 4h12v15.5H6z"/><path class="w" d="M4 2.5h16v3H4zM4 18.5h16v3H4z"/><path class="s" d="M8.5 8h7v1.2h-7zM8.5 11h7v1.2h-7z"/><circle class="a" cx="14.8" cy="15" r="2.4"/>`,
};

/** One order slot: an icon, a label and a short line under it. Disabled with the reason as its tooltip. */
function orderButton(opts: { icon: keyof typeof ICONS; label: string; sub: string; attr: string; title: string; enabled: boolean; pressed?: boolean }): string {
  return `
    <button type="button" class="dock-order" ${opts.attr} ${opts.enabled ? "" : "disabled"} ${opts.pressed === undefined ? "" : `aria-pressed="${opts.pressed}"`} title="${escapeHtml(opts.title)}">
      <svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[opts.icon]}</svg>
      <span class="dock-order-text">${escapeHtml(opts.label)}<span class="dock-order-sub">${escapeHtml(opts.sub)}</span></span>
    </button>`;
}

function emptySlots(n: number): string {
  return Array.from({ length: n }, () => `<div class="dock-order-empty" aria-hidden="true"></div>`).join("");
}

/** Why the player can't give this order now, or null if they can. */
function blocked(input: InfoPanelInput, mine: boolean, whose: string): string | null {
  if (!mine) return `Not your ${whose}`;
  if (!input.playerTurn) return "Not your turn";
  return null;
}

/** A city's orders: Build, Recruit and Retrain open the city screen on that tab; Hire opens the mercenaries. */
function cityOrders(input: InfoPanelInput, city: City): string {
  const mine = city.owner === input.humanId;
  const why = blocked(input, mine, "city");
  const army = armyAt(input.state, city.tile);
  const damaged = army?.regiments.filter((r) => r.soldiers < regimentSize(r.unit) && !r.mercenary && !r.general).length ?? 0;
  const territory = territoryOf(input.state, city.tile);
  const canHire = !why && mercenarySection(input, city.tile) !== "";
  return [
    orderButton({ icon: "build", label: "Build", sub: mine ? `Queue ${city.constructionQueue.length}/${CONSTRUCTION_QUEUE_SIZE}` : "", attr: `data-city-tab="construction"`, title: why ?? "Open the city screen on Construction", enabled: !why }),
    orderButton({ icon: "recruit", label: "Recruit", sub: mine ? `Queue ${city.recruitQueue.length}/${ARMY_RULES.recruitQueueSize}` : "", attr: `data-city-tab="recruitment"`, title: why ?? "Open the city screen on Recruitment", enabled: !why }),
    orderButton({ icon: "retrain", label: "Retrain", sub: mine ? (damaged ? `${damaged} damaged` : "All at full") : "", attr: `data-city-tab="retraining"`, title: why ?? "Open the city screen on Retraining", enabled: !why }),
    orderButton({ icon: "hire", label: "Hire", sub: mine && territory ? `${formatNumber(territory.mercenarySupply)} nearby` : "", attr: `data-dock-popup="hire"`, title: why ?? (canHire ? "Hire mercenaries from around here" : "No mercenaries to hire here"), enabled: canHire }),
  ].join("");
}

/** An army's orders outside a city: Hire, Watchtower, Besiege and Cancel march, disabled when they don't apply. */
function armyOrders(input: InfoPanelInput, army: Army): string {
  const { state, humanId } = input;
  const mine = army.owner === humanId;
  const why = blocked(input, mine, "army");
  const territory = territoryOf(state, army.tile);
  const canHire = !why && mercenarySection(input, army.tile) !== "";
  const targets = mine ? besiegeTargets(input.ctx, state, army).filter((c) => !c.besiegedBy) : [];
  const besiege =
    why ? { attr: "", title: why, enabled: false, sub: "" }
    : targets.length === 0 ? { attr: "", title: "No enemy city next to this army", enabled: false, sub: "No city next" }
    : targets.length === 1 ? { attr: `data-besiege="${targets[0].tile}"`, title: `Besiege ${targets[0].name}`, enabled: true, sub: targets[0].name }
    : { attr: `data-dock-popup="besiege"`, title: "Choose a city to besiege", enabled: true, sub: `${targets.length} cities` };
  return [
    orderButton({ icon: "hire", label: "Hire", sub: mine && territory ? `${formatNumber(territory.mercenarySupply)} nearby` : "", attr: `data-dock-popup="hire"`, title: why ?? (canHire ? "Hire mercenaries from around here" : "No mercenaries to hire here"), enabled: canHire }),
    watchtowerButton(input, army.tile, why),
    orderButton({ icon: "siege", label: "Besiege", sub: besiege.sub, attr: besiege.attr, title: besiege.title, enabled: besiege.enabled }),
    orderButton({ icon: "cancel", label: "Cancel march", sub: !why ? (army.destination ? placeName(state, army.destination) : "Not marching") : "", attr: army.destination ? `data-cancel-march="${army.id}"` : "", title: why ?? (army.destination ? "Stop this army's march" : "This army has no march order"), enabled: !why && Boolean(army.destination) }),
  ].join("");
}

/** Build a watchtower on this tile: enabled on the player's own land with no city, if they can afford it. */
function watchtowerButton(input: InfoPanelInput, tile: TileId, why: string | null): string {
  const { state, humanId } = input;
  if (state.watchtowers[tile]) {
    return orderButton({ icon: "tower", label: "Watchtower", sub: "Built", attr: "", title: "There's a watchtower here already", enabled: false });
  }
  const own = humanId !== null && towerOwner(state, tile) === humanId && !cityAt(state, tile);
  const check = humanId && own ? canBuildWatchtower(state, humanId, tile) : null;
  const reason = why ?? (!own ? "Only on your own land, away from cities" : check && !check.ok ? check.reason : null);
  return orderButton({
    icon: "tower",
    label: "Watchtower",
    sub: `${formatNumber(WATCHTOWER.cost)} gold`,
    attr: `data-watchtower="${tile}"`,
    title: reason ?? `Build a watchtower here: sees ${VISION.watchtower} tiles around it, for good. Taken with the city.`,
    enabled: reason === null,
  });
}

/** A scout's one order, Dismiss, which asks first: a dismissed scout is gone for good, with no refund. */
function scoutOrders(input: InfoPanelInput, scout: Scout): string {
  if (!input.playerTurn) return orderButton({ icon: "cancel", label: "Dismiss", sub: "No refund", attr: "", title: "Not your turn", enabled: false }) + emptySlots(3);
  if (input.confirmDismiss) {
    return (
      orderButton({ icon: "cancel", label: "Dismiss", sub: "For good", attr: `data-dismiss-scout="${scout.id}"`, title: "Dismiss this scout for good. No refund.", enabled: true, pressed: true }) +
      orderButton({ icon: "keep", label: "Keep", sub: "Keep it", attr: "data-keep-scout", title: "Keep the scout", enabled: true }) +
      emptySlots(2)
    );
  }
  return (
    orderButton({ icon: "cancel", label: "Dismiss", sub: "No refund", attr: "data-ask-dismiss", title: `Send this scout home for good, ending its ${SCOUT.upkeep} gold upkeep. No refund.`, enabled: true }) +
    haltButton(input, "scout", scout) +
    emptySlots(2)
  );
}

/**
 * A diplomat's orders: offer peace, an alliance or a trade pact to the
 * faction whose land he stands in (each disabled with the reason when it
 * can't be offered), and Dismiss, which asks first.
 */
function diplomatOrders(input: InfoPanelInput, diplomat: Diplomat): string {
  const { state } = input;
  if (input.confirmDismiss && input.playerTurn) {
    return (
      orderButton({ icon: "cancel", label: "Dismiss", sub: "For good", attr: `data-dismiss-diplomat="${diplomat.id}"`, title: "Dismiss this diplomat for good. No refund.", enabled: true, pressed: true }) +
      orderButton({ icon: "keep", label: "Keep", sub: "Keep him", attr: "data-keep-scout", title: "Keep the diplomat", enabled: true }) +
      emptySlots(2)
    );
  }
  const host = state.territory[diplomat.tile]?.owner;
  const hostName = host && host !== diplomat.owner ? getFaction(state, host)?.shortName ?? "" : "";
  const treatyWhy = !input.playerTurn ? "Not your turn" : !hostName ? "Stand in another faction's land to offer it a treaty." : null;
  const treaty = orderButton({ icon: "treaty", label: "Treaty", sub: hostName || "In their land", attr: `data-open-treaty="${diplomat.id}"`, title: treatyWhy ?? `Offer ${hostName} peace, an alliance or a trade pact`, enabled: treatyWhy === null });
  const armies = bribable(input, diplomat);
  const bribeWhy = !input.playerTurn ? "Not your turn" : armies.length === 0 ? "Stand next to another faction's army led by a general to offer him gold." : null;
  const bribeButton = orderButton({ icon: "hire", label: "Bribe", sub: armies.length > 0 ? `${armies.length} nearby` : "A general", attr: `data-dock-popup="bribe"`, title: bribeWhy ?? "Offer a general gold to bring his army over to you", enabled: bribeWhy === null });
  const dismiss = orderButton({ icon: "cancel", label: "Dismiss", sub: "No refund", attr: "data-ask-dismiss", title: `Send this diplomat home for good, ending his ${DIPLOMAT.upkeep} gold upkeep. No refund.`, enabled: input.playerTurn });
  return treaty + bribeButton + dismiss + haltButton(input, "diplomat", diplomat);
}

/** Other factions' armies led by a general on or next to the diplomat's tile: the ones he could offer gold. */
function bribable(input: InfoPanelInput, diplomat: Diplomat): Army[] {
  const { state, ctx } = input;
  const near = new Set([diplomat.tile, ...ctx.topology.neighbors(diplomat.tile)]);
  return Object.values(state.armies)
    .filter((a) => near.has(a.tile) && a.owner !== diplomat.owner && !isRebels(a.owner) && a.regiments.some((r) => r.general))
    .sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** The armies the player's diplomat could bribe: each with its general, price and chance, or why not. */
function bribePopup(input: InfoPanelInput, diplomat: Diplomat): string {
  const { state, ctx } = input;
  const armies = bribable(input, diplomat);
  if (armies.length === 0) return "";
  const buttons = armies.map((army) => {
    const general = generalOf(army.regiments)!.general!;
    const owner = getFaction(state, army.owner)?.shortName ?? "";
    const chance = Math.round(bribeChance(army) * 100);
    const check = canBribe(ctx, state, diplomat.owner, diplomat.id, army.id);
    const why = !check.ok ? check.reason : chance === 0 ? `${general.name} is loyal (Loyalty ${BRIBE.loyalAt} or more): he always refuses.` : null;
    const title = why ?? `${general.name} (Loyalty ${general.loyalty}) takes the gold ${chance}% of the time, and his army of ${army.regiments.length} comes over to you. The gold is paid only if he takes it; your diplomat is used up either way.`;
    return `<button type="button" class="action secondary" data-bribe="${army.id}" data-diplomat="${diplomat.id}" ${why ? "disabled" : ""} title="${escapeHtml(title)}">${escapeHtml(general.name)} (${escapeHtml(owner)}): ${formatNumber(bribePrice(army))} gold, ${chance}%</button>`;
  });
  return `<h4 class="queue-title">Bribe which general?</h4><div class="dock-popup-list">${buttons.join("")}</div>`;
}

/** An empty tile's one order: a watchtower, offered only where the player could build one. */
function tileOrders(input: InfoPanelInput, tile: TileId): string {
  const { state, humanId } = input;
  const offer = humanId !== null && towerOwner(state, tile) === humanId && !cityAt(state, tile) && !state.watchtowers[tile];
  return offer ? watchtowerButton(input, tile, blocked(input, true, "tile")) + emptySlots(3) : "";
}

