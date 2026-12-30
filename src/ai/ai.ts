import type { Action } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { createRng, mix } from "@/core/rng.js";
import {
  allArmiesOf,
  armiesOf,
  armyAt,
  atWar,
  awaitingAttack,
  updateFaction,
  cityAt,
  citiesOf,
  getFaction,
  type Army,
  type City,
  type CityId,
  type FactionId,
  type GameState,
  type Regiment,
  type RegimentId,
} from "@/core/state.js";
import { AI } from "@/data/ai.js";
import type { TaxRate } from "@/data/economy.js";
import { ARMY_RULES, LINE_UNITS, UNIT_TYPES, UNITS, regimentSize, type Tier, type UnitType } from "@/data/units.js";
import type { TileId } from "@/map/topology.js";
import {
  assess,
  counterToNearestEnemy,
  frontFor,
  nearRelief,
  regimentStrengthAgainst,
  bestTierUnits,
  trainAgainst,
  enemyRegimentsNear,
  soldierTotals,
  stackCanMove,
  type Assessment,
} from "@/ai/assess.js";
import { answerOfferAction, diplomacyAction, diplomatTrainingAction } from "@/ai/diplomacy.js";
import { boatTrainingAction, voyageAction, waitsForFleet } from "@/ai/voyages.js";
import {
  attackOptions,
  canMerge,
  canDisband,
  canMove,
  factionUpkeep,
  mercenaryCost,
  reachableTiles,
  regimentUpkeep,
  upkeepFor,
} from "@/systems/armies.js";
import { troopsOf } from "@/data/lands.js";
import { canHire, canTopUp, topUpPlan } from "@/systems/mercenaries.js";
import { hasGeneral } from "@/systems/generals.js";
import { canMoveCapital, cityStats, factionIncome, mineableTiles, regionOwner, tradeRoutes } from "@/systems/cities.js";
import { SCOUT } from "@/data/scouts.js";
import { reachableScoutTiles, scoutsOf } from "@/systems/scouts.js";
import { WATCHTOWER } from "@/data/watchtowers.js";
import { canBuildWatchtower, towersOf } from "@/systems/watchtowers.js";
import { battlefieldAt, battlefieldFor, battleSides, battleStrength, canWithdraw, estimateBattle, holdsSiege, pickStance, previewBattle } from "@/systems/combat.js";
import { canBesiege } from "@/systems/siege.js";
import { buildingAvailable, canBuild, nextLevel } from "@/systems/buildings.js";
import { unsettledCities } from "@/systems/conquest.js";
import { ORDER } from "@/data/order.js";
import { capitalMoveEffect, cityOrder } from "@/systems/order.js";
import { bestTier, canRetrain, canTrain, canTrainScout, cityCulture, unitUnlocked } from "@/systems/recruitment.js";
import { BUILDING_EFFECTS, type BuildingType } from "@/data/buildings.js";
import { fogged, visibleTiles } from "@/systems/vision.js";
import { costToTarget, landmasses } from "@/systems/pathfinding.js";

/**
 * Chooses the AI's next action, one at a time. The controller calls this
 * repeatedly, applying each action, until it returns endTurn. Each call looks
 * at the current state afresh, so the AI never acts on stale information.
 *
 * It returns ordinary Actions, the same ones the human player sends, so the
 * AI can never break the rules. In order of priority it will:
 *
 *   0. Answer every treaty offered to it (ai/diplomacy.ts).
 *      Move its capital where it raises order the most, if by enough.
 *      Raise taxes when in debt (and lower them once recovered), and merge
 *      damaged regiments of the same type. Then maybe offer a treaty, and
 *      send its diplomats where they're wanted.
 *   1. Attack its foes (factions at war with it, and neighbours at peace it's
 *      strong enough to start a war with) wherever the odds are good, marching up to the target first if
 *      it's in reach this turn, and counting every army that would join in.
 *      That includes sieges it expects to win and sallies from besieged cities.
 *      Only field armies march up to a city they can't see; garrisons don't.
 *   2. Gather field armies that can reach each other this turn into one.
 *      Pull field armies back when an adjacent enemy outmatches them, and
 *      send battered ones (under AI.regroupBelow of full strength) home to refill.
 *   3. Send surplus regiments from the muster city toward the target once
 *      they're big enough to survive a sally by its defenders. Spare
 *      regiments too few to launch march, city by city, to the muster city.
 *   4. March each field army toward the nearest of its targets (one more for
 *      every AI.citiesPerFront cities it holds) and besiege it when they arrive,
 *      or bring them home when there's no target.
 *
 * When one of its own cities is besieged, relieving it comes first: armies
 * besieging it are attacked at even odds, the garrison sallies (at any odds
 * once the city is about to surrender), a relief force is trained (or, when
 * training can't, hired) and sent from the nearest free city, and every
 * field army within AI.reliefRadius marches to the city.
 *   5. Defend: replenish battered garrisons (topping up mercenaries from the
 *      land they stand in) and train garrisons for its cities (hiring
 *      mercenaries for an empty or threatened city that can't train).
 *   6. Build: walls where enemies are near, then advancing the city, then
 *      markets and farms, keeping a little gold in reserve.
 *   7. Train field regiments that counter the target's defenders. While the
 *      army is cheap to keep, this comes before any building but a government.
 * Training never lets upkeep outgrow income.
 */
export function nextAction(ctx: GameContext, real: GameState, factionId: FactionId): Action {
  // The AI plays under the same fog as the player: it decides using only the
  // enemy armies it can see. Its moves are worked out against the real state
  // so they're always legal.
  const visible = visibleTiles(ctx, real, factionId);
  const seen = fogged(real, factionId, visible);
  // A paused attack waits on it: one of its armies is attacked, or its own attack needs a stance.
  if (awaitingAttack(real) === factionId) return real.pendingAttack!.defender === factionId ? answerAction(ctx, real, seen) : pressAction(ctx, seen);
  // Soldiers per faction are on the scoreboard for everyone: taken from the real state.
  const soldiers = soldierTotals(real);
  const plan = assess(ctx, seen, factionId, soldiers);
  return (
    settleAction(ctx, seen, factionId) ??
    answerOfferAction(ctx, real, seen, factionId, plan, soldiers) ??
    capitalAction(ctx, seen, factionId) ??
    taxAction(ctx, seen, factionId, plan) ??
    disbandAction(ctx, seen, factionId, plan) ??
    mergeAction(seen, factionId) ??
    diplomacyAction(ctx, real, seen, factionId, plan, soldiers) ??
    attackAction(ctx, real, seen, factionId, plan, visible) ??
    gatherAction(ctx, real, seen, factionId) ??
    retreatAction(ctx, real, seen, factionId) ??
    rallyAction(ctx, real, seen, factionId, plan) ??
    escapeAction(ctx, real, seen, factionId) ??
    launchAction(ctx, real, seen, factionId, plan) ??
    reinforceAction(ctx, real, seen, factionId, plan) ??
    joinAction(ctx, real, seen, factionId, plan) ??
    voyageAction(ctx, real, seen, factionId, plan) ??
    advanceAction(ctx, real, seen, factionId, plan) ??
    trainingAction(ctx, seen, factionId, plan, "defense") ??
    boatTrainingAction(ctx, seen, factionId, plan) ??
    (armyIsCheap(ctx, seen, factionId) ? trainingAction(ctx, seen, factionId, plan, "field") : null) ??
    constructionAction(ctx, seen, factionId, plan) ??
    scoutAction(ctx, real, factionId, plan) ??
    diplomatTrainingAction(ctx, real, factionId, plan) ??
    watchtowerAction(ctx, real, factionId, plan) ??
    trainingAction(ctx, seen, factionId, plan, "field") ?? { type: "endTurn" }
  );
}

// ---- 0. Conquered cities, taxes and merging -------------------------------

/**
 * Decides the fate of a city just taken. Exterminating only pays for a few
 * turns, so it's for a faction that's nearly broke. A city with enemies near may
 * soon be lost (over a third are, within 25 turns), so it's enslaved: the gold and
 * people are safe whoever retakes it. A city that looks safe is occupied, which
 * pays best in the long run. With nowhere to send slaves, it's occupied anyway.
 */
function settleAction(ctx: GameContext, state: GameState, factionId: FactionId): Action | null {
  const city = unsettledCities(state, factionId)[0];
  if (!city) return null;
  const gold = getFaction(state, factionId)?.gold ?? 0;
  const others = citiesOf(state, factionId).length - 1;
  const atRisk = enemyRegimentsNear(ctx, state, factionId, city.tile) > 0;
  const choice = gold < AI.plunderWhenBelow ? "exterminate" : atRisk && others > 0 ? "enslave" : "occupy";
  return { type: "settleCity", cityId: city.id, choice };
}

/**
 * Moves the capital to the city that would raise the faction's order the
 * most, added up over all its cities, once that's at least AI.capitalMoveGain.
 * Moving is free; it comes before anything else that turn moves, and a move
 * is only worth making once, so the capital doesn't go back and forth.
 */
function capitalAction(ctx: GameContext, state: GameState, factionId: FactionId): Action | null {
  let best: { cityId: string; gain: number } | null = null;
  for (const city of citiesOf(state, factionId)) {
    if (!canMoveCapital(state, factionId, city.id).ok) continue;
    const gain = capitalMoveEffect(ctx, state, factionId, city.id).reduce((sum, e) => sum + e.moved - e.now, 0);
    if (gain >= AI.capitalMoveGain && (!best || gain > best.gain)) best = { cityId: city.id, gain };
  }
  return best ? { type: "moveCapital", cityId: best.cityId } : null;
}

/**
 * The tax rate the AI wants for a city, or null to leave it as it is. In
 * debt, or at war for a besieged city, every city pays high taxes. A city at
 * its capacity pays high taxes too: it can't grow anyway, so slower growth
 * costs nothing. Otherwise taxes come back to normal, once the treasury has
 * recovered from any debt. Order comes first: a city whose order would sink
 * below AI.orderFloor (into unrest) on normal taxes gets low taxes, and no
 * city is taxed high if that would push its order below the floor. High
 * taxes into Uneasy are still allowed: ×1.5 gold × the Uneasy cut beats
 * normal taxes, and high taxes are only wanted where growth doesn't matter.
 * `soldiers`, if given, stands in for the garrison (the peacetime economy
 * model has no armies).
 */
export function aiTaxRate(
  ctx: GameContext,
  state: GameState,
  city: City,
  gold: number,
  atWar: boolean,
  soldiers?: number,
): TaxRate | null {
  if (cityOrder(ctx, state, city, { taxRate: "normal", soldiers }).total < AI.orderFloor) return "low";
  const wanted = gold < 0 || atWar || city.population >= cityStats(ctx, state, city).capacity * AI.fullCity ? "high" : null;
  const highHolds = cityOrder(ctx, state, city, { taxRate: "high", soldiers }).total >= AI.orderFloor;
  if (wanted === "high") return highHolds ? "high" : "normal";
  if (city.taxRate === "low" || (city.taxRate === "high" && !highHolds)) return "normal";
  return gold > AI.recoveredGold ? "normal" : null;
}

/** Sets one city's taxes to what the AI wants for it (see aiTaxRate). */
function taxAction(ctx: GameContext, state: GameState, factionId: FactionId, plan: Assessment): Action | null {
  const gold = getFaction(state, factionId)?.gold ?? 0;
  for (const city of citiesOf(state, factionId)) {
    const wanted = aiTaxRate(ctx, state, city, gold, plan.relief !== null);
    if (wanted && wanted !== city.taxRate) return { type: "setTaxRate", cityId: city.id, rate: wanted };
  }
  return null;
}


/**
 * In debt with upkeep above income (taxes already raised by taxAction), the
 * AI disbands its costliest regiment, one at a time, choosing first among the
 * regiments beyond what its cities need. Without it, a one-city faction that
 * hired a mercenary while besieged stayed in debt for ever: nothing else cuts
 * upkeep. Not while relieving a besieged city, and never a general.
 */
function disbandAction(ctx: GameContext, state: GameState, factionId: FactionId, plan: Assessment): Action | null {
  if (plan.relief || (getFaction(state, factionId)?.gold ?? 0) >= 0) return null;
  if (factionIncome(ctx, state, factionId) >= factionUpkeep(state, factionId)) return null;
  const options = armiesOf(state, factionId).flatMap((army) => {
    const city = cityAt(state, army.tile);
    const keep = city?.owner === factionId ? plan.garrisonNeed.get(city.id) ?? 0 : 0;
    const spare = army.regiments.length - keep;
    return army.regiments
      .filter((r) => !r.general && canDisband(state, factionId, army.id, [r.id]).ok)
      .map((r) => ({ army, r, spare: spare > 0 }));
  });
  const best = options.sort((a, b) => Number(b.spare) - Number(a.spare) || regimentUpkeep(b.r) - regimentUpkeep(a.r))[0];
  return best ? { type: "disbandRegiments", armyId: best.army.id, regimentIds: [best.r.id] } : null;
}

/** Merge damaged regiments of the same type into fuller ones. It's free. */
function mergeAction(state: GameState, factionId: FactionId): Action | null {
  const army = armiesOf(state, factionId).find(canMerge);
  return army ? { type: "mergeRegiments", armyId: army.id } : null;
}

/**
 * The answer to an attack on one of its armies: withdraw, where it may, when
 * its chance of holding, by the battle panel's odds from its side and what it
 * can see, is under AI.withdrawBelow. Otherwise it fights, in a stance rolled
 * by how often each should be used (pickStance): it never looks at the stance
 * the attacker picked. Steady if it can't judge the odds.
 */
function answerAction(ctx: GameContext, real: GameState, seen: GameState): Action {
  const pending = seen.pendingAttack!;
  const odds = previewBattle(ctx, seen, pending.armyId, pending.regimentIds, pending.target);
  if (!odds) return { type: "answerAttack", choice: "fight", stance: "steady" };
  // Whether it may withdraw is a rule, checked on the real map, as moves are.
  const mayWithdraw = canWithdraw(ctx, { state: real, armyId: pending.armyId, regimentIds: pending.regimentIds, target: pending.target });
  if (mayWithdraw && 1 - odds.winChance < AI.withdrawBelow) return { type: "answerAttack", choice: "withdraw" };
  const stance = pickStance(odds.attackers, odds.defenders, odds.field, "defender", stanceRoll(seen, "defender"));
  return { type: "answerAttack", choice: "fight", stance };
}

/** Its stance for its own attack whose defender stands, by what it can see (pickStance). Steady if it can't judge. */
function pressAction(ctx: GameContext, seen: GameState): Action {
  const pending = seen.pendingAttack!;
  const odds = previewBattle(ctx, seen, pending.armyId, pending.regimentIds, pending.target);
  return { type: "pressAttack", stance: odds ? pickStance(odds.attackers, odds.defenders, odds.field, "attacker", stanceRoll(seen, "attacker")) : "steady" };
}

/**
 * The roll the AI picks a stance by, from 0 to 1: made from the game's dice
 * without using them up, and apart for each side, so an attacker's pick says
 * nothing about the defender's.
 */
function stanceRoll(state: GameState, side: "attacker" | "defender"): number {
  return createRng(mix(state.seed, state.rngState, side === "attacker" ? 1 : 2)).next();
}

// ---- 1. Attack ----------------------------------------------------------

function attackAction(
  ctx: GameContext,
  real: GameState,
  state: GameState,
  factionId: FactionId,
  plan: Assessment,
  visible: ReadonlySet<TileId>,
): Action | null {
  // Field armies first, so a captured city is taken by troops that aren't needed at home.
  const armies = [...armiesOf(state, factionId)].sort(
    (a, b) => Number(isHome(state, b, factionId)) - Number(isHome(state, a, factionId)),
  );

  for (const army of armies) {
    const regimentIds = usableRegiments(state, army, factionId, plan).map((r) => r.id);
    if (regimentIds.length === 0) continue;

    // Everything these regiments can hit this turn, marching up first if needed.
    for (const [target, via] of attackOptions(ctx, real, army, regimentIds)) {
      // Only foes: a faction at peace only if it's one the AI is willing to go to war with.
      const owner = armyAt(state, target)?.owner ?? cityAt(state, target)?.owner;
      if (owner && !plan.foes.has(owner)) continue;
      const defender = armyAt(state, target);
      // Only attack armies we can see. A city that looks empty may hide a garrison.
      if (!defender && armyAt(real, target) && !cityAt(state, target)) continue;
      if (!defender) {
        // A city out of sight may hide a garrison: march up and look before storming it.
        // Only a field army does: a garrison's few spare regiments marched out to look
        // about 350 times a game, then besieged with 1-3 regiments, and those small
        // sieges decided where the AI went to war. Scouts look instead, and spare
        // regiments stay home until they make up an army worth launching. Spares
        // on their way to the muster city don't look either.
        if (cityAt(state, target) && via !== army.tile && !visible.has(target)) {
          if (isHome(state, army, factionId) || army.regiments.length < AI.minLaunchRegiments) continue;
          return { type: "moveArmy", armyId: army.id, regimentIds, to: via };
        }
        return { type: "attack", armyId: army.id, regimentIds, target, via };
      }

      // Both whole sides, as they'd stand once the army has marched up: every
      // army of ours or theirs (that we can see) within a tile of either.
      const sides = battleSides(ctx, state, { ...army, tile: via }, regimentIds, target);
      // Who could flee if beaten: a stormed garrison can't, and fights to the last.
      const field = battlefieldFor(ctx, state, { ...army, tile: via }, sides, target);
      const strength = battleStrength(
        sides.attackers.flatMap((s) => s.regiments),
        sides.defenders.flatMap((s) => s.regiments),
        field,
      );
      // Whether to attack is judged with both sides Steady; then it picks its stance.
      if (strength.attacker > strength.defender * attackMarginFor(ctx, state, factionId, army, target)) {
        const stance = pickStance(
          sides.attackers.flatMap((s) => s.regiments),
          sides.defenders.flatMap((s) => s.regiments),
          field,
          "attacker",
          stanceRoll(state, "attacker"),
        );
        return { type: "attack", armyId: army.id, regimentIds, target, via, stance };
      }
    }
  }
  return null;
}

/**
 * How much stronger we need to be to attack. Defending our own cities comes
 * first: armies besieging one of them are attacked at even odds, and a
 * besieged garrison sallies at even odds, at poor odds once its city is close
 * to surrendering, and at any odds on its last turn (its garrison would be
 * destroyed anyway).
 */
function attackMarginFor(ctx: GameContext, state: GameState, factionId: FactionId, army: Army, target: TileId): number {
  const home = cityAt(state, army.tile);
  if (home && home.owner === factionId && home.besiegedBy) {
    if (home.supplies <= AI.lastStandTurns) return 0;
    return home.supplies <= AI.desperateTurns ? AI.desperateMargin : AI.sallyMargin;
  }
  const besieged = ctx.topology
    .neighbors(target)
    .map((t) => cityAt(state, t))
    .filter((c) => c !== undefined && c.owner === factionId && c.besiegedBy !== null);
  if (besieged.length === 0) return AI.attackMargin;
  // A city about to surrender is lost anyway: throw everything at its besiegers.
  return besieged.some((c) => c!.supplies <= AI.desperateTurns) ? AI.desperateMargin : AI.reliefMargin;
}

/** Whether an army is standing in one of our own cities. */
function isHome(state: GameState, army: Army, factionId: FactionId): boolean {
  return cityAt(state, army.tile)?.owner === factionId;
}

/**
 * Regiments an army can commit to an attack. Field armies use every regiment
 * that can move. A garrison only uses the ones it can spare, unless its city
 * is besieged, when it throws in everything. A stack attacks together, so if
 * any usable regiment is out of moves, it doesn't attack this turn.
 */
function usableRegiments(state: GameState, army: Army, factionId: FactionId, plan: Assessment) {
  const city = cityAt(state, army.tile);
  const home = city?.owner === factionId ? city : undefined;
  const keep = home && !home.besiegedBy ? plan.garrisonNeed.get(home.id) ?? 0 : 0;
  const ready = army.regiments.filter((r) => r.movementLeft > 0);
  return ready.slice(0, Math.max(0, army.regiments.length - keep));
}

// ---- 2. Gather ----------------------------------------------------------

/**
 * Brings straggling field armies together: one that can reach another of its
 * own this turn, with room for both, moves onto it and merges, the smaller
 * onto the larger (so two never chase each other). Besiegers hold their lines;
 * others come to them. Without it, stragglers left by a lost joint battle
 * marched on one by one and were beaten one by one.
 */
function gatherAction(ctx: GameContext, real: GameState, state: GameState, factionId: FactionId): Action | null {
  const armies = fieldArmies(state, factionId);
  const soldiers = (a: Army) => a.regiments.reduce((sum, r) => sum + r.soldiers, 0);
  const bySize = (a: Army, b: Army) =>
    a.regiments.length - b.regiments.length || soldiers(a) - soldiers(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  for (const army of [...armies].sort(bySize)) {
    if (!stackCanMove(army) || holdsSiege(ctx, state, army)) continue;
    const regimentIds = army.regiments.map((r) => r.id);
    const reach = reachableTiles(ctx, real, army, regimentIds);
    const host = armies.filter((b) => b !== army && bySize(b, army) > 0 && reach.has(b.tile)).sort(bySize).pop();
    if (host) return { type: "moveArmy", armyId: army.id, regimentIds, to: host.tile };
  }
  return null;
}

// ---- 2. Retreat ---------------------------------------------------------

/**
 * A field army falls back to its nearest city with room when a stronger enemy
 * stands next to it, or when it's battered (under AI.regroupBelow of full
 * strength): it goes home to refill rather than linger in enemy land.
 */
function retreatAction(ctx: GameContext, real: GameState, state: GameState, factionId: FactionId): Action | null {
  for (const army of fieldArmies(state, factionId)) {
    if (!stackCanMove(army)) continue;
    const outmatched = ctx.topology.neighbors(army.tile).some((tile) => {
      const enemy = armyAt(state, tile);
      if (!enemy || !atWar(state, factionId, enemy.owner)) return false;
      const s = battleStrength(enemy.regiments, army.regiments, battlefieldAt(state, army.tile));
      return s.attacker > s.defender * AI.retreatMargin;
    });
    if (!outmatched && !battered(army.regiments)) continue;

    const home = nearestCityWithRoom(ctx, state, factionId, army);
    if (!home) continue;
    const step = stepToward(ctx, real, state, army, army.regiments.map((r) => r.id), home);
    if (step) return { type: "moveArmy", armyId: army.id, regimentIds: army.regiments.map((r) => r.id), to: step };
  }
  return null;
}

// ---- 2b. Defend: the reserve rides out, generals ride away -------------------

/**
 * The strongest army at war with us that we can see within `radius` tiles of
 * a tile: the threat to a city there. Armies in their own cities don't count,
 * as in enemyRegimentsNear.
 */
function strongestThreat(ctx: GameContext, state: GameState, factionId: FactionId, tile: TileId, radius: number): Army | null {
  let best: Army | null = null;
  let most = 0;
  for (const army of Object.values(state.armies)) {
    if (!atWar(state, factionId, army.owner) || cityAt(state, army.tile)?.owner === army.owner) continue;
    if (ctx.topology.distance(army.tile, tile) > radius) continue;
    const soldiers = army.regiments.reduce((n, r) => n + r.soldiers, 0);
    if (soldiers > most || (soldiers === most && best !== null && army.id < best.id)) {
      best = army;
      most = soldiers;
    }
  }
  return best;
}

/** The chance an army takes a city by storm from these defenders (1 with none), the garrison fighting to the last. */
function stormOdds(state: GameState, attackers: readonly Regiment[], defenders: readonly Regiment[], cityTile: TileId): number {
  if (defenders.length === 0) return 1;
  const field = { ...battlefieldAt(state, cityTile), escapes: { attackers: attackers.map(() => true), defenders: defenders.map(() => false) } };
  return estimateBattle(attackers, defenders, field, state.rngState);
}

/**
 * The reserve rides out (docs/proposals/ai-defence.md, choice 4): regiments
 * kept in the reserve city beyond its own garrison go to one of our cities
 * that an army at war within AI.rallyRadius would take (odds AI.abandonAt or
 * better), if they can reach it this turn and with them it would hold. The
 * most threatened city first. Only this turn's reach: field armies are
 * re-aimed every turn (advanceAction), so a longer ride would be pulled away.
 */
function rallyAction(ctx: GameContext, real: GameState, state: GameState, factionId: FactionId, plan: Assessment): Action | null {
  const home = plan.reserve;
  if (!home || home.besiegedBy) return null;
  const army = armyAt(real, home.tile);
  if (!army || army.owner !== factionId) return null;
  const keep = Math.max(0, (plan.garrisonNeed.get(home.id) ?? 0) - AI.reserveRegiments);
  const ready = army.regiments
    .filter((r) => r.movementLeft > 0 && !r.general)
    .sort((a, b) => b.soldiers - a.soldiers || (a.id < b.id ? -1 : 1));
  const spare = Math.min(ready.length, army.regiments.length - keep);
  if (spare <= 0) return null;

  const threatened = citiesOf(state, factionId)
    .filter((c) => c.id !== home.id && !c.besiegedBy)
    .map((city) => ({ city, threat: strongestThreat(ctx, state, factionId, city.tile, AI.rallyRadius) }))
    .filter((t): t is { city: City; threat: Army } => t.threat !== null)
    .sort((a, b) => b.threat.regiments.length - a.threat.regiments.length || (a.city.id < b.city.id ? -1 : 1));
  for (const { city, threat } of threatened) {
    const garrison = armyAt(real, city.tile);
    const holding = garrison?.owner === factionId ? garrison.regiments : [];
    const room = ARMY_RULES.maxRegiments - holding.length;
    if (room <= 0) continue;
    const group = ready.slice(0, Math.min(spare, room));
    if (!reachableTiles(ctx, real, army, group.map((r) => r.id)).has(city.tile)) continue;
    if (stormOdds(state, threat.regiments, holding, city.tile) < AI.abandonAt) continue; // it holds alone
    if (stormOdds(state, threat.regiments, [...holding, ...group], city.tile) >= AI.abandonAt) continue; // lost anyway
    return { type: "moveArmy", armyId: army.id, regimentIds: group.map((r) => r.id), to: city.tile };
  }
  return null;
}

/**
 * A general rides out of a garrison that can't hold (docs/proposals/ai-defence.md,
 * choice 1): an army at war within AI.escapeRadius (about a day's march, since
 * an army marches and storms in one turn) would take the city with odds
 * AI.abandonAt or better. His bodyguard leaves for the nearest of our cities
 * (not besieged) or field armies he can reach this turn with room for him,
 * farther from that army than the city is, or a city that would hold against
 * it with him inside. With nowhere to go, he stays. A
 * besieged garrison can't leave its walls. The city may fall, but he lives to
 * take it back.
 */
function escapeAction(ctx: GameContext, real: GameState, state: GameState, factionId: FactionId): Action | null {
  for (const city of citiesOf(state, factionId)) {
    if (city.besiegedBy) continue;
    const garrison = armyAt(real, city.tile);
    if (!garrison || garrison.owner !== factionId) continue;
    const guards = garrison.regiments.filter((r) => r.general && r.movementLeft > 0);
    if (guards.length === 0) continue;
    const threat = strongestThreat(ctx, state, factionId, city.tile, AI.escapeRadius);
    if (!threat || stormOdds(state, threat.regiments, garrison.regiments, city.tile) < AI.abandonAt) continue;
    const ids = guards.map((r) => r.id);
    const danger = ctx.topology.distance(threat.tile, city.tile);
    let best: TileId | null = null;
    let bestDistance = Infinity;
    for (const tile of reachableTiles(ctx, real, garrison, ids).keys()) {
      if (tile === city.tile) continue;
      const there = armyAt(real, tile);
      const ownCity = cityAt(real, tile);
      const safeCity = ownCity?.owner === factionId && !ownCity.besiegedBy;
      if (!safeCity && there?.owner !== factionId) continue;
      if (there && (there.owner !== factionId || there.regiments.length + ids.length > ARMY_RULES.maxRegiments)) continue;
      // Safe: farther from the threat, or a city that would hold against it with him in it.
      const holds = safeCity && stormOdds(state, threat.regiments, [...(there?.regiments ?? []), ...guards], tile) < AI.abandonAt;
      if (ctx.topology.distance(threat.tile, tile) <= danger && !holds) continue;
      const d = ctx.topology.distance(city.tile, tile);
      if (d < bestDistance || (d === bestDistance && best !== null && tile < best)) {
        best = tile;
        bestDistance = d;
      }
    }
    if (best) return { type: "moveArmy", armyId: garrison.id, regimentIds: ids, to: best };
  }
  return null;
}

/** Whether regiments are down to under AI.regroupBelow of their full strength, all together. */
function battered(regiments: readonly Regiment[]): boolean {
  const soldiers = regiments.reduce((sum, r) => sum + r.soldiers, 0);
  const full = regiments.reduce((sum, r) => sum + regimentSize(r.unit), 0);
  return soldiers < full * AI.regroupBelow;
}

function nearestCityWithRoom(ctx: GameContext, state: GameState, factionId: FactionId, army: Army): TileId | null {
  let best: TileId | null = null;
  let bestDistance = Infinity;
  for (const city of citiesOf(state, factionId)) {
    if (city.besiegedBy) continue; // sealed: no one gets in
    const there = armyAt(state, city.tile);
    if (there && there.regiments.length + army.regiments.length > ARMY_RULES.maxRegiments) continue;
    const d = ctx.topology.distance(city.tile, army.tile);
    if (d < bestDistance) {
      best = city.tile;
      bestDistance = d;
    }
  }
  return best;
}

// ---- 3. Launch ----------------------------------------------------------

function launchAction(ctx: GameContext, real: GameState, state: GameState, factionId: FactionId, plan: Assessment): Action | null {
  if (plan.relief) {
    const order = launchRelief(ctx, real, state, factionId, plan);
    if (order) return order;
  }
  const { muster } = plan;
  if (!plan.target || !muster) return null;

  // The muster city first, then any other with enough to spare, or regiments
  // left behind when the target changes would sit there for the rest of the game.
  const others = citiesOf(state, factionId).filter((c) => c.id !== muster.id);
  for (const city of [muster, ...others]) {
    const army = armyAt(state, city.tile);
    if (!army || army.owner !== factionId) continue;
    // Near a siege of ours, its regiments are for the relief.
    if (city.besiegedBy || nearRelief(ctx, plan, city.tile)) continue;
    const target = frontFor(ctx, state, plan, city.tile) ?? plan.target;

    const keep = plan.garrisonNeed.get(city.id) ?? 0;
    const surplus = army.regiments.length - keep;
    if (surplus < AI.minLaunchRegiments) continue;

    // Send the regiments best suited to the target's defenders, led by the
    // city's general if it has one (he's wasted sitting in a garrison); the rest stay home.
    const defenders = armyAt(state, target.tile);
    // Battered regiments stay home until they're refilled: sent out, they'd only turn back.
    const ready = army.regiments
      .filter((r) => r.movementLeft > 0 && !battered([r]))
      .sort((a, b) => Number(Boolean(b.general)) - Number(Boolean(a.general)) ||
        (defenders ? regimentStrengthAgainst(b, defenders) - regimentStrengthAgainst(a, defenders) : 0));
    const group = ready.slice(0, surplus);
    if (group.length < AI.minLaunchRegiments) continue;

    // Big enough to hold its ground if the defenders sally out against it in the open.
    if (defenders) {
      // A besieged garrison that sallies has nowhere to flee: it fights to the last.
      const sally = battleStrength(defenders.regiments, group, {
        defenseBonus: 0,
        openGround: true,
        escapes: { attackers: defenders.regiments.map(() => false), defenders: group.map(() => true) },
      });
      if (sally.attacker * AI.launchMargin > sally.defender) continue;
    }

    const regimentIds = group.map((r) => r.id);
    const step = stepToward(ctx, real, state, army, regimentIds, target.tile);
    if (step) return { type: "moveArmy", armyId: army.id, regimentIds, to: step };
  }
  return null;
}

/**
 * Gathers spare regiments in the muster city: a city's regiments beyond its
 * garrison need, too few to launch on their own, march there however far it
 * is, across open ground if need be (advanceAction keeps a small field army
 * heading there, not at the target). Without it a fifth of the AI's regiments
 * sat stranded in cities that didn't need them, mostly left behind when the
 * muster city moved; letting them stop only in our own cities still stranded
 * a quarter. They leave only if the muster city has room for them. Generals
 * are left to joinAction. Not while relieving a besieged city.
 */
function reinforceAction(ctx: GameContext, real: GameState, state: GameState, factionId: FactionId, plan: Assessment): Action | null {
  const { muster } = plan;
  if (plan.relief || !muster) return null;
  const room = ARMY_RULES.maxRegiments - (armyAt(state, muster.tile)?.regiments.length ?? 0);
  // A city raising an army of its own keeps its regiments until they launch.
  const target = plan.target ?? plan.prospect;
  const raising = new Set(target ? extraMusters(ctx, state, factionId, plan.fronts.length > 0 ? plan.fronts : [target], muster).map((c) => c.id) : []);
  for (const city of citiesOf(state, factionId)) {
    if (city.id === muster.id || raising.has(city.id) || city.besiegedBy) continue;
    const army = armyAt(state, city.tile);
    if (!army || army.owner !== factionId) continue;
    const spare = army.regiments.length - (plan.garrisonNeed.get(city.id) ?? 0);
    if (spare <= 0 || spare >= AI.minLaunchRegiments) continue;
    const group = army.regiments.filter((r) => r.movementLeft > 0 && !r.general && !battered([r])).slice(0, spare);
    if (group.length === 0 || group.length > room) continue;
    const regimentIds = group.map((r) => r.id);
    const step = stepToward(ctx, real, state, army, regimentIds, muster.tile);
    if (step) return { type: "moveArmy", armyId: army.id, regimentIds, to: step };
  }
  return null;
}

/**
 * Sends a relief force from the city nearest a besieged one: everything
 * beyond a minimal garrison (even at the capital), a regiment at a time if
 * need be, so help is always on the way.
 */
function launchRelief(ctx: GameContext, real: GameState, state: GameState, factionId: FactionId, plan: Assessment): Action | null {
  const { relief } = plan;
  if (!relief?.muster) return null;
  const army = armyAt(state, relief.muster.tile);
  if (!army || army.owner !== factionId) return null;

  const group = army.regiments.filter((r) => r.movementLeft > 0).slice(0, Math.max(0, army.regiments.length - AI.baseGarrison));
  if (group.length === 0) return null;
  const regimentIds = group.map((r) => r.id);
  const step = stepToward(ctx, real, state, army, regimentIds, relief.city.tile);
  return step ? { type: "moveArmy", armyId: army.id, regimentIds, to: step } : null;
}

/**
 * A general sitting in a garrison (raised there, or fled into it) rides out
 * to lead a field army without one, but only one he can reach this turn, so
 * he's never left alone in the open, and only if the garrison keeps what its
 * city needs without him. The biggest such army gets him.
 */
function joinAction(ctx: GameContext, real: GameState, state: GameState, factionId: FactionId, plan: Assessment): Action | null {
  const leaderless = fieldArmies(state, factionId).filter((a) => !hasGeneral(a) && a.regiments.length < ARMY_RULES.maxRegiments);
  if (leaderless.length === 0) return null;
  for (const city of citiesOf(state, factionId)) {
    const garrison = armyAt(state, city.tile);
    if (!garrison || garrison.owner !== factionId || city.besiegedBy) continue;
    if (garrison.regiments.length - 1 < (plan.garrisonNeed.get(city.id) ?? 0)) continue;
    const general = garrison.regiments.find((r) => r.general && r.movementLeft > 0 && !r.pinned);
    if (!general) continue;
    const reach = reachableTiles(ctx, real, garrison, [general.id]);
    const target = leaderless
      .filter((a) => reach.has(a.tile))
      .sort((a, b) => b.regiments.length - a.regiments.length)[0];
    if (!target) continue;
    if (!canMove(ctx, real, factionId, garrison.id, [general.id], target.tile).ok) continue;
    return { type: "moveArmy", armyId: garrison.id, regimentIds: [general.id], to: target.tile };
  }
  return null;
}

// ---- 4. Advance ---------------------------------------------------------

/**
 * Moves field armies: those near a besieged city of ours (AI.reliefRadius) go
 * to it. Of the others, armies too small to launch regroup in the muster city,
 * the rest besiege or march on the nearest target, or come home if there's none.
 */
function advanceAction(ctx: GameContext, real: GameState, state: GameState, factionId: FactionId, plan: Assessment): Action | null {
  if (plan.relief) {
    // Field armies near the besieged city march to it; attacks on the besiegers come from attackAction.
    const goal = plan.relief.city.tile;
    for (const army of fieldArmies(state, factionId)) {
      if (!nearRelief(ctx, plan, army.tile) || !stackCanMove(army) || ctx.topology.distance(army.tile, goal) <= 1) continue;
      const regimentIds = army.regiments.map((r) => r.id);
      const step = stepToward(ctx, real, state, army, regimentIds, goal);
      if (step) return { type: "moveArmy", armyId: army.id, regimentIds, to: step };
    }
  }

  for (const army of fieldArmies(state, factionId)) {
    if (nearRelief(ctx, plan, army.tile)) continue;
    const front = frontFor(ctx, state, plan, army.tile);
    // Too small to campaign alone (spares on their way, or what's left of a
    // beaten army): it regroups in the muster city and goes out with the next
    // launch, rather than trickle at the target. A siege it holds, it keeps.
    if (plan.muster && army.regiments.length < AI.minLaunchRegiments && !holdsSiege(ctx, state, army)) {
      if (!stackCanMove(army)) continue;
      const regimentIds = army.regiments.map((r) => r.id);
      const step = stepToward(ctx, real, state, army, regimentIds, plan.muster.tile);
      if (step) return { type: "moveArmy", armyId: army.id, regimentIds, to: step };
      continue;
    }
    // Declaring a siege doesn't need movement, so check that first.
    if (front && canBesiege(ctx, real, factionId, army.id, front.tile).ok) {
      return { type: "besiege", armyId: army.id, target: front.tile };
    }
    if (!stackCanMove(army) || waitsForFleet(ctx, state, army, plan)) continue;
    const regimentIds = army.regiments.map((r) => r.id);

    if (!front) {
      // Nothing worth attacking: come home and help defend.
      const home = nearestCityWithRoom(ctx, state, factionId, army);
      const step = home ? stepToward(ctx, real, state, army, regimentIds, home) : null;
      if (step) return { type: "moveArmy", armyId: army.id, regimentIds, to: step };
      continue;
    }

    // Already next to the target (and besieging it): wait for it to surrender or for the odds to turn.
    if (ctx.topology.neighbors(army.tile).includes(front.tile)) continue;
    const step = stepToward(ctx, real, state, army, regimentIds, front.tile);
    if (step) return { type: "moveArmy", armyId: army.id, regimentIds, to: step };
  }
  return null;
}

/** Armies standing outside our own cities. */
function fieldArmies(state: GameState, factionId: FactionId): Army[] {
  return armiesOf(state, factionId).filter((a) => cityAt(state, a.tile)?.owner !== factionId);
}

/**
 * The reachable tile that gets these regiments closest to `goal`, if any gets
 * them closer at all. The route is planned around the enemies we can see;
 * the tiles we can actually reach come from the real state, so the move is
 * always legal.
 */
function stepToward(
  ctx: GameContext,
  real: GameState,
  seen: GameState,
  army: Army,
  regimentIds: readonly RegimentId[],
  goal: TileId,
): TileId | null {
  const cost = costToTarget(ctx, seen, goal, army.owner);
  const here = cost.get(army.tile) ?? Infinity;
  let best: TileId | null = null;
  let bestCost = here;
  for (const tile of reachableTiles(ctx, real, army, regimentIds).keys()) {
    const c = cost.get(tile) ?? Infinity;
    if (c < bestCost) {
      best = tile;
      bestCost = c;
    }
  }
  return best;
}

// ---- 5. Train -----------------------------------------------------------

/**
 * The cities besides the muster city where a faction with gold to spare raises
 * field regiments: one for every AI.citiesPerExtraMuster it holds, of those with
 * a unit building and the people, the nearest to a target first (a better
 * unit building is worth a longer march, as for the muster city).
 */
export function extraMusters(ctx: GameContext, state: GameState, factionId: FactionId, targets: readonly City[], muster: City): City[] {
  const cities = citiesOf(state, factionId);
  const count = Math.floor(cities.length / AI.citiesPerExtraMuster);
  if (count < 1 || (getFaction(state, factionId)?.gold ?? 0) < AI.extraMusterGold) return [];
  if (factionUpkeep(state, factionId) >= factionIncome(ctx, state, factionId) * AI.extraMusterUpkeepShare) return [];
  const land = landmasses(ctx, state.tiles);
  const yard = (c: City) => Math.max(c.buildings.barracks, c.buildings.archeryRange, c.buildings.stables);
  const march = (c: City) => Math.min(...targets.map((t) => ctx.topology.distance(c.tile, t.tile))) - (yard(c) - 1) * AI.musterTilesPerTier;
  return cities
    .filter((c) => c.id !== muster.id && !c.besiegedBy && land.get(c.tile) === land.get(targets[0].tile) && yard(c) > 0 && c.population >= AI.minRecruitPopulation)
    .sort((a, b) => march(a) - march(b))
    .slice(0, count);
}

/**
 * Training in two phases: "defense" (relief forces, replenishing and
 * garrisons, which come before building) and "field" (regiments for the
 * campaign, which come after it).
 */
function trainingAction(
  ctx: GameContext,
  state: GameState,
  factionId: FactionId,
  plan: Assessment,
  phase: "defense" | "field",
): Action | null {
  const faction = getFaction(state, factionId);
  if (!faction || faction.gold <= 0) return null;
  const spareIncome = factionIncome(ctx, state, factionId) * (1 - AI.upkeepHeadroom) - factionUpkeep(state, factionId);

  const regimentsAt = (tile: TileId) => {
    const army = armyAt(state, tile);
    return army && army.owner === factionId ? army.regiments.length : 0;
  };

  // A besieged city comes first: raise a relief force that counters the besiegers, whatever the upkeep.
  const { relief } = plan;
  if (phase === "defense" && relief?.muster) {
    const main = relief.besiegers.sort((a, b) => b.regiments.length - a.regiments.length)[0];
    const unit = trainAgainst(cityCulture(state, relief.muster), relief.muster, main) ?? leastRepresented(state, relief.muster, armyAt(state, relief.muster.tile));
    const order = unitOrMilitia(ctx, state, factionId, relief.muster.id, unit) ?? hireAction(ctx, state, factionId, relief.muster.id, unit);
    if (order) return order;
  }

  // Bring battered garrisons back to strength before training new regiments:
  // queue every badly damaged regiment in the city (all are retrained by next turn).
  for (const city of phase === "defense" ? citiesOf(state, factionId) : []) {
    const army = armyAt(state, city.tile);
    if (army?.owner !== factionId) continue;
    const queued = new Set(city.recruitQueue.flatMap((o) => (o.kind === "retrain" ? [o.regimentId] : [])));
    const battered = army.regiments
      .filter((r) => !r.mercenary && !r.general && r.soldiers <= regimentSize(r.unit) / 2 && !queued.has(r.id) && unitUnlocked(cityCulture(state, city), city, r.unit, r.tier))
      .map((r) => r.id);
    if (battered.length > 0 && canRetrain(state, factionId, city.id, battered).ok) {
      return { type: "replenish", cityId: city.id, regimentIds: battered };
    }
  }

  // Mercenaries are topped up where they stand, from the territory's supply,
  // when half a regiment's worth is missing and the gold leaves the reserve.
  for (const army of phase === "defense" ? armiesOf(state, factionId) : []) {
    const missing = army.regiments.some((r) => r.mercenary && r.soldiers <= regimentSize(r.unit) / 2);
    if (!missing || !canTopUp(state, factionId, army.id).ok) continue;
    const gold = getFaction(state, factionId)?.gold ?? 0;
    if (gold - topUpPlan(state, army).gold >= AI.buildReserve) return { type: "topUpMercenaries", armyId: army.id };
  }

  // Saving for a government building: no new regiments, once it has the bare minimum of an army.
  const regiments = allArmiesOf(state, factionId).reduce((sum, a) => sum + a.regiments.length, 0);
  if (regiments >= citiesOf(state, factionId).length * AI.regimentsBeforeGovernment && governmentToSave(state, factionId)) return null;

  // Garrisons first, most short-handed city first. Each city trains one regiment a turn.
  const cities = citiesOf(state, factionId)
    .map((city) => ({ city, deficit: (plan.garrisonNeed.get(city.id) ?? 0) - regimentsAt(city.tile) }))
    .filter((c) => c.deficit > 0)
    .sort((a, b) => b.deficit - a.deficit);

  for (const { city } of phase === "defense" ? cities : []) {
    const unit = counterToNearestEnemy(ctx, state, city);
    // An empty or threatened city gets its garrison even if upkeep is tight.
    const emergency = regimentsAt(city.tile) === 0 || enemyRegimentsNear(ctx, state, factionId, city.tile) > 0;
    if (!emergency && city.population < AI.minRecruitPopulation) continue;
    if (emergency) {
      const order = unitOrMilitia(ctx, state, factionId, city.id, unit) ?? hireAction(ctx, state, factionId, city.id, unit);
      if (order) return order;
      continue;
    }
    const tier = affordableTier(ctx, state, factionId, city.id, unit, spareIncome);
    if (tier) {
      return { type: "trainRegiment", cityId: city.id, unit, tier };
    }
  }

  if (phase === "defense") return null;
  if (!armyIsCheap(ctx, state, factionId) && savingForBuilding(ctx, state, factionId)) return null;

  // Then a field regiment at the muster city, countering the target's defenders
  // (or, at peace, those of the neighbour it means to be strong enough to fight).
  const target = plan.target ?? plan.prospect;
  const { muster } = plan;
  if (target && muster && regimentsAt(muster.tile) < ARMY_RULES.maxRegiments && muster.population >= AI.minRecruitPopulation) {
    // Counter the garrison if we can see it; otherwise build a balanced stack.
    const unit = trainAgainst(cityCulture(state, muster), muster, armyAt(state, target.tile)) ?? leastRepresented(state, muster, armyAt(state, muster.tile));
    const tier = affordableTier(ctx, state, factionId, muster.id, unit, spareIncome);
    if (tier) {
      return { type: "trainRegiment", cityId: muster.id, unit, tier };
    }
  }

  // A rich empire raises more armies in other cities, which march out on their own.
  if (target && muster) {
    for (const city of extraMusters(ctx, state, factionId, plan.fronts.length > 0 ? plan.fronts : [target], muster)) {
      if (regimentsAt(city.tile) >= ARMY_RULES.maxRegiments) continue;
      const unit = trainAgainst(cityCulture(state, city), city, armyAt(state, target.tile)) ?? leastRepresented(state, city, armyAt(state, city.tile));
      const tier = affordableTier(ctx, state, factionId, city.id, unit, spareIncome);
      if (tier) return { type: "trainRegiment", cityId: city.id, unit, tier };
    }
  }
  return null;
}

// ---- 6. Build ------------------------------------------------------------

/**
 * Whether the army comes before optional buildings: its upkeep is a small share
 * of income, there's gold to spare, and no government building is being saved for.
 */
function armyIsCheap(ctx: GameContext, state: GameState, factionId: FactionId): boolean {
  if ((getFaction(state, factionId)?.gold ?? 0) < AI.armyFirstGold) return false;
  if (governmentToSave(state, factionId)) return false;
  return factionUpkeep(state, factionId) < factionIncome(ctx, state, factionId) * AI.armyUpkeepShare;
}

/**
 * Whether to hold back field training to save for a building: when the army
 * is already a decent size, and some city has a building it could start but
 * for the gold, that the treasury would cover within a few turns of income.
 */
function savingForBuilding(ctx: GameContext, state: GameState, factionId: FactionId): boolean {
  const regiments = allArmiesOf(state, factionId).reduce((sum, a) => sum + a.regiments.length, 0);
  const cities = citiesOf(state, factionId);
  if (regiments < cities.length * AI.regimentsBeforeSaving) return false;

  const faction = getFaction(state, factionId);
  if (!faction) return false;
  const income = Math.max(1, factionIncome(ctx, state, factionId) - factionUpkeep(state, factionId));
  // Pretend the treasury is full, to ask "could it be built, gold aside?"
  const rich = updateFaction(state, factionId, (f) => ({ ...f, gold: Number.MAX_SAFE_INTEGER }));
  return cities.some((city) =>
    aiBuildOrder(ctx, state, city.id, false).some((building) => {
      const next = nextLevel(city, building);
      if (!next || faction.gold >= next.def.cost + AI.buildReserve) return false;
      return next.def.cost - faction.gold <= income * AI.savingTurns && canBuild(rich, factionId, city.id, building).ok;
    }),
  );
}


/**
 * The order the AI builds in a city: government, farms, the unit buildings
 * (barracks, archery range, stables), a mine (only with enough hills or
 * mountains to dig), a port (only with sea), walls, then roads. With enemies
 * near, walls come first. Farms come before the military buildings so the
 * economy isn't starved early. Roads move up beside the port when the city
 * borders one of its owner's other cities, since then they carry trade. The
 * market multiplies only trade, so it comes after the trade buildings, and
 * only once the city has a trade route to multiply. A temple comes just
 * before the market where the city's order without its garrison is under
 * Content: paid once, it saves soldiers' upkeep every turn.
 */
export function aiBuildOrder(ctx: GameContext, state: GameState, cityId: CityId, threatened: boolean): BuildingType[] {
  const city = state.cities[cityId];
  const mine: BuildingType[] = mineableTiles(state, cityId) >= BUILDING_EFFECTS.mineMinTiles ? ["mine"] : [];
  const trades = city.landNeighbours.some((id) => state.cities[id]?.owner === city.owner);
  const port: BuildingType[] = city.coast > 0 ? ["port"] : [];
  const trade: BuildingType[] = trades ? [...port, "roads"] : port;
  const late: BuildingType[] = trades ? [] : ["roads"];
  const military: BuildingType[] = ["barracks", "archeryRange", "stables"];
  const market: BuildingType[] = tradeRoutes(state, city).length > 0 ? ["market"] : [];
  const temple: BuildingType[] = cityOrder(ctx, state, city, { soldiers: 0 }).total < ORDER.bands.content ? ["temple"] : [];
  return threatened
    ? ["walls", "government", "farms", ...military, ...mine, ...trade, ...temple, ...market, ...late]
    : ["government", "farms", ...military, ...mine, ...trade, ...temple, ...market, "walls", ...late];
}

/**
 * The city the AI is saving to raise the government of: its cheapest one with
 * the people for the next level and none already queued. Null if none is
 * ready, or any of its cities is besieged: then every coin goes to the war.
 *
 * Without this the AI never advanced its cities. Forums and Senates cost more
 * than other buildings, so it always bought something cheaper first (3% of its
 * gold went on them, with 20 cities at turn 100 ready for their next level).
 */
export function governmentToSave(state: GameState, factionId: FactionId): City | null {
  const cities = citiesOf(state, factionId);
  if (cities.some((c) => c.besiegedBy)) return null;
  const cost = (c: City) => nextLevel(c, "government")?.def.cost ?? Infinity;
  const ready = cities.filter(
    (c) => buildingAvailable(state, c.id, "government") && !c.constructionQueue.some((q) => q.building === "government"),
  );
  return ready.length > 0 ? ready.reduce((best, c) => (cost(c) < cost(best) ? c : best)) : null;
}

function constructionAction(ctx: GameContext, state: GameState, factionId: FactionId, plan: Assessment): Action | null {
  const gold = getFaction(state, factionId)?.gold ?? 0;
  // At war for a city, the army's gold comes first, and only the rest is built with.
  const reserve = plan.relief ? AI.siegeReserve : AI.buildReserve;

  const saving = governmentToSave(state, factionId);
  if (saving) {
    const cost = nextLevel(saving, "government")!.def.cost;
    const affordable = gold >= cost + reserve && canBuild(state, factionId, saving.id, "government").ok;
    return affordable ? { type: "build", cityId: saving.id, building: "government" } : null;
  }

  for (const city of citiesOf(state, factionId)) {
    if (city.constructionQueue.length > 0 || city.besiegedBy) continue;
    const threatened = enemyRegimentsNear(ctx, state, factionId, city.tile) > 0;
    for (const building of aiBuildOrder(ctx, state, city.id, threatened)) {
      const next = nextLevel(city, building);
      if (!next || gold < next.def.cost + reserve) continue;
      if (canBuild(state, factionId, city.id, building).ok) return { type: "build", cityId: city.id, building };
    }
  }
  return null;
}

/**
 * Scouting, once its buildings are seen to: a scout rides to a few tiles from
 * the target city, to see its garrison before the army arrives. It keeps
 * AI.baseScouts plus one per AI.citiesPerExtraScout cities, trained in the
 * city nearest the target when the gold and upkeep allow and no city needs
 * relieving. Checked against the real state, so the orders are always valid.
 * A faction in debt, or whose income doesn't cover its upkeep, dismisses them.
 */
function scoutAction(ctx: GameContext, real: GameState, factionId: FactionId, plan: Assessment): Action | null {
  // Scouts can't die, so a collapsing faction would pay for them for ever: it sends them home.
  const scouts = scoutsOf(real, factionId);
  const broke = (getFaction(real, factionId)?.gold ?? 0) < 0 || factionIncome(ctx, real, factionId) < factionUpkeep(real, factionId);
  if (broke && scouts.length > 0) return { type: "dismissScout", scoutId: scouts[0].id };

  const target = plan.target;
  if (!target) return null;
  const from = (tile: TileId) => ctx.topology.distance(tile, target.tile);

  for (const scout of scouts) {
    // One ride a turn: the target can change after every action, and chasing it wastes the turn's actions.
    if (scout.movementLeft < SCOUT.movement || from(scout.tile) <= AI.scoutStandoff) continue;
    const here = from(scout.tile);
    const tiles = [...reachableScoutTiles(ctx, real, scout).keys()].filter((t) => from(t) >= AI.scoutStandoff && from(t) < here);
    if (tiles.length === 0) continue;
    const to = tiles.reduce((best, t) => (from(t) < from(best) ? t : best));
    return { type: "moveScout", scoutId: scout.id, to };
  }

  if (plan.relief || governmentToSave(real, factionId)) return null;
  const cities = citiesOf(real, factionId);
  const queued = cities.reduce((n, c) => n + c.recruitQueue.filter((o) => o.kind === "scout").length, 0);
  if (scouts.length + queued >= AI.baseScouts + Math.floor(cities.length / AI.citiesPerExtraScout)) return null;
  const gold = getFaction(real, factionId)?.gold ?? 0;
  if (gold < SCOUT.cost + AI.buildReserve) return null;
  const spareIncome = factionIncome(ctx, real, factionId) * (1 - AI.upkeepHeadroom) - factionUpkeep(real, factionId);
  if (spareIncome < SCOUT.upkeep) return null;
  const able = cities.filter((c) => canTrainScout(real, factionId, c.id).ok);
  if (able.length === 0) return null;
  const nearest = able.reduce((best, c) => (from(c.tile) < from(best.tile) ? c : best));
  return { type: "trainScout", cityId: nearest.id };
}

/**
 * A watchtower for a border city, once its buildings are seen to: in the
 * region of each city whose land meets another faction's, up to
 * AI.watchtowersPerBorderCity towers, on the tile nearest the closest foreign
 * city, to see what's coming. Checked against the real state (towers and
 * cities are never hidden, but an enemy army in the fog could stand on the
 * tile), so the order is always valid. Not while relieving a besieged city.
 */
function watchtowerAction(ctx: GameContext, real: GameState, factionId: FactionId, plan: Assessment): Action | null {
  if (plan.relief || governmentToSave(real, factionId)) return null;
  const gold = getFaction(real, factionId)?.gold ?? 0;
  if (gold < WATCHTOWER.cost + AI.buildReserve) return null;
  const foreign = Object.values(real.cities).filter((c) => c.owner !== factionId);
  if (foreign.length === 0) return null;
  const owned = towersOf(real, factionId);

  const regionTiles = new Map<string, TileId[]>();
  for (const [tile, cityId] of Object.entries(real.regions)) {
    if (real.cities[cityId]?.owner !== factionId) continue;
    const list = regionTiles.get(cityId) ?? [];
    list.push(tile);
    regionTiles.set(cityId, list);
  }

  for (const city of citiesOf(real, factionId)) {
    if (city.besiegedBy) continue;
    const tiles = regionTiles.get(city.id) ?? [];
    if (owned.filter((t) => real.regions[t] === city.id).length >= AI.watchtowersPerBorderCity) continue;
    const border = tiles.some((tile) =>
      ctx.topology.neighbors(tile).some((n) => {
        const other = regionOwner(real, n);
        return other !== undefined && other !== factionId;
      }),
    );
    if (!border) continue;
    const enemy = foreign.reduce((best, c) =>
      ctx.topology.distance(city.tile, c.tile) < ctx.topology.distance(city.tile, best.tile) ? c : best,
    );
    let pick: TileId | null = null;
    let pickDistance = Infinity;
    for (const tile of tiles) {
      const d = ctx.topology.distance(tile, enemy.tile);
      if (d < pickDistance && canBuildWatchtower(real, factionId, tile).ok) {
        pick = tile;
        pickDistance = d;
      }
    }
    if (pick) return { type: "buildWatchtower", tile: pick };
  }
  return null;
}

/**
 * Of the unit types a city can train, the one with the fewest soldiers in an
 * army, to keep stacks mixed (the cheapest, for an empty army).
 */
function leastRepresented(state: GameState, city: City, army: Army | undefined): UnitType {
  const totals = new Map<UnitType, number>(bestTierUnits(cityCulture(state, city), city).map((t) => [t, 0]));
  for (const r of army?.regiments ?? []) if (totals.has(r.unit)) totals.set(r.unit, totals.get(r.unit)! + r.soldiers);
  return [...totals].sort((a, b) => a[1] - b[1])[0][0];
}

/**
 * An order to train a unit in an emergency, whatever the upkeep: at the best
 * tier the gold allows, or militia if the unit can't be afforded at all. Help
 * that's cheap and here is better than good troops that never come.
 */
function unitOrMilitia(ctx: GameContext, state: GameState, factionId: FactionId, cityId: string, unit: UnitType): Action | null {
  for (const choice of [unit, "militia"] as const) {
    const tier = affordableTier(ctx, state, factionId, cityId, choice, Infinity);
    if (tier) return { type: "trainRegiment", cityId, unit: choice, tier };
  }
  return null;
}

/**
 * Mercenaries for an emergency that training can't meet (the city's queue
 * is busy, or it hasn't the people): the unit if its land offers it, or else the
 * cheapest one it does, from the city's own territory. Only with
 * AI.buildReserve left after paying, and only if income still covers upkeep
 * with them, so hiring can't put the faction into debt. Never for the field
 * campaign.
 */
function hireAction(ctx: GameContext, state: GameState, factionId: FactionId, cityId: string, unit: UnitType): Action | null {
  const gold = getFaction(state, factionId)?.gold ?? 0;
  const net = factionIncome(ctx, state, factionId) - factionUpkeep(state, factionId);
  const { tile, land } = state.cities[cityId];
  const byCost = troopsOf(land).sort((a, b) => mercenaryCost(a.unit, a.tier) - mercenaryCost(b.unit, b.tier));
  const wanted = byCost.filter((t) => t.unit === unit);
  for (const { unit: choice, tier } of new Set([...wanted, byCost[0]])) {
    if (gold - mercenaryCost(choice, tier) < AI.buildReserve) continue;
    if (net - upkeepFor(choice, regimentSize(choice), tier, true) <= 0) continue;
    if (canHire(state, factionId, tile, choice).ok) return { type: "hireMercenaries", tile, unit: choice };
  }
  return null;
}

/**
 * The best tier of a unit we can train in this city now and keep paying
 * for: the highest the city has unlocked whose gold we have and whose
 * upkeep fits in the spare income, dropping a tier until one does. Null if
 * none does.
 */
function affordableTier(
  ctx: GameContext,
  state: GameState,
  factionId: FactionId,
  cityId: string,
  unit: UnitType,
  spareIncome: number,
): Tier | null {
  // One order at a time per city, so the AI can change its mind as things change.
  if (state.cities[cityId].recruitQueue.length > 0) return null;
  const best = bestTier(cityCulture(state, state.cities[cityId]), state.cities[cityId], unit) ?? 0;
  for (let tier = best; tier >= 1; tier--) {
    const t = tier as Tier;
    if (upkeepFor(unit, regimentSize(unit), t) > spareIncome) continue;
    if (canTrain(ctx, state, factionId, cityId, unit, t).ok) return t;
  }
  return null;
}
