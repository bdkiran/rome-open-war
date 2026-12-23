import type { GameContext } from "@/core/context.js";
import {
  addLog,
  armyAt,
  citiesOf,
  getFaction,
  updateFaction,
  type Check,
  type City,
  type CityId,
  type FactionId,
  type GameState,
  type RecruitOrder,
  type Regiment,
  type RegimentId,
} from "@/core/state.js";
import { BOAT } from "@/data/boats.js";
import { BUILDINGS } from "@/data/buildings.js";
import { SCOUT } from "@/data/scouts.js";
import { ARMY_RULES, UNIT_TYPES, UNITS, regimentSize, type Tier, type UnitType } from "@/data/units.js";
import { CULTURE_NAMES, inRoster, plainUnitName, unitName, type Culture } from "@/data/cultures.js";
import { placeNewArmy, regimentCost, trainingCost } from "@/systems/armies.js";
import { scoutAt } from "@/systems/scouts.js";
import { diplomatAt } from "@/systems/diplomats.js";
import { DIPLOMAT } from "@/data/diplomacy.js";
import { launchBoat, launchTile } from "@/systems/boats.js";
import { coastByDistance } from "@/systems/cities.js";

/**
 * Each city has a recruitment queue shared by training and retraining. Orders
 * are paid for in gold when queued. At the end of its owner's turn, a city
 * that isn't besieged retrains every regiment queued for it, and trains one
 * new regiment or scout: what's queued for retraining is always ready next turn, and
 * new regiments come one a turn.
 */

const fmt = (n: number) => n.toLocaleString("en-US");

/** Gold to bring a regiment back to full strength at its own tier, rounded up to a whole coin. */
export function retrainCost(regiment: Regiment): number {
  return trainingCost(regiment.unit, regimentSize(regiment.unit) - regiment.soldiers, regiment.tier).gold;
}

function queueCheck(state: GameState, factionId: FactionId, cityId: CityId, orders: number, gold: number): Check {
  const city = state.cities[cityId];
  const faction = getFaction(state, factionId);
  if (!city || !faction || city.owner !== factionId) return { ok: false, reason: "That city isn't yours." };
  if (city.besiegedBy) return { ok: false, reason: `${city.name} is besieged and can't recruit.` };
  if (city.recruitQueue.length + orders > ARMY_RULES.recruitQueueSize) {
    return { ok: false, reason: `${city.name}'s recruitment queue is full (${ARMY_RULES.recruitQueueSize} orders).` };
  }
  if (faction.gold < gold) return { ok: false, reason: `Costs ${fmt(gold)} gold. You have ${fmt(faction.gold)}.` };
  return { ok: true };
}

/** Whose units a city trains: its owner's culture, whoever founded it. */
export function cityCulture(state: GameState, city: City): Culture {
  return getFaction(state, city.owner)!.culture;
}

/**
 * Whether a city can train a unit type at a tier: its owner's culture must
 * have that tier in its roster (ROSTERS in data/cultures.ts), and the line
 * units need their building at that level (militia need none).
 */
export function unitUnlocked(culture: Culture, city: City, unit: UnitType, tier: Tier = 1): boolean {
  if (!inRoster(culture, unit, tier)) return false;
  const building = UNITS[unit].building;
  return building ? city.buildings[building] >= tier : tier === 1;
}

/** The best tier of a unit type a city can train, or null if it can't train it at all. */
export function bestTier(culture: Culture, city: City, unit: UnitType): Tier | null {
  return ([3, 2, 1] as const).find((tier) => unitUnlocked(culture, city, unit, tier)) ?? null;
}

/** The unit types a city can train at any tier, cheapest first. */
export function trainableUnits(culture: Culture, city: City): UnitType[] {
  return UNIT_TYPES.filter((unit) => bestTier(culture, city, unit) !== null);
}

/** Every unit type and tier a city can train: cheapest type first, basic first. */
export function trainableOptions(culture: Culture, city: City): { unit: UnitType; tier: Tier }[] {
  return UNIT_TYPES.flatMap((unit) => ([1, 2, 3] as const).filter((tier) => unitUnlocked(culture, city, unit, tier)).map((tier) => ({ unit, tier })));
}

/**
 * Why a city can't train a unit at a tier: what it needs to build, e.g. "Needs
 * a Drill ground (Barracks level 2).", or that its owner's culture never
 * trains it, e.g. "Roman cities train no basic spearmen."
 */
export function unlockReason(culture: Culture, unit: UnitType, tier: Tier = 1): string {
  if (!inRoster(culture, unit, tier)) return `${CULTURE_NAMES[culture]} cities train no ${tier === 1 ? "basic " : ""}${plainUnitName(unit, tier).toLowerCase()}.`;
  const building = UNITS[unit].building;
  if (!building) return `${UNITS[unit].name} come in one tier.`;
  const name = BUILDINGS[building].levels[tier - 1].name;
  return `Needs ${/^[AEIOU]/.test(name) ? "an" : "a"} ${name} (${BUILDINGS[building].name} level ${tier}).`;
}

/**
 * Whether a regiment of a unit type and tier can be queued for training in a
 * city. Retraining an existing regiment needs the same building: see canRetrain.
 */
export function canTrain(ctx: GameContext, state: GameState, factionId: FactionId, cityId: CityId, unit: UnitType, tier: Tier = 1): Check {
  const check = queueCheck(state, factionId, cityId, 1, regimentCost(unit, tier).gold);
  if (!check.ok) return check;
  const city = state.cities[cityId];
  const culture = cityCulture(state, city);
  if (!unitUnlocked(culture, city, unit, tier)) return { ok: false, reason: unlockReason(culture, unit, tier) };

  // Room in the army there, counting regiments already queued for training.
  const stationed = armyAt(state, city.tile);
  const queuedTraining = city.recruitQueue.filter((o) => o.kind === "train").length;
  if ((stationed?.owner === factionId ? stationed.regiments.length : 0) + queuedTraining >= ARMY_RULES.maxRegiments) {
    return { ok: false, reason: `The army in ${city.name} would have more than ${ARMY_RULES.maxRegiments} regiments. Move some out first.` };
  }
  // People to spare, counting everyone already queued.
  const spare = city.population - ARMY_RULES.minCityPopulation - queuedPeople(city);
  if (spare < regimentSize(unit) * ARMY_RULES.populationPerSoldier) {
    return { ok: false, reason: `${city.name} can't spare another ${fmt(regimentSize(unit))} people.` };
  }
  return { ok: true };
}

/** Pays for a regiment and queues it. Call canTrain first. */
export function queueTraining(state: GameState, factionId: FactionId, cityId: CityId, unit: UnitType, tier: Tier = 1): GameState {
  const cost = regimentCost(unit, tier).gold;
  return addOrders(state, factionId, cityId, [{ kind: "train", unit, tier, cost }], cost);
}

/** Whether a city can queue a scout: a Market, room in its queue, not besieged, and the gold. */
export function canTrainScout(state: GameState, factionId: FactionId, cityId: CityId): Check {
  const city = state.cities[cityId];
  if (city && city.owner === factionId && city.buildings.market < SCOUT.marketLevel) {
    return { ok: false, reason: "Scouts need a Market square." };
  }
  return queueCheck(state, factionId, cityId, 1, SCOUT.cost);
}

/**
 * Whether a city can queue a boat of a tier: a Port at least that level (a
 * Jetty builds basic boats, a Harbour advanced, a Great harbour elite), room
 * in its queue, not besieged, and the gold.
 */
export function canTrainBoat(state: GameState, factionId: FactionId, cityId: CityId, tier: Tier): Check {
  const city = state.cities[cityId];
  if (city && city.owner === factionId && city.buildings.port < tier) {
    const level = BUILDINGS.port.levels[tier - 1].name;
    return { ok: false, reason: `${BOAT.names[tier]} need ${/^[AEIOU]/.test(level) ? "an" : "a"} ${level} (Port level ${tier}).` };
  }
  return queueCheck(state, factionId, cityId, 1, BOAT.cost(tier));
}

/** Pays for a boat and queues it. Call canTrainBoat first. */
export function queueBoat(state: GameState, factionId: FactionId, cityId: CityId, tier: Tier): GameState {
  const cost = BOAT.cost(tier);
  return addOrders(state, factionId, cityId, [{ kind: "boat", tier, cost, turnsLeft: BOAT.turns }], cost);
}

/** Pays for a scout and queues it. Call canTrainScout first. */
export function queueScout(state: GameState, factionId: FactionId, cityId: CityId): GameState {
  return addOrders(state, factionId, cityId, [{ kind: "scout", cost: SCOUT.cost }], SCOUT.cost);
}

/** Whether a city can queue a diplomat: a Market, room in its queue, not besieged, and the gold. */
export function canTrainDiplomat(state: GameState, factionId: FactionId, cityId: CityId): Check {
  const city = state.cities[cityId];
  if (city && city.owner === factionId && city.buildings.market < DIPLOMAT.marketLevel) {
    return { ok: false, reason: "Diplomats need a Market square." };
  }
  return queueCheck(state, factionId, cityId, 1, DIPLOMAT.cost);
}

/** Pays for a diplomat and queues him. Call canTrainDiplomat first. */
export function queueDiplomat(state: GameState, factionId: FactionId, cityId: CityId): GameState {
  return addOrders(state, factionId, cityId, [{ kind: "diplomat", cost: DIPLOMAT.cost }], DIPLOMAT.cost);
}

/**
 * Whether regiments in the army standing in a city can be queued for
 * retraining: damaged, not already queued, not mercenaries (they're topped
 * up from a territory's supply instead), trainable here (the unit's building
 * at the regiment's tier), and paid for.
 */
export function canRetrain(state: GameState, factionId: FactionId, cityId: CityId, regimentIds: readonly RegimentId[]): Check {
  const city = state.cities[cityId];
  if (!city) return { ok: false, reason: "No such city." };
  if (regimentIds.length === 0) return { ok: false, reason: "Choose which regiments to retrain." };
  const army = armyAt(state, city.tile);
  if (!army || army.owner !== factionId) return { ok: false, reason: `You have no army in ${city.name}.` };
  const regiments = regimentIds.map((id) => army.regiments.find((r) => r.id === id));
  if (regiments.some((r) => !r)) return { ok: false, reason: "Those regiments aren't in the city." };
  if (regiments.some((r) => r!.soldiers >= regimentSize(r!.unit))) return { ok: false, reason: "That regiment is already at full strength." };
  if (regiments.some((r) => r!.mercenary)) return { ok: false, reason: "Mercenaries are topped up with more mercenaries, not retrained." };
  if (regiments.some((r) => r!.general)) return { ok: false, reason: "A general's bodyguard refills on its own, a little each turn." };
  // Retraining needs what training would: the unit's building, at the regiment's tier.
  const culture = cityCulture(state, city);
  const untrained = regiments.find((r) => !unitUnlocked(culture, city, r!.unit, r!.tier));
  if (untrained) {
    const needs = unlockReason(culture, untrained.unit, untrained.tier);
    if (!inRoster(culture, untrained.unit, untrained.tier)) return { ok: false, reason: needs };
    return { ok: false, reason: `Retraining ${plainUnitName(untrained.unit, untrained.tier).toLowerCase()} here ${needs[0].toLowerCase()}${needs.slice(1)}` };
  }
  const queued = new Set(city.recruitQueue.flatMap((o) => (o.kind === "retrain" ? [o.regimentId] : [])));
  if (regiments.some((r) => queued.has(r!.id))) return { ok: false, reason: "That regiment is already queued for retraining." };
  const gold = regiments.reduce((sum, r) => sum + retrainCost(r!), 0);
  return queueCheck(state, factionId, cityId, regiments.length, gold);
}

/** Pays for retraining regiments and queues them, one order each. Call canRetrain first. */
export function queueRetraining(state: GameState, factionId: FactionId, cityId: CityId, regimentIds: readonly RegimentId[]): GameState {
  const army = armyAt(state, state.cities[cityId].tile)!;
  const orders: RecruitOrder[] = regimentIds.map((id) => {
    const r = army.regiments.find((x) => x.id === id)!;
    return { kind: "retrain", unit: r.unit, regimentId: r.id, soldiers: regimentSize(r.unit) - r.soldiers, cost: retrainCost(r) };
  });
  return addOrders(state, factionId, cityId, orders, orders.reduce((sum, o) => sum + o.cost, 0));
}

/** Removes an order from a city's queue and refunds it. */
export function cancelRecruitOrder(state: GameState, factionId: FactionId, cityId: CityId, index: number): GameState {
  const city = state.cities[cityId];
  const order = city.recruitQueue[index];
  const next = updateFaction(state, factionId, (f) => ({ ...f, gold: f.gold + order.cost }));
  return setCity(next, { ...city, recruitQueue: city.recruitQueue.filter((_, i) => i !== index) });
}

/**
 * At the end of a faction's turn, each of its cities that isn't besieged
 * works through its queue:
 *
 * - **Every** retraining order is completed at once, wherever it sits in the
 *   queue: each regiment is back at full strength next turn. An order for a
 *   regiment that has left the city (or been lost) is dropped and refunded;
 *   one the city hasn't the people for yet waits for a later turn.
 * - **One** training order, the first in the queue: a new regiment joins the
 *   army in the city. If the city can't fill it yet (not enough people, or no
 *   room in the army), it waits, and the training behind it waits too.
 */
export function processRecruitment(ctx: GameContext, state: GameState, factionId: FactionId): GameState {
  let next = state;
  for (const original of citiesOf(state, factionId)) {
    if (next.cities[original.id].besiegedBy) continue;
    next = retrainAll(next, factionId, original.id);
    next = trainNext(ctx, next, factionId, original.id);
  }
  return next;
}

/** A regiment back at full strength: its new recruits dilute its experience. */
function retrained(regiment: Regiment): Regiment {
  const full = regimentSize(regiment.unit);
  return { ...regiment, soldiers: full, experience: Math.floor((regiment.experience * regiment.soldiers) / full) };
}

/** Completes every retraining order in a city's queue that it can. */
function retrainAll(state: GameState, factionId: FactionId, cityId: CityId): GameState {
  let next = state;
  let city = next.cities[cityId];
  const kept: RecruitOrder[] = [];
  for (const order of city.recruitQueue) {
    if (order.kind !== "retrain") {
      kept.push(order);
      continue;
    }
    const army = armyAt(next, city.tile);
    const own = army && army.owner === factionId ? army : undefined;
    const regiment = own?.regiments.find((r) => r.id === order.regimentId);
    if (!regiment || regiment.soldiers >= regimentSize(regiment.unit)) {
      // Gone from the city, or already whole: refund it.
      next = updateFaction(next, factionId, (f) => ({ ...f, gold: f.gold + order.cost }));
      continue;
    }
    const needed = (regimentSize(regiment.unit) - regiment.soldiers) * ARMY_RULES.populationPerSoldier;
    if (city.population - ARMY_RULES.minCityPopulation < needed) {
      kept.push(order); // not enough people yet: try again next turn
      continue;
    }
    city = { ...city, population: city.population - needed };
    next = setCity(next, city);
    next = {
      ...next,
      armies: {
        ...next.armies,
        [own!.id]: {
          ...own!,
          regiments: own!.regiments.map((r) => (r.id === regiment.id ? retrained(r) : r)),
        },
      },
    };
    next = addLog(next, `${city.name} retrained a regiment of ${unitName(cityCulture(next, city), regiment.unit, regiment.tier)} to full strength.`, {
      kind: "recruitment",
      factions: [factionId],
    });
  }
  return setCity(next, { ...next.cities[cityId], recruitQueue: kept });
}

/** Completes the first training order in a city's queue, if it can. */
function trainNext(ctx: GameContext, state: GameState, factionId: FactionId, cityId: CityId): GameState {
  let next = state;
  const city = next.cities[cityId];
  const index = city.recruitQueue.findIndex((o) => o.kind !== "retrain");
  if (index === -1) return next;
  const order = city.recruitQueue[index];
  if (order.kind === "scout") return trainScout(next, factionId, cityId, index);
  if (order.kind === "diplomat") return trainDiplomat(next, factionId, cityId, index);
  if (order.kind === "boat") return trainBoat(ctx, next, factionId, cityId, index);
  if (order.kind !== "train") return next;

  const army = armyAt(next, city.tile);
  const own = army && army.owner === factionId ? army : undefined;
  const needed = regimentSize(order.unit) * ARMY_RULES.populationPerSoldier;
  if (city.population - ARMY_RULES.minCityPopulation < needed) return next;
  if (own && own.regiments.length >= ARMY_RULES.maxRegiments) return next;

  next = setCity(next, {
    ...city,
    population: city.population - needed,
    recruitQueue: city.recruitQueue.filter((_, i) => i !== index),
  });
  const tier: Tier = order.tier;
  const regiment: Regiment = {
    id: `reg${next.nextRegimentNumber}`,
    unit: order.unit,
    tier,
    soldiers: regimentSize(order.unit),
    experience: 0,
    movementLeft: 0,
    pinned: false,
  };
  next = { ...next, nextRegimentNumber: next.nextRegimentNumber + 1 };
  next = addLog(next, `${city.name} trained a regiment of ${unitName(cityCulture(next, city), order.unit, tier)}.`, {
    kind: "recruitment",
    factions: [factionId],
  });
  return own
    ? { ...next, armies: { ...next.armies, [own.id]: { ...own, regiments: [...own.regiments, regiment] } } }
    : placeNewArmy(next, factionId, city.tile, [regiment]);
}

/** A queued diplomat sets out from his city, unless another of ours is still standing there: then he waits. */
function trainDiplomat(state: GameState, factionId: FactionId, cityId: CityId, index: number): GameState {
  const city = state.cities[cityId];
  if (diplomatAt(state, city.tile, factionId)) return state;
  const id = `diplomat${state.nextDiplomatNumber}`;
  const next: GameState = {
    ...state,
    nextDiplomatNumber: state.nextDiplomatNumber + 1,
    diplomats: { ...state.diplomats, [id]: { id, owner: factionId, tile: city.tile, movementLeft: 0 } },
  };
  return addLog(setCity(next, { ...city, recruitQueue: city.recruitQueue.filter((_, i) => i !== index) }), `${city.name} trained a diplomat.`, {
    kind: "recruitment",
    factions: [factionId],
  });
}

/**
 * A queued boat takes BOAT.turns ends of turn at the front of the queue; then
 * it's launched on the city's coast (see launchTile), or waits there if every
 * sea tile nearby is taken.
 */
function trainBoat(ctx: GameContext, state: GameState, factionId: FactionId, cityId: CityId, index: number): GameState {
  const city = state.cities[cityId];
  const order = city.recruitQueue[index];
  if (order.kind !== "boat") return state;
  if (order.turnsLeft > 1) {
    const queue = city.recruitQueue.map((o, i) => (i === index ? { ...order, turnsLeft: order.turnsLeft - 1 } : o));
    return setCity(state, { ...city, recruitQueue: queue });
  }
  const tile = launchTile(ctx, state, coastByDistance(ctx, state, city), factionId);
  if (!tile) return state;
  const next = setCity(state, { ...city, recruitQueue: city.recruitQueue.filter((_, i) => i !== index) });
  return launchBoat(next, factionId, tile, order.tier, city.name);
}

/** A queued scout rides out of its city, unless another of ours is still standing there: then it waits. */
function trainScout(state: GameState, factionId: FactionId, cityId: CityId, index: number): GameState {
  const city = state.cities[cityId];
  if (scoutAt(state, city.tile, factionId)) return state;
  const id = `scout${state.nextScoutNumber}`;
  const next: GameState = {
    ...state,
    nextScoutNumber: state.nextScoutNumber + 1,
    scouts: { ...state.scouts, [id]: { id, owner: factionId, tile: city.tile, movementLeft: 0 } },
  };
  return addLog(setCity(next, { ...city, recruitQueue: city.recruitQueue.filter((_, i) => i !== index) }), `${city.name} trained a scout.`, {
    kind: "recruitment",
    factions: [factionId],
  });
}

/**
 * Removes retraining orders for regiments no longer in their city's army
 * (they marched out, or were lost), refunding each. Runs after every action,
 * so the queue never holds a regiment that has gone.
 */
export function dropStrayRetraining(state: GameState): GameState {
  let next = state;
  for (const city of Object.values(state.cities)) {
    if (!city.recruitQueue.some((o) => o.kind === "retrain")) continue;
    const army = armyAt(next, city.tile);
    const present = new Set(army && army.owner === city.owner ? army.regiments.map((r) => r.id) : []);
    const stray = city.recruitQueue.filter((o) => o.kind === "retrain" && !present.has(o.regimentId));
    if (stray.length === 0) continue;
    const refund = stray.reduce((sum, o) => sum + o.cost, 0);
    next = updateFaction(next, city.owner, (f) => ({ ...f, gold: f.gold + refund }));
    next = setCity(next, { ...next.cities[city.id], recruitQueue: city.recruitQueue.filter((o) => !stray.includes(o)) });
  }
  return next;
}

/** People the orders in a city's queue will take when they're completed. */
export function queuedPeople(city: City): number {
  return city.recruitQueue.reduce(
    (sum, o) => sum + (o.kind === "scout" || o.kind === "diplomat" || o.kind === "boat" ? 0 : o.kind === "train" ? regimentSize(o.unit) : o.soldiers) * ARMY_RULES.populationPerSoldier,
    0,
  );
}

function addOrders(state: GameState, factionId: FactionId, cityId: CityId, orders: RecruitOrder[], gold: number): GameState {
  const city = state.cities[cityId];
  const next = updateFaction(state, factionId, (f) => ({ ...f, gold: f.gold - gold }));
  return setCity(next, { ...city, recruitQueue: [...city.recruitQueue, ...orders] });
}

function setCity(state: GameState, city: City): GameState {
  return { ...state, cities: { ...state.cities, [city.id]: city } };
}
