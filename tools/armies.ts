/**
 * Army balance report: whole armies of mixed regiments fought against each
 * other, to find what's really worth training. The units report
 * (tools/units.ts) compares units one against one; this one samples the
 * space of armies (1–10 regiments of any mix), since there are far too many
 * to fight every pair, and asks what wins.
 *
 *   npm run armies                         # full stacks: 10 regiments a side, gold ignored
 *   npm run armies -- --gold 1500          # equal gold: each army spends up to 1,500
 *   npm run armies -- --tier 2 --terrain forest --seed 3
 *
 * Options: --armies N (the field, default 300), --opponents N (each army's
 * sample of the field, default 30), --battles N (dice per side, default 6),
 * --tier 1|2|3 (militia always basic), --terrain plains|forest|city, --seed N,
 * --stances (each side fights in the stance the AI would use most: stanceShares;
 * otherwise both are Steady).
 *
 * 1. Each unit's worth: a logistic fit of every battle in the field on the
 *    regiments each side had, per regiment and per 100 gold. With --gold,
 *    each random army has its own budget, within BUDGET_SPREAD of it, and
 *    stops buying at the first regiment it can't afford: topping up with
 *    whatever still fits would make militia the filler of every army, and
 *    credit them with the strength of the troops beside them.
 * 2. Pure armies: each unit alone, against the field and against each other.
 * 3. The best armies a search finds: from random armies, swapping one
 *    regiment at a time while the army wins more against the field. A best
 *    army made of one or two units is a dominant strategy. These spend the
 *    exact budget; each also shows its win share without its militia, to
 *    tell militia worth having from gold left over.
 */
import { createRng, type Rng } from "@/core/rng.js";
import { COMBAT } from "@/data/combat.js";
import { TERRAIN } from "@/data/terrain.js";
import { ARMY_RULES, TIERS, UNIT_TYPES, UNITS, type Tier, type UnitType } from "@/data/units.js";
import { trainingCost } from "@/systems/armies.js";
import { STANCES } from "@/data/combat.js";
import { resolveBattle, stanceShares, type Battlefield, type Troops } from "@/systems/combat.js";

const args = process.argv.slice(2);
const option = (name: string): string | undefined => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : undefined;
};
const number = (name: string, fallback: number) => Number(option(name) ?? fallback);

const GOLD = option("gold") === undefined ? null : Number(option("gold"));
const ARMIES = number("armies", 300);
const OPPONENTS = number("opponents", 30);
const BATTLES = number("battles", 6);
const TIER = number("tier", 1) as Tier;
const STANCES_ON = args.includes("--stances");
const SEED = number("seed", 1);
const MAX = ARMY_RULES.maxRegiments;
/** With --gold, each random army's budget is drawn evenly within this share of it. */
const BUDGET_SPREAD = 0.25;
const FIELDS: Record<string, Battlefield> = {
  plains: { defenseBonus: TERRAIN.plains.defenseBonus, openGround: TERRAIN.plains.openGround },
  forest: { defenseBonus: TERRAIN.forest.defenseBonus, openGround: TERRAIN.forest.openGround },
  city: { defenseBonus: COMBAT.cityDefenseBonus, openGround: false },
};
const TERRAIN_NAME = option("terrain") ?? "plains";
const FIELD = FIELDS[TERRAIN_NAME];
if (!FIELD) throw new Error(`--terrain must be one of ${Object.keys(FIELDS).join(", ")}`);

/** An army: how many regiments of each unit, in UNIT_TYPES order. */
type Army = number[];

const tierOf = (unit: UnitType): Tier => (UNITS[unit].building === null ? 1 : TIER);
/** Gold to train one full regiment of a unit at the chosen tier. */
const regimentGold = (unit: UnitType) => trainingCost(unit, UNITS[unit].regimentSize, tierOf(unit)).gold;
const goldOf = (army: Army) => army.reduce((sum, n, i) => sum + n * regimentGold(UNIT_TYPES[i]), 0);
const regimentsOf = (army: Army) => army.reduce((sum, n) => sum + n, 0);
/** Whether an army is within the stack limit and the budget (GOLD unless given; none without --gold). */
const fits = (army: Army, budget = GOLD) => regimentsOf(army) <= MAX && (budget === null || goldOf(army) <= budget);

/** Full regiments of each unit in the army. */
function troopsOf(army: Army): Troops[] {
  return army.flatMap((n, i) => {
    const unit = UNIT_TYPES[i];
    return Array.from({ length: n }, () => ({ unit, soldiers: UNITS[unit].regimentSize, tier: tierOf(unit) }));
  });
}

/** "4 Spearmen, 3 Archers, 3 Militia", largest first. */
function describe(army: Army): string {
  return army
    .map((n, i) => [n, UNITS[UNIT_TYPES[i]].name] as const)
    .filter(([n]) => n > 0)
    .sort((a, b) => b[0] - a[0])
    .map(([n, name]) => `${n} ${name}`)
    .join(", ");
}

/**
 * Adds regiments by the given weights until the army is full: 10 regiments,
 * or (with a budget) until no unit it still wants fits in the gold left; or,
 * with `stopAtMiss`, at the first regiment that doesn't fit.
 */
function fill(army: Army, weights: number[], rng: Rng, budget = GOLD, stopAtMiss = false): Army {
  const out = [...army];
  const wanted = weights.map((w) => w);
  while (regimentsOf(out) < MAX) {
    const total = wanted.reduce((sum, w) => sum + w, 0);
    if (total <= 0) break;
    let pick = rng.next() * total;
    let i = 0;
    while (pick >= wanted[i] && i < wanted.length - 1) pick -= wanted[i++];
    out[i]++;
    if (!fits(out, budget)) {
      out[i]--;
      if (stopAtMiss) break;
      wanted[i] = 0;
    }
  }
  return out;
}

/**
 * A random army: skewed weights, so the field holds near-pure armies as well
 * as even mixes. With --gold, its own budget, and it stops at the first
 * regiment it can't afford, leaving the rest unspent.
 */
function randomArmy(rng: Rng): Army {
  const weights = UNIT_TYPES.map(() => rng.next() ** 3);
  const budget = GOLD === null ? null : Math.round(GOLD * (1 - BUDGET_SPREAD + 2 * BUDGET_SPREAD * rng.next()));
  return fill(UNIT_TYPES.map(() => 0), weights, rng, budget, GOLD !== null);
}

/** The army made of one unit only: 10 regiments, or as many as the budget buys. */
function pureArmy(unit: number): Army {
  return fill(UNIT_TYPES.map(() => 0), UNIT_TYPES.map((_, i) => (i === unit ? 1 : 0)), createRng(0));
}

/**
 * The first army's share of wins against the second, attacking and
 * defending BATTLES times each, so neither side has the defender's edge.
 */
function share(a: Army, b: Army, rng: Rng, battles = BATTLES): number {
  const ta = troopsOf(a);
  const tb = troopsOf(b);
  const abField = fieldFor(ta, tb);
  const baField = fieldFor(tb, ta);
  let wins = 0;
  for (let i = 0; i < battles; i++) {
    if (resolveBattle(ta, tb, abField, rng).attackerWins) wins++;
    if (!resolveBattle(tb, ta, baField, rng).attackerWins) wins++;
  }
  return wins / (2 * battles);
}

/** The battlefield with each side's stance: what the AI would use most with --stances, otherwise Steady. */
function fieldFor(attackers: Troops[], defenders: Troops[]): Battlefield {
  if (!STANCES_ON || attackers.length === 0 || defenders.length === 0) return FIELD;
  const likeliest = (side: "attacker" | "defender") => {
    const shares = stanceShares(attackers, defenders, FIELD, side);
    return STANCES.reduce((most, stance) => (shares[stance] > shares[most] ? stance : most));
  };
  return {
    ...FIELD,
    attackerStance: likeliest("attacker"),
    defenderStance: likeliest("defender"),
  };
}

/** An army's average share of wins against a list of opponents. */
function against(army: Army, opponents: readonly Army[], rng: Rng, battles = BATTLES): number {
  return opponents.reduce((sum, o) => sum + share(army, o, rng, battles), 0) / opponents.length;
}

/**
 * Logistic fit: P(first wins) = 1 / (1 + e^−(w · (a − b))), by Newton's
 * method with a little ridge, on each battle's share of wins. w[u] is what
 * one regiment of u is worth, in log-odds.
 */
function fitWorth(samples: { diff: number[]; y: number }[]): number[] {
  const k = UNIT_TYPES.length;
  const w = new Array(k).fill(0);
  for (let iter = 0; iter < 30; iter++) {
    const grad = new Array(k).fill(0);
    const hess = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j ? 1e-3 : 0)));
    for (const { diff, y } of samples) {
      const z = diff.reduce((sum, d, i) => sum + d * w[i], 0);
      const p = 1 / (1 + Math.exp(-z));
      for (let i = 0; i < k; i++) {
        grad[i] += (p - y) * diff[i];
        for (let j = 0; j < k; j++) hess[i][j] += p * (1 - p) * diff[i] * diff[j];
      }
    }
    const step = solve(hess, grad);
    for (let i = 0; i < k; i++) w[i] -= step[i];
  }
  return w;
}

/** Solves m · x = v by Gaussian elimination (m is small and positive definite). */
function solve(m: number[][], v: number[]): number[] {
  const n = v.length;
  const a = m.map((row, i) => [...row, v[i]]);
  for (let c = 0; c < n; c++) {
    let pivot = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[pivot][c])) pivot = r;
    [a[c], a[pivot]] = [a[pivot], a[c]];
    for (let r = 0; r < n; r++) {
      if (r === c || a[c][c] === 0) continue;
      const f = a[r][c] / a[c][c];
      for (let j = c; j <= n; j++) a[r][j] -= f * a[c][j];
    }
  }
  return a.map((row, i) => (row[i] === 0 ? 0 : row[n] / row[i]));
}

/** Armies one swap away: one regiment of one unit traded for another (refilled with a budget), at most `limit`, picked at random. */
function neighbours(army: Army, rng: Rng, limit: number): Army[] {
  const out: Army[] = [];
  for (let from = 0; from < army.length; from++) {
    if (army[from] === 0) continue;
    for (let to = 0; to < army.length; to++) {
      if (to === from) continue;
      const next = [...army];
      next[from]--;
      next[to]++;
      if (!fits(next)) continue;
      // With a budget, gold freed by a cheaper swap buys more of the new unit if it fits.
      out.push(GOLD === null ? next : fill(next, UNIT_TYPES.map((_, i) => (i === to ? 1 : 0)), rng));
    }
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.slice(0, limit);
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const row = (label: string, cells: (string | number)[], width = 28) => console.log(`  ${label.padEnd(width)}${cells.map((c) => String(c).padStart(12)).join("")}`);

// ---- The field ------------------------------------------------------------

const started = performance.now();
const rng = createRng(SEED);
const field: Army[] = Array.from({ length: ARMIES }, () => randomArmy(rng));
const samples: { diff: number[]; y: number }[] = [];
const scores = field.map((army) => {
  let total = 0;
  for (let k = 0; k < OPPONENTS; k++) {
    const other = field[Math.floor(rng.next() * field.length)];
    const y = share(army, other, rng);
    // Full stacks all hold 10 regiments, so only worth over militia can be measured:
    // leaving militia out of the fit makes every other unit's worth relative to it.
    samples.push({ diff: army.map((n, i) => (GOLD === null && UNIT_TYPES[i] === "militia" ? 0 : n - other[i])), y });
    total += y;
  }
  return total / OPPONENTS;
});

const setting = GOLD === null
  ? `full stacks of ${MAX} regiments, gold ignored`
  : `about ${GOLD} gold a side (each random army ±${Math.round(BUDGET_SPREAD * 100)}%, the search exactly), at most ${MAX} regiments`;
console.log(`Army balance report: ${setting}; ${TIERS[TIER].name.toLowerCase()} tier (militia basic), ${TERRAIN_NAME}${STANCES_ON ? "; stances as the AI picks them" : ""}`);
console.log(`Field of ${ARMIES} random armies, each against ${OPPONENTS} others, ${BATTLES} battles a side (${samples.length * 2 * BATTLES} battles)\n`);

// ---- 1. Each unit's worth -----------------------------------------------

const worth = fitWorth(samples);
const militia = worth[UNIT_TYPES.indexOf("militia")];
console.log(`1) What a regiment is worth in battle (fitted on every battle in the field${GOLD === null ? "; full stacks, so over a militia regiment" : ""})`);
row("", UNIT_TYPES.map((u) => UNITS[u].name));
row(GOLD === null ? "Log-odds over militia" : "Log-odds a regiment", worth.map((w) => w.toFixed(2)));
if (GOLD !== null) row("...as militia regiments", worth.map((w) => (militia > 0 ? (w / militia).toFixed(2) : "-")));
row("Gold a regiment", UNIT_TYPES.map(regimentGold));
if (GOLD !== null) row("Log-odds per 100 gold", worth.map((w, i) => ((w / regimentGold(UNIT_TYPES[i])) * 100).toFixed(2)));
const used = UNIT_TYPES.map((_, i) => field.reduce((sum, a) => sum + a[i], 0) / field.reduce((sum, a) => sum + regimentsOf(a), 0));
row("Share of the field", used.map(pct));

// ---- 2. Pure armies ------------------------------------------------------

const judges = Array.from({ length: 60 }, () => field[Math.floor(rng.next() * field.length)]);
const pure = UNIT_TYPES.map((_, i) => pureArmy(i));
console.log(`\n2) Pure armies: one unit only (${GOLD === null ? MAX : `as many as ${GOLD} gold buys, at most ${MAX}`})`);
row("", UNIT_TYPES.map((u) => UNITS[u].name));
row("Regiments", pure.map(regimentsOf));
row("Win share against the field", pure.map((a) => pct(against(a, judges, rng))));
console.log("  Against each other (rows against columns, attacking and defending):");
for (let i = 0; i < pure.length; i++) row(`  ${UNITS[UNIT_TYPES[i]].name}`, pure.map((b) => pct(share(pure[i], b, rng, 25))));

// ---- 3. The best armies a search finds ---------------------------------

// The search's size: kept small so the report runs in about a minute.
const RESTARTS = 4;
const STEPS = 15;
const NEIGHBOURS = 12;
const SEARCH_OPPONENTS = 25;
const SEARCH_BATTLES = 3;
const SEARCH_BATTLES_NOTE = `${SEARCH_OPPONENTS} opponents, ${SEARCH_BATTLES} battles a side`;
const searchJudges = Array.from({ length: SEARCH_OPPONENTS }, () => field[Math.floor(rng.next() * field.length)]);
const fresh = Array.from({ length: 80 }, () => randomArmy(rng));
console.log(`\n3) The best armies a search finds (swapping one regiment at a time, judged against ${SEARCH_BATTLES_NOTE}; checked against 80 fresh armies)`);
// Starts within the exact budget: the field's best that fits, then random armies that spend it.
const exactArmy = () => fill(UNIT_TYPES.map(() => 0), UNIT_TYPES.map(() => rng.next() ** 3), rng);
const bestFitting = [...field.keys()].filter((i) => fits(field[i])).sort((a, b) => scores[b] - scores[a])[0];
const starts = [bestFitting === undefined ? exactArmy() : field[bestFitting], ...Array.from({ length: RESTARTS - 1 }, exactArmy)];
const found: { army: Army; score: number }[] = [];
for (const start of starts) {
  let army = start;
  let score = against(army, searchJudges, rng, SEARCH_BATTLES);
  for (let step = 0; step < STEPS; step++) {
    let best: { army: Army; score: number } | null = null;
    for (const next of neighbours(army, rng, NEIGHBOURS)) {
      const s = against(next, searchJudges, rng, SEARCH_BATTLES);
      if (!best || s > best.score) best = { army: next, score: s };
    }
    if (!best || best.score <= score) break;
    ({ army, score } = best);
  }
  found.push({ army, score: against(army, fresh, rng) });
}
const MILITIA = UNIT_TYPES.indexOf("militia");
for (const { army, score } of found.sort((a, b) => b.score - a.score)) {
  const kinds = army.filter((n) => n > 0).length;
  const withoutMilitia = army.map((n, i) => (i === MILITIA ? 0 : n));
  const note = army[MILITIA] > 0 && regimentsOf(withoutMilitia) > 0 ? `; without its militia ${pct(against(withoutMilitia, fresh, rng))}` : "";
  console.log(`  ${pct(score).padStart(4)} against fresh armies, ${goldOf(army)} gold, ${kinds} unit${kinds === 1 ? "" : "s"}: ${describe(army)}${note}`);
}
const top = [...field.keys()].sort((a, b) => scores[b] - scores[a]).slice(0, 5);
console.log("  Best five of the random field, for comparison:");
for (const i of top) console.log(`  ${pct(scores[i]).padStart(4)} against the field, ${goldOf(field[i])} gold: ${describe(field[i])}`);

console.log(`\n(${((performance.now() - started) / 1000).toFixed(1)}s)`);
