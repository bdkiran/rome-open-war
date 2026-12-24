import type { GameContext } from "@/core/context.js";
import { armyAt, armySoldiers, citiesOf, type City, type FactionId, type GameState } from "@/core/state.js";
import { BUILDING_ORDER, BUILDINGS } from "@/data/buildings.js";
import { BOAT } from "@/data/boats.js";
import { ORDER_BAND_NAMES, orderBand } from "@/data/order.js";
import { unitName } from "@/data/cultures.js";
import { UNITS } from "@/data/units.js";
import { formatNumber } from "@/render/format.js";
import { buildingAvailable, cityLevel } from "@/systems/buildings.js";
import { cityStats } from "@/systems/cities.js";
import { cityOrder } from "@/systems/order.js";
import { cityCulture } from "@/systems/recruitment.js";
import { escapeHtml, signed } from "@/ui/html.js";

/** The Cities tab's columns, each of which it can be sorted by. */
export type CityColumn = "name" | "level" | "people" | "growth" | "order" | "gold" | "building" | "training" | "garrison";

/** What the Cities tab is sorted by, and which way. */
export interface CitySort {
  column: CityColumn;
  descending: boolean;
}

/** Idle cities first: the ones that need the player. */
export const DEFAULT_CITY_SORT: CitySort = { column: "building", descending: false };

const COLUMNS: { id: CityColumn; label: string; title: string }[] = [
  { id: "name", label: "City", title: "Sort by name" },
  { id: "level", label: "Lvl", title: "City level" },
  { id: "people", label: "People", title: "Population" },
  { id: "growth", label: "Growth", title: "People gained or lost each turn" },
  { id: "order", label: "Order", title: "Public order" },
  { id: "gold", label: "Gold", title: "Gold each turn" },
  { id: "building", label: "Building", title: "What's being built, idle cities first" },
  { id: "training", label: "Training", title: "The next order in the recruitment queue" },
  { id: "garrison", label: "Garrison", title: "Soldiers in the city" },
];

/** A click on a column's heading: the other way if it's already sorted by it, otherwise names and queues upwards, numbers downwards. */
export function nextCitySort(now: CitySort, column: CityColumn): CitySort {
  if (now.column === column) return { column, descending: !now.descending };
  return { column, descending: column !== "name" && column !== "building" && column !== "training" };
}

/** One city's row: what each cell shows, and what it sorts by. */
interface Row {
  city: City;
  key: Record<CityColumn, number | string>;
  cells: Record<Exclude<CityColumn, "name">, { text: string; className?: string; title?: string }>;
}

/** Whether a city could be building something and isn't. One with nothing left to build, or under siege, isn't idle. */
export function isIdle(state: GameState, city: City): boolean {
  return city.constructionQueue.length === 0 && !city.besiegedBy && BUILDING_ORDER.some((b) => buildingAvailable(state, city.id, b));
}

function rowOf(ctx: GameContext, state: GameState, city: City): Row {
  const stats = cityStats(ctx, state, city);
  const order = cityOrder(ctx, state, city).total;
  const band = orderBand(order);
  const growth = city.besiegedBy ? 0 : stats.growth;
  const gold = city.besiegedBy ? 0 : stats.gold;
  const army = armyAt(state, city.tile);
  const garrison = army && army.owner === city.owner ? armySoldiers(army) : 0;
  const idle = isIdle(state, city);

  const work = city.constructionQueue[0];
  const building = work
    ? { text: `${BUILDINGS[work.building].levels[work.level - 1].name}, ${work.turnsLeft}t`, title: `${city.constructionQueue.length} queued` }
    : idle ? { text: "Idle", className: "idle" }
    : city.besiegedBy ? { text: "Besieged", className: "war" }
    : { text: "—", title: "Nothing left to build at this level" };

  const next = city.recruitQueue[0];
  const training = !next ? "—"
    : next.kind === "train" ? unitName(cityCulture(state, city), next.unit, next.tier)
    : next.kind === "retrain" ? `Retrain ${UNITS[next.unit].name.toLowerCase()}`
    : next.kind === "boat" ? BOAT.names[next.tier]
    : next.kind === "scout" ? "Scout" : "Diplomat";
  const more = city.recruitQueue.length > 1 ? ` +${city.recruitQueue.length - 1}` : "";

  return {
    city,
    key: {
      name: city.name,
      level: cityLevel(city),
      people: city.population,
      growth,
      order,
      gold,
      building: idle ? 0 : work ? 1 + work.turnsLeft : 1000,
      training: next ? training : "￿",
      garrison,
    },
    cells: {
      level: { text: String(cityLevel(city)) },
      people: { text: formatNumber(city.population) },
      growth: { text: signed(growth), className: growth < 0 ? "war" : undefined },
      order: { text: `${order}%`, className: `order-${band}`, title: ORDER_BAND_NAMES[band] },
      gold: { text: `+${gold}`, className: "gold" },
      building: { ...building, className: `words ${building.className ?? ""}` },
      training: { text: `${training}${more}`, className: "words" },
      garrison: { text: garrison > 0 ? formatNumber(garrison) : "None", className: garrison > 0 ? undefined : "war" },
    },
  };
}

/** The Overview's Cities tab: one row for each of the player's cities. A heading sorts by its column; a row opens its city. */
export function citiesTable(ctx: GameContext, state: GameState, factionId: FactionId, sort: CitySort): string {
  const rows = citiesOf(state, factionId).map((city) => rowOf(ctx, state, city));
  if (rows.length === 0) return `<p class="muted">No cities.</p>`;
  const compare = (a: number | string, b: number | string) => (typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b)));
  const way = sort.descending ? -1 : 1;
  rows.sort((a, b) => way * compare(a.key[sort.column], b.key[sort.column]) || a.city.name.localeCompare(b.city.name));

  const head = COLUMNS.map(({ id, label, title }) => {
    const sorted = sort.column === id;
    const words = id === "building" || id === "training" ? ` class="words"` : "";
    return `<th scope="col"${words}${sorted ? ` aria-sort="${sort.descending ? "descending" : "ascending"}"` : ""}><button type="button" class="sort" data-sort-cities="${id}" title="${title}">${label}</button></th>`;
  }).join("");
  const body = rows.map(({ city, cells }) => `
      <tr data-open-city="${city.id}">
        <th scope="row"><button type="button" class="row-link">${escapeHtml(city.name)}${city.isCapital ? ` <span class="you">capital</span>` : ""}</button></th>
        ${COLUMNS.slice(1).map(({ id }) => {
          const cell = cells[id as Exclude<CityColumn, "name">];
          return `<td${cell.className ? ` class="${cell.className.trim()}"` : ""}${cell.title ? ` title="${escapeHtml(cell.title)}"` : ""}>${escapeHtml(cell.text)}</td>`;
        }).join("")}
      </tr>`).join("");
  return `
    <table class="faction-table cities-table" aria-label="Your cities">
      <thead><tr>${head}</tr></thead>
      <tbody>${body}</tbody>
    </table>`;
}
