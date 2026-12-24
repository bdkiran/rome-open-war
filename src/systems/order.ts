/**
 * Public order (numbers in data/order.ts). A city's order is a percentage
 * worked out fresh from its situation whenever it's needed: its taxes, its
 * garrison against its size, whether it's the capital, how recently it was
 * conquered or cowed, its last harvest, its capital's fall, a siege, its distance from the capital,
 * squalor (outgrowing its level) and its temple. Nothing
 * drifts and nothing is stored but the riot count. Under the Unrest line it
 * costs gold and growth (systems/cities.ts) and stops training
 * (systems/recruitment.ts). A city that ends its owner's turn there is
 * warned, riots at the next, and revolts at the one after.
 */
import type { GameContext } from "@/core/context.js";
import { createRng } from "@/core/rng.js";
import { addLog, armyAt, citiesOf, getFaction, type City, type CityId, type FactionId, type GameState } from "@/core/state.js";
import type { TaxRate } from "@/data/economy.js";
import { BUILDING_EFFECTS } from "@/data/buildings.js";
import { EVENTS } from "@/data/events.js";
import { ORDER } from "@/data/order.js";
import { REBELS } from "@/data/rebels.js";
import { placeNewArmy } from "@/systems/armies.js";
import { captureCity, eliminateIfDefeated } from "@/systems/cities.js";
import { battlefieldAt, resolveBattle } from "@/systems/combat.js";
import { reportFallen, woundGenerals } from "@/systems/generals.js";
import { rebelMilitia, rebelRegiments } from "@/systems/rebels.js";
import { isKeyCity } from "@/systems/victory.js";
import { authorityOrder } from "@/systems/generals.js";
import { triumphOrder } from "@/systems/loyalty.js";

/** What makes up a city's order, cause by cause. */
export interface OrderBreakdown {
  base: number;
  taxes: number;
  capital: number;
  /** The conquest malus, fading since the city was taken. */
  conquered: number;
  /** The bonus for a revolt put down, fading since. */
  cowed: number;
  /** The last event's mark: a good (+) or poor (−) harvest (systems/events.ts), or a general's card (systems/generalEvents.ts), fading since. */
  event: number;
  siege: number;
  /** Tiles from its owner's capital. */
  tilesFromCapital: number;
  distance: number;
  /** Soldiers in the army standing in the city, their share of its people (0.058 for 5.8%), and the points they're worth. */
  soldiers: number;
  soldierShare: number;
  garrison: number;
  /** Squalor: the city has outgrown its level (−). */
  squalor: number;
  /** The city's temple (+). */
  temples: number;
  /** The Authority of the best general in its garrison (+; none when the garrison is assumed away). */
  general: number;
  /** A triumph lately held by its faction (+, fading). */
  triumph: number;
  /** Its faction's capital lately fell (−, fading). */
  capitalFell: number;
  /** Every cause added up, before rounding and the 0 to 100 limits. */
  sum: number;
  /** The sum rounded, kept within 0 to 100: the city's order. */
  total: number;
}

/** What the order would be with another tax rate or garrison, for the AI and the UI to weigh. */
export interface OrderAssumptions {
  taxRate?: TaxRate;
  soldiers?: number;
}

/** Soldiers of the city's owner standing in the city. */
export function garrisonSoldiers(state: GameState, city: City): number {
  const army = armyAt(state, city.tile);
  return army && army.owner === city.owner ? army.regiments.reduce((sum, r) => sum + r.soldiers, 0) : 0;
}

/** Points of order a garrison of so many soldiers is worth in a city of so many people. */
export function garrisonOrder(soldiers: number, population: number): number {
  return population > 0 ? (ORDER.garrisonPerPercent * 100 * soldiers) / population : 0;
}

/** What's left of the conquest malus this turn: it fades evenly over ORDER.conquestFadeTurns. */
export function conquestMalus(state: GameState, city: City): number {
  return fading(state, city.conqueredOn, ORDER.conquered, ORDER.conquestFadeTurns);
}

/** What's left of the malus every city of a faction suffers when its capital falls: it fades evenly over ORDER.capitalFell.fadeTurns. */
export function capitalFellMalus(state: GameState, factionId: FactionId): number {
  const since = getFaction(state, factionId)?.capitalFellOn;
  return fading(state, since ?? null, ORDER.capitalFell.points, ORDER.capitalFell.fadeTurns);
}

/** What's left of the bonus for a revolt put down: it fades evenly over ORDER.cowed.fadeTurns. */
export function cowedBonus(state: GameState, city: City): number {
  return fading(state, city.cowedOn, ORDER.cowed.points, ORDER.cowed.fadeTurns);
}

/** What's left of the last event's mark on order (a harvest or a general's card): it fades evenly over EVENTS.harvest.fadeTurns. */
export function eventOrder(state: GameState, city: City): number {
  return city.eventOrder ? fading(state, city.eventOrder.turn, city.eventOrder.points, EVENTS.harvest.fadeTurns) : 0;
}

/** So many points from turn `since`, fading evenly to nothing over `turns` turns. */
function fading(state: GameState, since: number | null, points: number, turns: number): number {
  if (since === null) return 0;
  const left = Math.max(0, 1 - (state.turn - since) / turns);
  return left > 0 ? points * left : 0;
}

/** The malus for lying so many tiles from the capital. */
export function distanceMalus(tiles: number): number {
  const { free, tilesPerPoint, max } = ORDER.distance;
  const points = Math.floor(Math.max(0, tiles - free) / tilesPerPoint);
  return points > 0 ? Math.max(max, -points) : 0;
}

/**
 * The squalor malus for a city of this level and size: nothing until it has
 * ORDER.squalor.start people, then growing evenly to its worst at `worstAt`.
 */
export function squalorMalus(level: number, population: number): number {
  const share = squalorShare(level, population);
  return share === 0 ? 0 : ORDER.squalor.worst[level] * share;
}

/** How far into squalor a city of this level and size is: 0 until it starts, 1 at its worst. */
export function squalorShare(level: number, population: number): number {
  const { start, worstAt } = ORDER.squalor;
  return Math.min(1, Math.max(0, (population - start[level]) / (worstAt[level] - start[level])));
}

/** The order a city's temple gives. */
export function templeOrder(city: City): number {
  return BUILDING_EFFECTS.templeOrder[city.buildings.temple];
}

/** A city's public order now, and why. */
export function cityOrder(ctx: GameContext, state: GameState, city: City, assume: OrderAssumptions = {}): OrderBreakdown {
  const capital = citiesOf(state, city.owner).find((c) => c.isCapital);
  const tilesFromCapital = capital ? ctx.topology.distance(city.tile, capital.tile) : 0;
  const soldiers = assume.soldiers ?? garrisonSoldiers(state, city);
  const parts = {
    base: ORDER.base,
    taxes: ORDER.taxes[assume.taxRate ?? city.taxRate],
    capital: city.isCapital ? ORDER.capital : 0,
    conquered: conquestMalus(state, city),
    cowed: cowedBonus(state, city),
    event: eventOrder(state, city),
    siege: city.besiegedBy ? ORDER.siege : 0,
    distance: city.isCapital ? 0 : distanceMalus(tilesFromCapital),
    garrison: garrisonOrder(soldiers, city.population),
    squalor: squalorMalus(city.buildings.government, city.population),
    temples: templeOrder(city),
    general: assume.soldiers === 0 ? 0 : authorityOrder(state, city.tile, city.owner),
    triumph: triumphOrder(state, city.owner),
    capitalFell: capitalFellMalus(state, city.owner),
  };
  // One sum of every part, so a cause added above can't be left out of the total.
  const sum = Object.values(parts).reduce((a, b) => a + b, 0);
  return {
    ...parts,
    tilesFromCapital,
    soldiers,
    soldierShare: city.population > 0 ? soldiers / city.population : 0,
    sum,
    total: Math.round(Math.max(0, Math.min(100, sum))),
  };
}

/** Whether a city's order is under the Unrest line now. */
export function inUnrest(ctx: GameContext, state: GameState, city: City): boolean {
  return cityOrder(ctx, state, city).total < ORDER.bands.unrest;
}

/**
 * What a city in Unrest faces at the end of this turn, if its order stays
 * under the line: "riot" (it was warned last turn) or "revolt" (it rioted
 * last turn). Null if it's out of Unrest or has only just sunk into it.
 */
export function unrestThreat(ctx: GameContext, state: GameState, city: City): "riot" | "revolt" | null {
  if (city.unrestTurns === 0 || !inUnrest(ctx, state, city)) return null;
  return city.unrestTurns >= ORDER.riotAfter ? "revolt" : city.unrestTurns === ORDER.riotAfter - 1 ? "riot" : null;
}

/**
 * Soldiers a city needs standing in it for its order to reach `wanted` (on
 * `taxRate`, its own by default): 0 if it gets there without any.
 */
export function soldiersForOrder(ctx: GameContext, state: GameState, city: City, wanted: number, taxRate?: TaxRate): number {
  const without = cityOrder(ctx, state, city, { taxRate, soldiers: 0 });
  const short = wanted - without.total;
  if (short <= 0) return 0;
  return Math.ceil((short * city.population) / (ORDER.garrisonPerPercent * 100));
}

/** A city's order now, and with another of its owner's cities as the capital. */
export interface CapitalMoveEffect {
  city: City;
  now: number;
  moved: number;
}

/**
 * What making `cityId` the capital would do to the order of each of its
 * owner's cities. For the AI's choice and the Make capital tooltip.
 */
export function capitalMoveEffect(ctx: GameContext, state: GameState, factionId: FactionId, cityId: CityId): CapitalMoveEffect[] {
  const own = citiesOf(state, factionId);
  const cities = { ...state.cities };
  for (const city of own) cities[city.id] = { ...city, isCapital: city.id === cityId };
  const moved: GameState = { ...state, cities };
  return own.map((city) => ({
    city,
    now: cityOrder(ctx, state, city).total,
    moved: cityOrder(ctx, moved, moved.cities[city.id]).total,
  }));
}

/**
 * End-of-turn order for one faction. Each settled city that ends the turn in
 * Unrest adds one to its count (`City.unrestTurns`): the first time its owner
 * is warned, the second it riots, the third it revolts. Ending the turn at or
 * above the line clears the count.
 */
export function processOrder(ctx: GameContext, state: GameState, factionId: FactionId): GameState {
  let next = state;
  for (const { id } of citiesOf(state, factionId)) {
    const city = next.cities[id];
    if (city.unsettled || city.owner !== factionId) continue;
    if (!inUnrest(ctx, next, city)) {
      if (city.unrestTurns !== 0) next = { ...next, cities: { ...next.cities, [id]: { ...city, unrestTurns: 0 } } };
      continue;
    }
    const unrestTurns = city.unrestTurns + 1;
    if (unrestTurns > ORDER.riotAfter) {
      next = revolt(next, city);
      continue;
    }
    next = { ...next, cities: { ...next.cities, [id]: { ...city, unrestTurns } } };
    if (unrestTurns === ORDER.riotAfter) next = riot(next, next.cities[id]);
    else next = addLog(next, `${city.name} will riot next turn.`, { kind: "city", factions: [factionId] });
  }
  return next;
}

/**
 * A riot. The city keeps its owner, but loses ORDER.riot.people of its people
 * and ORDER.riot.soldiers of each garrison regiment's soldiers, and each
 * general in the garrison may fall (rolled from the game's RNG). The city
 * revolts if it ends its owner's next turn in Unrest too.
 */
export function riot(state: GameState, city: City): GameState {
  const owner = city.owner;
  const peopleLost = Math.min(Math.round(city.population * ORDER.riot.people), city.population - 1);
  let next: GameState = { ...state, cities: { ...state.cities, [city.id]: { ...city, population: city.population - peopleLost } } };
  let soldiersLost = 0;
  const garrison = armyAt(next, city.tile);
  if (garrison && garrison.owner === owner) {
    const rng = createRng(next.rngState);
    const kept = garrison.regiments
      .filter((r) => !r.general || rng.next() >= ORDER.riot.generalFalls)
      .map((r) => {
        const lost = Math.round(r.soldiers * ORDER.riot.soldiers);
        soldiersLost += lost;
        return { ...r, soldiers: r.soldiers - lost };
      })
      .filter((r) => r.soldiers > 0);
    const armies = { ...next.armies };
    if (kept.length > 0) armies[garrison.id] = { ...garrison, regiments: kept };
    else delete armies[garrison.id];
    next = reportFallen({ ...next, armies, rngState: rng.state }, garrison.regiments, `in the riot at ${city.name}`, [owner]);
  }
  const losses = [peopleLost > 0 ? `${peopleLost.toLocaleString("en-US")} people` : "", soldiersLost > 0 ? `${soldiersLost.toLocaleString("en-US")} soldiers` : ""]
    .filter(Boolean)
    .join(" and ");
  return addLog(next, `${city.name} is rioting: it revolts next turn.${losses ? ` ${losses} lost.` : ""}`, {
    kind: "city",
    factions: [owner],
  });
}

/**
 * The people rise. Rebel militia attack the garrison, which keeps the city's
 * defense bonus. If it holds, the rebels who fell are gone from the city, the
 * riot count starts over and the city is cowed (ORDER.cowed). If it's beaten (or there's none),
 * it's destroyed, and the city goes over to the rebels (data/rebels.ts), with
 * the surviving rebels as its garrison: its owner has to take it back.
 */
export function revolt(state: GameState, city: City): GameState {
  const owner = city.owner;
  const ownerName = getFaction(state, owner)?.shortName ?? "Unknown";
  let next = state;
  const raised = rebelMilitia(next, rebelRegiments(city.population));
  next = raised.state;
  let rebels = raised.regiments;
  const garrison = armyAt(next, city.tile);

  if (garrison && garrison.owner === owner) {
    const rng = createRng(next.rngState);
    // The garrison has nowhere to flee in its own city: it fights to the last.
    const field = { ...battlefieldAt(next, city.tile), escapes: { attackers: rebels.map(() => true), defenders: garrison.regiments.map(() => false) } };
    const result = resolveBattle(rebels, garrison.regiments, field, rng);
    next = { ...next, rngState: rng.state };
    if (!result.attackerWins) {
      const kept = garrison.regiments.map((r, i) => ({ ...r, soldiers: result.defenderSoldiers[i] })).filter((r) => r.soldiers > 0);
      const armies = { ...next.armies };
      if (kept.length > 0) armies[garrison.id] = { ...garrison, regiments: kept };
      else delete armies[garrison.id];
      const fallen = Math.min(result.attackerLosses, city.population - 1);
      next = woundGenerals({ ...next, armies }, garrison.regiments.filter((_, i) => result.defenderWounded[i]), `at ${city.name}`, [owner]);
      next = {
        ...next,
        cities: {
          ...next.cities,
          [city.id]: { ...city, unrestTurns: 0, cowedOn: next.turn, population: city.population - fallen },
        },
      };
      return addLog(next, `${city.name} revolted against ${ownerName}. The garrison put it down.`, {
        kind: "city",
        factions: [owner],
        chronicle: true,
      });
    }
    // Beaten in its own city, the garrison fights to the death.
    rebels = rebels.map((r, i) => ({ ...r, soldiers: result.attackerSoldiers[i] })).filter((r) => r.soldiers > 0);
    const armies = { ...next.armies };
    delete armies[garrison.id];
    next = reportFallen({ ...next, armies }, garrison.regiments, `at ${city.name}`, [owner]);
  }

  // The rebels hold the city: it's settled (they choose no fate), and its
  // revolt turn (conqueredOn) counts the turns to their next militia.
  next = captureCity(next, city.id, REBELS.id);
  next = { ...next, cities: { ...next.cities, [city.id]: { ...next.cities[city.id], unsettled: false } } };
  if (rebels.length > 0) next = placeNewArmy(next, REBELS.id, city.tile, rebels);
  next = addLog(next, `${city.name} revolted against ${ownerName} and declared for no one.`, {
    kind: "city",
    factions: [owner],
    major: isKeyCity(next, city.id),
    chronicle: true,
  });
  return eliminateIfDefeated(next, owner);
}
