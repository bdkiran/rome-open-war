/** Formatting shared by the map and the UI. */
import { COMBAT } from "@/data/combat.js";
import { UNITS, unitStats, type Tier, type UnitStats, type UnitType } from "@/data/units.js";
import type { IncomeBreakdown } from "@/systems/cities.js";

/** Turn 1 -> "218 BC". The arithmetic lives in core, so log text can use it too. */
export { formatYear } from "@/core/calendar.js";

/** 12345 -> "12,345" */
export function formatNumber(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

/** Short form for tight spaces: 950 -> "950", 5400 -> "5.4k", 12345 -> "12k", 1250000 -> "1.3M". */
export function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${trim(n / 1_000_000)}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  if (n >= 1000) return `${trim(n / 1000)}k`;
  return String(Math.round(n));
}

/** 0.0234 -> "2.3%" */
export function formatPercent(rate: number): string {
  return `${(rate * 100).toFixed(1)}%`;
}

function trim(n: number): string {
  return n.toFixed(1).replace(/\.0$/, "");
}

/** A stat as shown to the player: at most one decimal, e.g. 30, 39, 48. */
function stat(n: number): string {
  return String(Math.round(n * 10) / 10);
}

/** A unit's bonuses against particular units, e.g. [["spearmen", 30]]. */
function bonuses(s: UnitStats): [UnitType, number][] {
  return (Object.entries(s.bonusAgainst) as [UnitType, number][]).filter(([, n]) => n > 0);
}

/**
 * A unit's missiles: "Ranged 60" for troops that shoot in every volley,
 * "Javelins 35" (with "(1 volley)" in full) for those that throw fewer.
 */
function missiles(s: UnitStats, value: string, full: boolean): string {
  if (s.volleys >= COMBAT.volleys) return `Ranged ${value}`;
  return full ? `Javelins ${value} (${s.volleys} volley${s.volleys === 1 ? "" : "s"})` : `Javelins ${value}`;
}

/** "Attack 30 · Armor 30" for a unit at a tier. */
export function describeAttackArmor(unit: UnitType, tier: Tier, level = 0): string {
  const s = unitStats(unit, tier, level);
  return `Attack ${stat(s.attack)} · Armor ${stat(s.armor)}`;
}

/** A unit's special abilities at a tier, e.g. "Anti-cavalry +60", or "" if it has none. */
export function describeSpecials(unit: UnitType, tier: Tier): string {
  const s = unitStats(unit, tier);
  return [
    s.ranged > 0 ? missiles(s, stat(s.ranged), true) : "",
    s.charge > 0 ? `Charge +${stat(s.charge)}` : "",
    s.antiCavalry > 0 ? `Anti-cavalry +${stat(s.antiCavalry)}` : "",
    ...bonuses(s).map(([u, n]) => `+${stat(n)} against ${UNITS[u].name.toLowerCase()}`),
    s.arrowsTaken < 1 ? `Shields: missiles ×${stat(s.arrowsTaken)}` : "",
  ].filter(Boolean).join(" · ");
}

/** The same, short and in whole numbers, for a unit card: ["Atk 39 · Arm 39", "Anti-cav +78"]. */
export function describeStatsShort(unit: UnitType, tier: Tier): [string, string] {
  const s = unitStats(unit, tier);
  const n = (x: number) => Math.round(x);
  const special = s.ranged > 0 ? missiles(s, String(n(s.ranged)), false)
    : s.charge > 0 ? `Charge +${n(s.charge)}`
    : s.antiCavalry > 0 ? `Anti-cav +${n(s.antiCavalry)}`
    : bonuses(s).length > 0 ? bonuses(s).map(([u, b]) => `+${n(b)} vs ${UNITS[u].name.toLowerCase()}`).join(" · ")
    : "No specials";
  return [`Atk ${n(s.attack)} · Arm ${n(s.armor)}`, special];
}

/** A multiplier as shown to the player: ×1.5, ×1.15, ×2. */
export function formatMultiplier(n: number): string {
  return `×${Number.isInteger(n) ? n : n.toFixed(2).replace(/0$/, "")}`;
}

/**
 * How a city's gold is reached, e.g. "5 base + 20 people + 2 fishing,
 * 12 trade ×2 market, ×1.5 high taxes = 77". `taxName` names the rate.
 */
export function describeIncome(i: IncomeBreakdown, taxName: string): string {
  const x = formatMultiplier;
  const sources = [`${i.base} base`, `${i.people} people`, ...(i.mine ? [`${i.mine} mine`] : []), ...(i.farms ? [`${i.farms} farms`] : []), ...(i.port ? [`${i.port} fishing`] : [])];
  const parts = [sources.join(" + ")];
  if (i.trade) parts.push(`${i.trade} trade${i.tradeMarket !== 1 ? ` ${x(i.tradeMarket)} market` : ""}`);
  if (i.taxes !== 1) parts.push(`${x(i.taxes)} ${taxName}`);
  if (i.order !== 1) parts.push(`${x(i.order)} order`);
  return `${parts.join(", ")} = ${i.total}`;
}
