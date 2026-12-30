import { everyArmy, getFaction, type Army, type Faction, type GameState, type General, type Regiment } from "@/core/state.js";
import { regimentName, unitName, plainUnitName, type Culture } from "@/data/cultures.js";
import { experienceLevel, MAX_EXPERIENCE_LEVEL } from "@/data/experience.js";
import { GENERALS, TRAIT_INFO, type GeneralStat } from "@/data/generals.js";
import { LANDS, type Land } from "@/data/lands.js";
import { morale, regimentSize, UNITS, unitStats, type Tier, type UnitType } from "@/data/units.js";
import { figureSvg } from "@/render/figures.js";
import { formatNumber, formatStat } from "@/render/format.js";
import { portraitSvg } from "@/render/portraits.js";
import { mercenaryCost } from "@/systems/armies.js";
import { canDisband, disbandCity, regimentCost, regimentUpkeep, upkeepFor } from "@/systems/armies.js";
import { ageOf, freshMovement, hasTrait } from "@/systems/generals.js";
import { isDisloyal } from "@/systems/loyalty.js";
import { statEffects } from "@/ui/generalCard.js";
import { escapeHtml } from "@/ui/html.js";

export interface DetailPanelElements {
  root: HTMLElement;
  title: HTMLElement;
  body: HTMLElement;
}

/** Whether the player can give orders now, and whether Disband was clicked once and waits to be confirmed. */
export interface DetailOrders {
  canOrder: boolean;
  confirming: boolean;
}

/** The mark on a card that opens a regiment's details (his general's, on a bodyguard). */
export function regimentDetail(id: string): string {
  return `data-detail="regiment:${escapeHtml(id)}"`;
}

/** The mark on a card that opens the details of troops to train, or, with a land, to hire. */
export function troopDetail(unit: UnitType, tier: Tier, land?: Land): string {
  return `data-detail="troop:${unit}:${tier}:${land ?? ""}"`;
}

/**
 * Shows what a card's `data-detail` mark names: a general, a regiment, or
 * troops to train or hire as `viewer` would get them. False if it's gone.
 * `state` is what the player sees.
 */
export function showDetailPanel(el: DetailPanelElements, state: GameState, detail: string, viewer: Faction | undefined, orders: DetailOrders): boolean {
  const [kind, ...rest] = detail.split(":");
  let shown: { title: string; body: string } | null = null;
  if (kind === "regiment") {
    const id = rest.join(":");
    const army = everyArmy(state).find((a) => a.regiments.some((r) => r.id === id));
    const regiment = army?.regiments.find((r) => r.id === id);
    if (army && regiment) shown = regiment.general ? generalDetail(state, army, regiment, regiment.general, viewer) : regimentDetails(state, army, regiment, viewer, orders);
  } else if (kind === "troop" && viewer) {
    shown = troopDetails(rest[0] as UnitType, Number(rest[1]) as Tier, (rest[2] || undefined) as Land | undefined, viewer);
  }
  if (!shown) return false;
  el.title.textContent = shown.title;
  el.body.innerHTML = shown.body;
  el.root.hidden = false;
  return true;
}

export function hideDetailPanel(el: DetailPanelElements): void {
  el.root.hidden = true;
  el.body.innerHTML = "";
}

/** A general: his portrait, his three stats in pips, his traits, and his bodyguard. */
function generalDetail(state: GameState, army: Army, r: Regiment, general: General, viewer: Faction | undefined): { title: string; body: string } {
  const side = getFaction(state, army.owner);
  const color = side?.color ?? "#888888";
  const [command, authority, loyalty] = statEffects(general);
  const stat = (name: string, key: GeneralStat, title: string, warn = false) =>
    `<div class="detail-stat${warn ? " warn" : ""}" title="${escapeHtml(title)}"><dt>${name}</dt><dd>${pips(general[key], GENERALS.statCap)}<span>${general[key]}</span></dd></div>`;
  const wounded = (general.wounds ?? 0) > 0;
  const traits = [
    ...(wounded ? [`<li class="warn"><strong>Wounded</strong><span>Struck down again, he dies.</span></li>`] : []),
    ...general.traits.map((t) => `<li><strong>${TRAIT_INFO[t].name}</strong><span>${escapeHtml(TRAIT_INFO[t].effect)}</span></li>`),
  ];
  return {
    title: general.name,
    body: `
      <div class="detail-top">
        <span class="detail-portrait" style="border-color:${color}">${portraitSvg(general.name, side?.culture ?? "roman", color)}</span>
        <div>
          <p class="detail-kind">${escapeHtml(side?.name ?? "")}, aged ${ageOf(general, state.turn)}</p>
          <dl class="detail-stats">
            ${stat("Command", "command", command)}
            ${stat("Authority", "authority", authority)}
            ${stat("Loyalty", "loyalty", loyalty, isDisloyal(general))}
          </dl>
          ${rows([
            ["Victories", String(general.deeds?.wins ?? 0)],
            ["Bodyguard", `${r.soldiers} / ${GENERALS.bodyguardSize}`],
            ...(army.owner === viewer?.id ? [["Moves", movesOf(army, r)], ["Upkeep", formatStat(regimentUpkeep(r))]] as Row[] : []),
          ])}
        </div>
      </div>
      ${traits.length ? `<h3>Traits</h3><ul class="detail-traits">${traits.join("")}</ul>` : ""}`,
  };
}

/** A regiment in an army: its figure and its stats as it stands, experience included. */
function regimentDetails(state: GameState, army: Army, r: Regiment, viewer: Faction | undefined, orders: DetailOrders): { title: string; body: string } {
  const side = getFaction(state, army.owner);
  const culture = side?.culture ?? "roman";
  const mine = army.owner === viewer?.id;
  const level = experienceLevel(r.experience);
  const title = regimentName(culture, r);
  return {
    title,
    body: unitBody(r.unit, r.tier, side?.color ?? "#888888", r.mercenary ?? culture, [
      ["Soldiers", `${r.soldiers} / ${regimentSize(r.unit)}`],
      ["Experience", pips(level, MAX_EXPERIENCE_LEVEL), true],
      ...statRows(r.unit, r.tier, level),
      ["Moves", mine ? movesOf(army, r) : String(UNITS[r.unit].movement)],
      ["Upkeep", formatStat(regimentUpkeep(r))],
    ], title, r.mercenary) + (mine && orders.canOrder ? disbandAction(state, army, r, orders.confirming) : ""),
  };
}

/**
 * Disband, which asks first: "104 go home to Roma." Greyed out, with the
 * reason, where it isn't allowed; missing aboard a fleet.
 */
function disbandAction(state: GameState, army: Army, r: Regiment, confirming: boolean): string {
  if (!state.armies[army.id]) return "";
  const check = canDisband(state, army.owner, army.id, [r.id]);
  if (!check.ok) return `<div class="modal-actions detail-actions"><button type="button" class="secondary" disabled title="${escapeHtml(check.reason)}">Disband</button></div>`;
  const home = escapeHtml(disbandCity(state, army.tile)?.name ?? "");
  const card = `regiment:${escapeHtml(r.id)}`;
  if (!confirming) {
    return `<div class="modal-actions detail-actions"><button type="button" class="secondary" data-ask-disband="${card}" title="Its upkeep stops and the soldiers go home to ${home}. No refund.">Disband</button></div>`;
  }
  return `
    <div class="modal-actions detail-actions">
      <span>${formatNumber(r.soldiers)} go home to ${home}.</span>
      <button type="button" data-disband="${escapeHtml(r.id)}" data-army="${escapeHtml(army.id)}">Disband</button>
      <button type="button" class="secondary" data-keep-regiment="${card}">Keep</button>
    </div>`;
}

/** Troops to train in one of the player's cities, or to hire from a land. */
function troopDetails(unit: UnitType, tier: Tier, land: Land | undefined, viewer: Faction): { title: string; body: string } {
  const size = regimentSize(unit);
  const title = land ? LANDS[land].troops[tier].name : unitName(viewer.culture, unit, tier);
  return {
    title,
    body: unitBody(unit, tier, viewer.color, land ?? viewer.culture, [
      ["Soldiers", String(size)],
      ...statRows(unit, tier, 0),
      ["Moves", String(UNITS[unit].movement)],
      ["Cost", formatNumber(land ? mercenaryCost(unit, tier) : regimentCost(unit, tier).gold)],
      ["Upkeep", formatStat(upkeepFor(unit, size, tier, land !== undefined))],
    ], title, land),
  };
}

/** A unit's figure beside its rows, under what kind of troops they are (unless that's all they're called). */
function unitBody(unit: UnitType, tier: Tier, color: string, look: Culture | Land, facts: Row[], name: string, land?: Land): string {
  const kind = `${plainUnitName(unit, tier)}${land ? `, mercenaries from ${LANDS[land].name}` : ""}`;
  return `
    <div class="detail-top">
      <span class="detail-figure">${figureSvg(unit, color, tier, look)}</span>
      <div>
        ${kind === name ? "" : `<p class="detail-kind">${escapeHtml(kind)}</p>`}
        ${rows(facts)}
      </div>
    </div>`;
}

/** A label and its value; the value is HTML when the third part is true. */
type Row = [label: string, value: string, html?: boolean];

function rows(facts: Row[]): string {
  return `<dl class="detail-rows">${facts.map(([label, value, html]) => `<div><dt>${label}</dt><dd>${html ? value : escapeHtml(value)}</dd></div>`).join("")}</dl>`;
}

/** A unit's battle stats, only the ones it has. */
function statRows(unit: UnitType, tier: Tier, level: number): Row[] {
  const s = unitStats(unit, tier, level);
  const percent = (share: number) => `${Math.round(share * 100)}%`;
  const all: (Row | null)[] = [
    ["Attack", formatStat(s.attack)],
    s.charge > 0 ? ["Charge", `+${formatStat(s.charge)}`] : null,
    s.bonusVsMounted > 0 ? ["Against mounted", `+${formatStat(s.bonusVsMounted)}`] : null,
    s.bonusVsInfantry > 0 ? ["Against infantry", `+${formatStat(s.bonusVsInfantry)}`] : null,
    s.armorPiercing > 0 ? ["Armor-piercing", percent(s.armorPiercing)] : null,
    s.missiles > 0 ? ["Missiles", formatStat(s.missiles)] : null,
    s.missiles > 0 ? ["Range", String(s.range)] : null,
    ["Armor", formatStat(s.armor)],
    s.shield > 0 ? ["Missiles blocked", percent(s.shield)] : null,
    ["Morale", percent(morale(unit, tier))],
  ];
  return all.filter((row): row is Row => row !== null);
}

/** A regiment's moves left of a full turn's. */
function movesOf(army: Army, r: Regiment): string {
  return `${r.movementLeft} / ${freshMovement(r, hasTrait(army.regiments, "swift"))}`;
}

/** `value` of `max` as a row of pips, filled up to it. */
function pips(value: number, max: number): string {
  const row = Array.from({ length: max }, (_, i) => `<span class="${i < value ? "on" : ""}"></span>`).join("");
  return `<span class="detail-pips" role="img" aria-label="${value} of ${max}">${row}</span>`;
}
