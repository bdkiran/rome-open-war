import type { City, GameState } from "@/core/state.js";
import { BOAT } from "@/data/boats.js";
import { BUILDING_EFFECTS, LEVEL_POPULATION_LIMIT, type BuildingType } from "@/data/buildings.js";
import { inRoster, unitName, type Culture } from "@/data/cultures.js";
import { TRADE } from "@/data/trade.js";
import { LINE_UNITS, UNITS, type Tier } from "@/data/units.js";
import { formatMultiplier, formatNumber } from "@/render/format.js";
import { mineableTiles, plainsTiles, tradeRoutes } from "@/systems/cities.js";

/**
 * What a building's next level adds to the city, in a few words for the
 * construction list: "+15 defense", "Principes". Gold is before taxes and the
 * market, and counts only what this level adds; the tooltip has the totals.
 */
export function buildingGain(state: GameState, city: City, culture: Culture, building: BuildingType, level: number): string {
  const step = (table: readonly number[]) => table[level] - table[level - 1];
  const percent = (n: number) => `+${Math.round(n * 100)}%`;
  const gold = (n: number) => (Math.round(n) > 0 ? `+${Math.round(n)} gold` : "");
  const list = (parts: string[]) => parts.filter(Boolean).join(", ");

  switch (building) {
    case "government": {
      const limit = LEVEL_POPULATION_LIMIT[level as 1 | 2 | 3];
      return Number.isFinite(limit) ? `Level ${level}, ${formatNumber(limit)} people` : `Level ${level}, no limit on people`;
    }
    case "barracks":
    case "archeryRange":
    case "stables": {
      const tier = level as Tier;
      const units = LINE_UNITS.filter((u) => UNITS[u].building === building && inRoster(culture, u, tier));
      return units.map((u) => unitName(culture, u, tier)).join(", ") || "No new units";
    }
    case "walls":
      return `${percent(step(BUILDING_EFFECTS.wallsDefense))} defense`;
    case "temple":
      return `+${step(BUILDING_EFFECTS.templeOrder)} order`;
    case "market":
      return `Trade ${formatMultiplier(1 + TRADE.marketTrade[level])}`;
    case "farms":
      return list([`${percent(step(BUILDING_EFFECTS.farmsGrowth))} growth`, gold(plainsTiles(state, city.id) * step(BUILDING_EFFECTS.farmsGoldPerPlainsTile))]);
    case "mine":
      return gold(mineableTiles(state, city.id) * step(BUILDING_EFFECTS.mineGoldPerTile)) || "No gold";
    case "port":
      return list([BOAT.names[level as Tier], gold(tradeAdded(state, city, "port", level))]);
    case "roads":
      return list(["Faster marches", gold(tradeAdded(state, city, "roads", level))]);
  }
}

/** The trade gold one more level of roads or port would add, before taxes and the market. */
function tradeAdded(state: GameState, city: City, building: "roads" | "port", level: number): number {
  const by = building === "roads" ? "land" : "sea";
  const at = (n: number) =>
    tradeRoutes(state, { ...city, buildings: { ...city.buildings, [building]: n } })
      .filter((r) => r.by === by)
      .reduce((sum, r) => sum + r.gold, 0);
  return at(level) - at(level - 1);
}
