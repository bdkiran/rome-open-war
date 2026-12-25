import { attitudeTo } from "@/ai/attitude.js";
import type { GameContext } from "@/core/context.js";
import {
  allied,
  armyAt,
  armySoldiers,
  atWar,
  citiesOf,
  trading,
  type Army,
  type City,
  type CityId,
  type FactionId,
  type GameState,
} from "@/core/state.js";
import { AI } from "@/data/ai.js";
import type { TileId } from "@/map/topology.js";
import { isRebels } from "@/data/rebels.js";
import { ARMY_RULES, LINE_UNITS, regimentSize, UNIT_TYPES, type UnitType, UNITS } from "@/data/units.js";
import { sideStrength, type Troops } from "@/systems/combat.js";
import type { Culture } from "@/data/cultures.js";
import { bestTier, cityCulture, trainableUnits } from "@/systems/recruitment.js";
import { landmasses } from "@/systems/pathfinding.js";
import { soldiersForOrder } from "@/systems/order.js";
import { DIPLOMACY } from "@/data/diplomacy.js";
import { alliesOf, breaksFaith, warsOf } from "@/systems/diplomacy.js";
import { viewOf } from "@/systems/opinions.js";
import { OPINIONS } from "@/data/opinions.js";

/** What an AI faction makes of its situation right now. */
export interface Assessment {
  /** Regiments each of our cities should keep at home. */
  garrisonNeed: Map<CityId, number>;
  /** The enemy city we're campaigning against, if any. */
  target: City | null;
  /** Every city it campaigns against at once, the target first. */
  fronts: City[];
  /** Where field armies gather: our city nearest the target with a unit building and the people to train, or simply the nearest. */
  muster: City | null;
  /**
   * One of our cities under siege, if any: the one closest to surrendering.
   * Relieving it comes before any campaign of our own.
   */
  relief: Relief | null;
  /** Factions it may fight: those it's at war with (the Rebels included), and those it's willing to start a war with (warTargets). */
  foes: Set<FactionId>;
  /**
   * With no foe's city to go for: the city of a neighbour at peace it could
   * go to war with once strong enough (see warTargets), to train field
   * armies against and muster for. Never attacked while they're at peace and
   * it isn't strong enough; it won't sign a trade pact with its owner.
   */
  prospect: City | null;
  /**
   * The city that keeps the reserve (AI.reserveRegiments on top of its own
   * garrison), with AI.reserveCities or more cities: the one closest to all
   * the others. Null with fewer cities, or no reserve.
   */
  reserve: City | null;
}

export interface Relief {
  city: City;
  /** Enemy armies next to it that we can see. */
  besiegers: Army[];
  /** Our nearest city that isn't besieged, where a relief force gathers. */
  muster: City | null;
}

/**
 * What an AI makes of its situation. `soldiers` is each faction's soldiers as
 * the scoreboard shows them to everyone (see soldierTotals): an AI's fogged
 * view leaves out armies it can't see, so the real totals are passed in.
 */
export function assess(
  ctx: GameContext,
  state: GameState,
  factionId: FactionId,
  soldiers: ReadonlyMap<FactionId, number> = soldierTotals(state),
): Assessment {
  const foes = foesOf(ctx, state, factionId, soldiers);
  const garrisonNeed = new Map<CityId, number>();
  for (const city of citiesOf(state, factionId)) {
    const threat = enemyRegimentsNear(ctx, state, factionId, city.tile);
    const base = city.isCapital ? AI.capitalGarrison : interior(ctx, state, city) ? AI.interiorGarrison : AI.baseGarrison;
    // Enough soldiers to keep it out of unrest on normal taxes, up to a few regiments: past that, low taxes do the rest.
    const forOrder = Math.min(
      AI.orderGarrisonMax,
      Math.ceil(soldiersForOrder(ctx, state, city, AI.orderFloor, "normal") / regimentSize("militia")),
    );
    const need = Math.max(base, forOrder, Math.ceil(threat * AI.garrisonPerThreat));
    garrisonNeed.set(city.id, Math.min(ARMY_RULES.maxRegiments, need));
  }
  const reserve = reserveCity(ctx, state, factionId);
  if (reserve) garrisonNeed.set(reserve.id, Math.min(ARMY_RULES.maxRegiments, (garrisonNeed.get(reserve.id) ?? 0) + AI.reserveRegiments));
  const chosen = chooseTarget(ctx, state, factionId, foes);
  // Nothing to campaign against yet: build up against the neighbour it could fight first.
  const prospected = chosen.target ? null : chooseTarget(ctx, state, factionId, prospects(ctx, state, factionId));
  return {
    garrisonNeed,
    target: chosen.target,
    fronts: chosen.fronts,
    muster: chosen.muster ?? prospected?.muster ?? null,
    relief: findRelief(ctx, state, factionId),
    foes,
    prospect: prospected?.target ?? null,
    reserve,
  };
}

/**
 * Where a faction keeps its reserve: with AI.reserveCities or more cities
 * (and a reserve at all), the city not under siege whose distances to all its
 * other cities add up least, ties to the lower id. It stays there, out of
 * campaigns, and rides out to threatened cities (rallyAction in ai/ai.ts).
 */
export function reserveCity(ctx: GameContext, state: GameState, factionId: FactionId): City | null {
  if (AI.reserveRegiments <= 0) return null;
  const own = citiesOf(state, factionId);
  if (own.length < AI.reserveCities) return null;
  const spread = (c: City) => own.reduce((sum, o) => sum + ctx.topology.distance(c.tile, o.tile), 0);
  const ranked = own.filter((c) => !c.besiegedBy).map((c) => ({ c, d: spread(c) })).sort((a, b) => a.d - b.d || (a.c.id < b.c.id ? -1 : 1));
  return ranked[0]?.c ?? null;
}

/**
 * Rivals at peace that could become war targets if it were strong enough: no
 * faith to break. With none, those only a truce protects, so it builds up
 * while the truce runs out.
 */
export function prospects(ctx: GameContext, state: GameState, factionId: FactionId): Set<FactionId> {
  const open = rivalsOf(ctx, state, factionId).filter((o) => !atWar(state, factionId, o));
  if (open.length > 0) return new Set(open);
  const truced = state.factions.filter((f) => f.alive && f.id !== factionId && !isRebels(f.id) && !allied(state, factionId, f.id) && !trading(state, factionId, f.id));
  return new Set(truced.map((f) => f.id));
}

/** Each faction's soldiers, as the scoreboard shows them: public knowledge. */
export function soldierTotals(state: GameState): Map<FactionId, number> {
  const totals = new Map<FactionId, number>();
  for (const army of Object.values(state.armies)) totals.set(army.owner, (totals.get(army.owner) ?? 0) + armySoldiers(army));
  return totals;
}

/** Each faction's neighbours: those whose territory touches its own. Computed once per map of territory. */
const neighboursByTerritory = new WeakMap<GameState["territory"], Map<FactionId, Set<FactionId>>>();

/**
 * The factions a faction borders: their territories touch, or one of their
 * cities lies within AI.neighbourRadius of one of its own. A faction with no
 * such neighbour counts the AI.nearestNeighbours nearest factions instead,
 * however far, so an edge faction still has someone to rival. Rebels left out.
 */
export function neighboursOf(ctx: GameContext, state: GameState, factionId: FactionId): Set<FactionId> {
  let all = neighboursByTerritory.get(state.territory);
  if (!all) {
    all = new Map();
    for (const [tile, claim] of Object.entries(state.territory)) {
      for (const n of ctx.topology.neighbors(tile)) {
        const other = state.territory[n]?.owner;
        if (!other || other === claim.owner) continue;
        if (!all.has(claim.owner)) all.set(claim.owner, new Set());
        all.get(claim.owner)!.add(other);
      }
    }
    neighboursByTerritory.set(state.territory, all);
  }
  const near = new Set(all.get(factionId) ?? []);
  const nearest = byDistance(ctx, state, factionId);
  for (const [id, d] of nearest) if (d <= AI.neighbourRadius) near.add(id);
  for (const id of near) if (isRebels(id)) near.delete(id);
  // An edge faction with nobody near: the nearest factions count, however far.
  if (near.size === 0) for (const [id] of nearest.slice(0, AI.nearestNeighbours)) near.add(id);
  return near;
}

/** Every other faction with a city, the Rebels aside, and how close its nearest city comes to one of ours: nearest first. */
function byDistance(ctx: GameContext, state: GameState, factionId: FactionId): [FactionId, number][] {
  const own = citiesOf(state, factionId);
  const closest = new Map<FactionId, number>();
  for (const city of Object.values(state.cities)) {
    if (city.owner === factionId || isRebels(city.owner)) continue;
    const d = Math.min(...own.map((c) => ctx.topology.distance(c.tile, city.tile)));
    if (d < (closest.get(city.owner) ?? Infinity)) closest.set(city.owner, d);
  }
  return [...closest].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
}

/**
 * The factions a faction could fight without breaking faith: its neighbours
 * with no pact or truce between them. When pacts and truces cover every
 * neighbour, the AI.nearestNeighbours nearest others instead, however far:
 * armies march through anyone's land. Without this, a faction ringed by
 * allies never fought again and saved forever.
 */
export function rivalsOf(ctx: GameContext, state: GameState, factionId: FactionId): FactionId[] {
  const near = [...neighboursOf(ctx, state, factionId)].filter((o) => !breaksFaith(state, factionId, o));
  if (near.length > 0) return near;
  const far = byDistance(ctx, state, factionId).map(([id]) => id);
  return far.filter((o) => !breaksFaith(state, factionId, o)).slice(0, AI.nearestNeighbours);
}

/** Times the usual soldiers an AI needs before starting a war with a faction it views this way: fewer the worse the view. */
function grudge(view: number): number {
  return Math.max(OPINIONS.warLeast, Math.min(OPINIONS.warMost, 1 + view * OPINIONS.warPerPoint));
}

/**
 * The factions at peace with it that an AI is willing to start a war with: a
 * rival (rivalsOf) whose soldiers, with its allies', it outnumbers by
 * DIPLOMACY.strengthToAttack for the wars it's already fighting, times the
 * warStrength of its attitude to them (attitudeTo) and how it views them
 * (grudge). Never an ally or a trade partner, nor a
 * faction it made peace with lately: it doesn't break faith. Soldiers are the
 * scoreboard's (soldierTotals).
 */
export function warTargets(
  ctx: GameContext,
  state: GameState,
  factionId: FactionId,
  soldiers: ReadonlyMap<FactionId, number> = soldierTotals(state),
): FactionId[] {
  const ours = soldiers.get(factionId) ?? 0;
  const needed = DIPLOMACY.strengthToAttack(warsOf(state, factionId).length);
  const targets: FactionId[] = [];
  for (const other of rivalsOf(ctx, state, factionId).sort()) {
    if (atWar(state, factionId, other)) continue;
    const theirs = [other, ...alliesOf(state, other)].reduce((sum, id) => sum + (soldiers.get(id) ?? 0), 0);
    if (ours >= theirs * needed * attitudeTo(state, other).warStrength * grudge(viewOf(state, factionId, other))) targets.push(other);
  }
  return targets;
}

/** Factions an AI may fight: every faction it's at war with (the Rebels too), and its war targets. */
export function foesOf(
  ctx: GameContext,
  state: GameState,
  factionId: FactionId,
  soldiers: ReadonlyMap<FactionId, number> = soldierTotals(state),
): Set<FactionId> {
  const foes = new Set<FactionId>(warTargets(ctx, state, factionId, soldiers));
  for (const f of state.factions) if (atWar(state, factionId, f.id)) foes.add(f.id);
  return foes;
}

/** Whether no city but its owner's lies within AI.threatRadius tiles of a city: it keeps a smaller garrison. */
export function interior(ctx: GameContext, state: GameState, city: City): boolean {
  return Object.values(state.cities).every((c) => c.owner === city.owner || ctx.topology.distance(c.tile, city.tile) > AI.threatRadius);
}

/** Our besieged city closest to surrendering, the armies around it, and where to raise a relief force. */
function findRelief(ctx: GameContext, state: GameState, factionId: FactionId): Relief | null {
  const own = citiesOf(state, factionId);
  const city = own.filter((c) => c.besiegedBy).sort((a, b) => a.supplies - b.supplies)[0];
  if (!city) return null;

  const near = new Set(ctx.topology.neighbors(city.tile));
  const besiegers = Object.values(state.armies).filter((a) => atWar(state, factionId, a.owner) && near.has(a.tile));
  const land = landmasses(ctx, state.tiles);
  const muster = own
    .filter((c) => !c.besiegedBy && land.get(c.tile) === land.get(city.tile))
    .sort((a, b) => ctx.topology.distance(a.tile, city.tile) - ctx.topology.distance(b.tile, city.tile))[0] ?? null;
  return { city, besiegers, muster };
}

/**
 * Enemy field armies near a tile, in regiments' worth of soldiers: armies of
 * factions at war with it within AI.threatRadius, and armies of factions at
 * peace standing right next to it (an attack needs no warning). Allies never
 * count. Enemy garrisons sitting in their own cities don't count, so
 * neighbors don't get into an arms race over each other's defenses.
 */
export function enemyRegimentsNear(ctx: GameContext, state: GameState, factionId: FactionId, tile: string): number {
  let soldiers = 0;
  for (const army of Object.values(state.armies)) {
    if (army.owner === factionId || allied(state, factionId, army.owner)) continue;
    if (cityOwnedBy(state, army.tile, army.owner)) continue;
    const reach = atWar(state, factionId, army.owner) ? AI.threatRadius : 1;
    if (ctx.topology.distance(army.tile, tile) > reach) continue;
    for (const r of army.regiments) soldiers += r.soldiers;
  }
  // In regiments of an average size, since regiment sizes differ by unit type (militia's big regiments left out).
  return soldiers / (LINE_UNITS.reduce((sum, u) => sum + UNITS[u].regimentSize, 0) / LINE_UNITS.length);
}

/**
 * The city of a foe (Assessment.foes) that's cheapest to take: weak defenders count for less than
 * distance. Any city reachable over land from one of ours will do, since a
 * city too strong to storm can be besieged until it surrenders, except one
 * another faction is already besieging.
 *
 * Once committed, the AI sticks to it: a city it's besieging, or one its
 * field armies are already standing next to, comes before any other. Without
 * this, the garrison it sees on arrival (hidden by fog until then) made some
 * other city look cheaper, and its armies wandered off before laying siege.
 *
 * The fronts are the target and the next in the same order: one more for every
 * AI.citiesPerFront cities held.
 */
function chooseTarget(
  ctx: GameContext,
  state: GameState,
  factionId: FactionId,
  foes: ReadonlySet<FactionId>,
): { target: City | null; muster: City | null; fronts: City[] } {
  const own = citiesOf(state, factionId);
  const land = landmasses(ctx, state.tiles);
  const committed = committedTargets(ctx, state, factionId, foes);
  const all: { target: City; muster: City; score: number; committed: boolean }[] = [];

  for (const city of Object.values(state.cities)) {
    if (!foes.has(city.owner)) continue;
    // The target is judged by our nearest city, but armies gather in one that
    // can train more than militia and has the people for it, when there is one.
    // A small border town stopped all field training, and any big city without a
    // unit building only turned its people into militia. Better unit buildings
    // count as a shorter march, or most regiments are trained below the best
    // the faction can train.
    let nearest: City | null = null;
    let distance = Infinity;
    let recruiter: City | null = null;
    let recruiterDistance = Infinity;
    for (const home of own) {
      if (land.get(home.tile) !== land.get(city.tile)) continue;
      const d = ctx.topology.distance(home.tile, city.tile);
      if (d < distance) {
        nearest = home;
        distance = d;
      }
      const yard = Math.max(...LINE_UNITS.map((u) => home.buildings[UNITS[u].building!]));
      const march = d - (yard - 1) * AI.musterTilesPerTier;
      if (yard > 0 && home.population >= AI.minRecruitPopulation && march < recruiterDistance) {
        recruiter = home;
        recruiterDistance = march;
      }
    }
    if (!nearest) continue;
    const muster = recruiter ?? nearest;
    if (city.besiegedBy && city.besiegedBy !== factionId) continue;

    const isCommitted = committed.has(city.id);
    const score = targetCost(state, city, distance);
    all.push({ target: city, muster, score, committed: isCommitted });
  }
  // Cities it's already at first, then the cheapest. The sort is stable, so ties keep the cities' order.
  all.sort((a, b) => Number(b.committed) - Number(a.committed) || a.score - b.score);
  const count = 1 + Math.floor(own.length / AI.citiesPerFront);
  return { target: all[0]?.target ?? null, muster: all[0]?.muster ?? null, fronts: all.slice(0, count).map((t) => t.target) };
}

/**
 * How costly a city looks as a target, `distance` tiles from our nearest city:
 * its defenders, plus AI.distanceWeight a tile, times the
 * targetWeight of its attitude to the owner (attitudeTo). The AI goes for the lowest.
 */
export function targetCost(state: GameState, city: City, distance: number): number {
  return (defenderStrength(state, city) + distance * AI.distanceWeight) * attitudeTo(state, city.owner).targetWeight;
}

/** Enemy cities this faction has committed to: ones it's besieging, and ones its field armies stand next to. */
function committedTargets(ctx: GameContext, state: GameState, factionId: FactionId, foes: ReadonlySet<FactionId>): Set<string> {
  const committed = new Set<string>();
  for (const city of Object.values(state.cities)) {
    if (!foes.has(city.owner)) continue;
    if (city.besiegedBy === factionId) {
      committed.add(city.id);
      continue;
    }
    const near = new Set(ctx.topology.neighbors(city.tile));
    const camped = Object.values(state.armies).some(
      (a) => a.owner === factionId && near.has(a.tile) && !cityOwnedBy(state, a.tile, factionId),
    );
    if (camped) committed.add(city.id);
  }
  return committed;
}

/**
 * How hard a city is to take. Walls and terrain don't count: a city too
 * strong to storm can be besieged instead, and what a siege needs is an army
 * big enough to survive the garrison sallying out in the open.
 */
function defenderStrength(state: GameState, city: City): number {
  const army = armyAt(state, city.tile);
  if (!army) return 0;
  return army.regiments.reduce((sum, r) => sum + r.soldiers, 0);
}

function cityOwnedBy(state: GameState, tile: string, owner: FactionId): boolean {
  return Object.values(state.cities).some((c) => c.tile === tile && c.owner === owner);
}

/**
 * How much a regiment adds against an enemy army: its quick strength
 * (sideStrength) against the army's actual mix of troops, over the army's
 * strength against it per soldier, so what the enemy does back counts too
 * (spearmen's spears against horsemen, shields against arrows). Reads like
 * soldiers: a militia regiment against militia is worth its soldiers. An army
 * holds only so many regiments, so this is per regiment, not per gold.
 */
export function regimentStrengthAgainst(regiment: Troops, enemy: Army): number {
  const enemies = enemy.regiments.reduce((sum, r) => sum + r.soldiers, 0);
  if (enemies === 0) return regiment.soldiers;
  return (sideStrength([regiment], enemy.regiments, true) * enemies) / sideStrength(enemy.regiments, [regiment], false);
}

/**
 * What a city should choose between: its line units if it has any. Militia's
 * big regiments always looked strongest per regiment, so cities with a unit
 * building kept spending their people on them. They're what a city with no
 * unit building trains, and the fallback in an emergency.
 */
function lineUnitsFirst(culture: Culture, city: City): UnitType[] {
  const units = trainableUnits(culture, city);
  const line = units.filter((u) => u !== "militia");
  return line.length > 0 ? line : units;
}

/** The units a city can train at its best tier, for when no enemy says what's needed. */
export function bestTierUnits(culture: Culture, city: City): UnitType[] {
  const units = lineUnitsFirst(culture, city);
  const top = Math.max(...units.map((u) => bestTier(culture, city, u) ?? 1));
  return units.filter((u) => (bestTier(culture, city, u) ?? 1) === top);
}

/**
 * The unit a city should train against an enemy army: whichever of those it
 * can train makes the strongest regiment against it (the dearer one on a
 * tie). Null with no enemy.
 */
export function trainAgainst(culture: Culture, city: City, army: Army | undefined): UnitType | null {
  if (!army) return null;
  const value = (unit: UnitType) => regimentStrengthAgainst({ unit, soldiers: regimentSize(unit), tier: bestTier(culture, city, unit) ?? 1 }, army);
  return [...lineUnitsFirst(culture, city)].sort((a, b) => value(b) - value(a) || UNIT_TYPES.indexOf(b) - UNIT_TYPES.indexOf(a))[0];
}

/** What a city should train against the nearest enemy army, or a rotating choice of what it can train when none are near. */
export function counterToNearestEnemy(ctx: GameContext, state: GameState, city: City): UnitType {
  let nearest: Army | undefined;
  let nearestDistance = Infinity;
  for (const army of Object.values(state.armies)) {
    if (army.owner === city.owner) continue;
    const d = ctx.topology.distance(army.tile, city.tile);
    if (d < nearestDistance) {
      nearest = army;
      nearestDistance = d;
    }
  }
  const culture = cityCulture(state, city);
  const counter = trainAgainst(culture, city, nearest);
  if (counter) return counter;
  const options = bestTierUnits(culture, city);
  const index = Number(city.id.replace(/\D/g, "")) || 0;
  return options[index % options.length];
}

/** The front an army on this tile campaigns on: the nearest of the faction's targets on its landmass, or the main one. */
export function frontFor(ctx: GameContext, state: GameState, plan: Assessment, tile: TileId): City | null {
  if (plan.fronts.length < 2) return plan.target;
  const land = landmasses(ctx, state.tiles);
  let best = plan.target;
  let nearest = Infinity;
  for (const city of plan.fronts) {
    if (land.get(city.tile) !== land.get(tile)) continue;
    const distance = ctx.topology.distance(city.tile, tile);
    if (distance < nearest) {
      best = city;
      nearest = distance;
    }
  }
  return best;
}

/**
 * Whether a tile is close enough to our besieged city (AI.reliefRadius) for an
 * army there to go to its relief; farther off, it carries on with its campaign.
 */
export function nearRelief(ctx: GameContext, plan: Assessment, tile: TileId): boolean {
  return plan.relief !== null && ctx.topology.distance(tile, plan.relief.city.tile) <= AI.reliefRadius;
}

/** Whether every regiment in the army can still move this turn (a stack moves at its slowest pace). */
export function stackCanMove(army: Army): boolean {
  return army.regiments.every((r) => r.movementLeft > 0);
}
