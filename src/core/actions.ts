import type { GameContext } from "@/core/context.js";
import {
  addLog,
  armyAt,
  cityAt,
  currentFaction,
  getFaction,
  type PendingAttack,
  type ArmyId,
  type CityId,
  type FactionId,
  type GameState,
  type RegimentId,
  type ScoutId,
  type DiplomatId,
  type TreatyKind,
  type FleetId,
  type BoatId,
} from "@/core/state.js";
import { TAX_RATES, type TaxRate } from "@/data/economy.js";
import type { Tier, UnitType } from "@/data/units.js";
import type { TileId } from "@/map/topology.js";
import {
  canMarch,
  canMove,
  armyHolding,
  canDisband,
  canMerge,
  cancelMarch,
  disband,
  mergeRegiments,
  march,
  moveRegiments,
} from "@/systems/armies.js";
import { attack, canAttack, stageAttack, withdrawal, type Stances } from "@/systems/combat.js";
import { STANCES, type Stance } from "@/data/combat.js";
import { isRebels } from "@/data/rebels.js";
import { besiege, breakSieges, takeCitiesWithFallenGarrisons, canBesiege, canLiftSiege, liftSiege } from "@/systems/siege.js";
import { canBuild, cancelConstruction, queueConstruction } from "@/systems/buildings.js";
import {
  canRetrain,
  canTrain,
  canTrainScout,
  canTrainDiplomat,
  canTrainBoat,
  cancelRecruitOrder,
  dropStrayRetraining,
  queueRetraining,
  queueScout,
  queueDiplomat,
  queueBoat,
  queueTraining,
} from "@/systems/recruitment.js";
import { canHire, canTopUp, hire, topUp } from "@/systems/mercenaries.js";
import { canMoveScout, dismissScout, moveScout } from "@/systems/scouts.js";
import { agentOf, canSendAgent, haltAgent, sendAgent, type AgentKind } from "@/systems/travel.js";
import { canMoveDiplomat, dismissDiplomat, moveDiplomat } from "@/systems/diplomats.js";
import { bribe, canBribe } from "@/systems/bribes.js";
import { answer, canAnswer, canEndPact, canPropose, endPact, propose, startWar } from "@/systems/diplomacy.js";
import { board, canBoard, canLand, canMoveFleet, land, moveFleet } from "@/systems/boats.js";
import { canSettle, settleCity, unsettledCities } from "@/systems/conquest.js";
import { canMoveCapital, setCapital } from "@/systems/cities.js";
import type { SettlementChoice } from "@/data/conquest.js";
import type { BuildingType } from "@/data/buildings.js";
import { endTurn } from "@/systems/turn.js";
import { buildWatchtower, canBuildWatchtower } from "@/systems/watchtowers.js";
import { winner } from "@/systems/victory.js";

/** Everything a player (human or AI) can do. */
export type Action =
  | { type: "endTurn" }
  /** Queues a regiment of 100 for training in a city. It joins the army there when it's done. */
  | { type: "trainRegiment"; cityId: CityId; unit: UnitType; tier?: Tier }
  /** Hires a regiment of mercenaries, at the tier its land offers that unit, from the territory a tile is in: it joins your army there (or your empty city) at once. */
  | { type: "hireMercenaries"; tile: TileId; unit: UnitType }
  /** Fills an army's damaged mercenary regiments from the territory it stands in, at once. */
  | { type: "topUpMercenaries"; armyId: ArmyId }
  /** Takes an order out of a city's recruitment queue, refunding it. */
  | { type: "cancelRecruit"; cityId: CityId; index: number }
  /** Moves some or all of an army's regiments. Moving only some splits the army. */
  | { type: "moveArmy"; armyId: ArmyId; regimentIds: RegimentId[]; to: TileId }
  /**
   * Some or all of an army's regiments attack a tile. With `via`, they march
   * to that tile first (it must be next to the target) and attack from there.
   */
  | { type: "attack"; armyId: ArmyId; regimentIds: RegimentId[]; target: TileId; via?: TileId; stance?: Stance }
  /** Sends some or all of an army's regiments marching to a tile over several turns. */
  | { type: "march"; armyId: ArmyId; regimentIds: RegimentId[]; destination: TileId }
  /** Stops an army's march. */
  | { type: "cancelMarch"; armyId: ArmyId }
  /** Combines an army's damaged regiments of the same type into as few as possible. */
  | { type: "mergeRegiments"; armyId: ArmyId }
  /** Disbands regiments standing in the faction's own territory: their soldiers go home to that city's people. */
  | { type: "disbandRegiments"; armyId: ArmyId; regimentIds: RegimentId[] }
  /** Queues regiments in the army standing in one of your cities for retraining back to full strength. */
  | { type: "replenish"; cityId: CityId; regimentIds: RegimentId[] }
  /** Calls off your siege of a city. */
  | { type: "liftSiege"; cityId: CityId }
  /** Decides the fate of a city you've just taken. */
  | { type: "settleCity"; cityId: CityId; choice: SettlementChoice }
  /** Starts building the next level of a building in a city. */
  | { type: "build"; cityId: CityId; building: BuildingType }
  /** Takes a building out of a city's construction queue, refunding it (and anything that depended on it). */
  | { type: "cancelConstruction"; cityId: CityId; index: number }
  /** Builds a watchtower on a tile of your own region, at once. */
  | { type: "buildWatchtower"; tile: TileId }
  /** Queues a scout for training in a city. */
  | { type: "trainScout"; cityId: CityId }
  /** Moves a scout. */
  | { type: "moveScout"; scoutId: ScoutId; to: TileId }
  /** Sends a scout or diplomat to a tile over as many turns as it takes. */
  | { type: "sendAgent"; agent: AgentKind; id: string; destination: TileId }
  /** Stops a scout's or diplomat's journey. */
  | { type: "haltAgent"; agent: AgentKind; id: string }
  /** Sends a scout home for good, ending its upkeep. */
  | { type: "dismissScout"; scoutId: ScoutId }
  /** Queues a diplomat for training in a city. */
  | { type: "trainDiplomat"; cityId: CityId }
  /** Moves a diplomat. */
  | { type: "moveDiplomat"; diplomatId: DiplomatId; to: TileId }
  /** Sends a diplomat home for good, ending his upkeep. */
  | { type: "dismissDiplomat"; diplomatId: DiplomatId }
  /** A diplomat standing in another faction's land offers it a treaty. */
  | { type: "proposeTreaty"; diplomatId: DiplomatId; to: FactionId; kind: TreatyKind }
  /** A diplomat next to another faction's army led by a general offers him gold to change sides (see systems/bribes.ts). */
  | { type: "bribe"; diplomatId: DiplomatId; armyId: ArmyId }
  /** Accepts or refuses a treaty offered to you. */
  | { type: "answerOffer"; offerId: number; accept: boolean }
  /** Ends your alliance and trade pact with a faction, openly. */
  | { type: "endPact"; with: FactionId }
  /** Queues a boat of a tier in a city's Port. */
  | { type: "trainBoat"; cityId: CityId; tier: Tier }
  /** Sails some or all of a fleet's boats to a sea tile (splitting or merging fleets). */
  | { type: "moveFleet"; fleetId: FleetId; boatIds: BoatId[]; to: TileId }
  /** Some of an army's regiments board a fleet of its own next to it. */
  | { type: "board"; armyId: ArmyId; regimentIds: RegimentId[]; fleetId: FleetId }
  /** The army aboard a fleet lands on a tile next to it. */
  | { type: "land"; fleetId: FleetId; to: TileId }
  /** Sets a city's tax rate. */
  | { type: "setTaxRate"; cityId: CityId; rate: TaxRate }
  /** Makes one of the faction's cities its capital. Free, and as often as it likes. */
  | { type: "moveCapital"; cityId: CityId }
  /**
   * An army puts an enemy city under siege. With `via`, the chosen regiments
   * (or the whole army) first march to that tile, which must be next to the city.
   */
  | { type: "besiege"; armyId: ArmyId; target: TileId; regimentIds?: RegimentId[]; via?: TileId }
  /**
   * The defender's answer to an attack waiting on it (GameState.pendingAttack):
   * fight it out in a stance (Steady if not given), or withdraw where it may.
   * The one action taken by a faction whose turn it isn't.
   */
  | { type: "answerAttack"; choice: "fight" | "withdraw"; stance?: Stance }
  /**
   * The attacker's stance, once the defender of its paused attack has chosen
   * to stand (it was given none with the attack): the battle is fought.
   */
  | { type: "pressAttack"; stance: Stance }
  /** The attacker calls off its paused attack once the defender stands: no battle, the war (if it started one) goes on. */
  | { type: "callOffAttack" };

/**
 * An attack fought out, and what follows: a beaten besieger's siege there is
 * broken at once, and a garrison that died leaves its city to the besieger.
 */
function fight(
  ctx: GameContext,
  state: GameState,
  armyId: ArmyId,
  regimentIds: readonly RegimentId[],
  target: TileId,
  via?: TileId,
  stances?: Stances,
): GameState {
  const after = attack(ctx, state, armyId, regimentIds, target, via, stances);
  if (after.nextBattleNumber === state.nextBattleNumber) return after;
  const battle = after.battles[after.battles.length - 1];
  const loser = battle.attackerWon ? battle.defender : battle.attacker;
  return takeCitiesWithFallenGarrisons(ctx, state, breakSieges(ctx, after, loser, battle.tile));
}

/**
 * The defender answers the attack waiting on it. Fight: it stands in its
 * stance, and the battle is fought as if it had never paused, or, if the
 * attacker gave no stance, waits for the attacker's (pressAttack). Withdraw:
 * its armies fall back (see withdrawal in systems/combat.ts), losing nothing,
 * the attacker keeps its movement, and any siege they held next to the
 * attacker is given up.
 */
function answerAttack(ctx: GameContext, state: GameState, choice: "fight" | "withdraw", stance: Stance = "steady"): ActionResult {
  const pending = state.pendingAttack!;
  const cleared: GameState = { ...state, pendingAttack: null };
  if (!STANCES.includes(stance)) return { ok: false, reason: "That's not a stance." };
  if (choice === "fight") {
    if (!pending.attackerStance) return { ok: true, state: { ...state, pendingAttack: { ...pending, defenderStance: stance } } };
    const stances = { attacker: pending.attackerStance, defender: stance };
    return { ok: true, state: fight(ctx, cleared, pending.armyId, pending.regimentIds, pending.target, undefined, stances) };
  }
  const withdrawn = withdrawal(ctx, { state: cleared, armyId: pending.armyId, regimentIds: pending.regimentIds, target: pending.target });
  if (!withdrawn) return { ok: false, reason: "That army can't withdraw." };
  const name = (id: FactionId) => getFaction(state, id)?.shortName ?? "Unknown";
  const logged = addLog(withdrawn, `${name(pending.defender)} withdrew before ${name(pending.attacker)}'s attack.`, {
    kind: "battle",
    factions: [pending.attacker, pending.defender],
  });
  return { ok: true, state: breakSieges(ctx, logged, pending.defender, pending.target) };
}

export type ActionResult =
  | { ok: true; state: GameState }
  | { ok: false; reason: string };

/**
 * The single entry point for changing the game. Validates that the action is
 * allowed for this faction right now, and returns a new state rather than
 * modifying the old one.
 */
export function applyAction(ctx: GameContext, state: GameState, factionId: FactionId, action: Action): ActionResult {
  const result = perform(ctx, state, factionId, action);
  // Regiments that left a city (or were lost) drop out of its retraining queue at once, refunded.
  return result.ok ? { ok: true, state: dropStrayRetraining(result.state) } : result;
}

function perform(ctx: GameContext, state: GameState, factionId: FactionId, action: Action): ActionResult {
  // Once the game is won, the map can still be looked at, but nothing more happens.
  const won = winner(state);
  if (won) return { ok: false, reason: `The game is over: victory for ${won.faction.name}.` };
  // An attack waiting on its defender: nothing else happens until it answers.
  const pending = state.pendingAttack;
  if (pending && pending.defenderStance === undefined) {
    const name = getFaction(state, pending.defender)?.name ?? "the defender";
    if (action.type !== "answerAttack" || factionId !== pending.defender) return { ok: false, reason: `Waiting for ${name} to answer the attack.` };
    return answerAttack(ctx, state, action.choice, action.stance);
  }
  if (pending) {
    const name = getFaction(state, pending.attacker)?.name ?? "the attacker";
    if (factionId !== pending.attacker || (action.type !== "pressAttack" && action.type !== "callOffAttack")) {
      return { ok: false, reason: `Waiting for ${name} to pick a stance.` };
    }
    if (action.type === "callOffAttack") return { ok: true, state: { ...state, pendingAttack: null } };
    if (!STANCES.includes(action.stance)) return { ok: false, reason: "That's not a stance." };
    const stances = { attacker: action.stance, defender: pending.defenderStance! };
    return { ok: true, state: fight(ctx, { ...state, pendingAttack: null }, pending.armyId, pending.regimentIds, pending.target, undefined, stances) };
  }
  if (action.type === "answerAttack") return { ok: false, reason: "No attack is waiting for an answer." };
  if (action.type === "pressAttack" || action.type === "callOffAttack") return { ok: false, reason: "No attack is waiting for a stance." };
  const current = currentFaction(state);
  if (current.id !== factionId) {
    return { ok: false, reason: `It is ${current.name}${current.name.endsWith("s") ? "'" : "'s"} turn.` };
  }

  switch (action.type) {
    case "endTurn": {
      // A city just taken must have its fate decided first.
      const waiting = unsettledCities(state, factionId)[0];
      if (waiting) return { ok: false, reason: `Decide the fate of ${waiting.name} before ending your turn.` };
      return { ok: true, state: endTurn(ctx, state) };
    }

    case "trainRegiment": {
      const tier = action.tier ?? 1;
      const check = canTrain(ctx, state, factionId, action.cityId, action.unit, tier);
      if (!check.ok) return check;
      return { ok: true, state: queueTraining(state, factionId, action.cityId, action.unit, tier) };
    }

    case "hireMercenaries": {
      const check = canHire(state, factionId, action.tile, action.unit);
      if (!check.ok) return check;
      return { ok: true, state: hire(state, factionId, action.tile, action.unit) };
    }

    case "topUpMercenaries": {
      const check = canTopUp(state, factionId, action.armyId);
      if (!check.ok) return check;
      return { ok: true, state: topUp(state, factionId, action.armyId) };
    }

    case "cancelRecruit": {
      const city = state.cities[action.cityId];
      if (!city || city.owner !== factionId) return { ok: false, reason: "That city isn't yours." };
      if (!city.recruitQueue[action.index]) return { ok: false, reason: "There's no such order in the queue." };
      return { ok: true, state: cancelRecruitOrder(state, factionId, action.cityId, action.index) };
    }

    case "moveArmy": {
      const check = canMove(ctx, state, factionId, action.armyId, action.regimentIds, action.to);
      if (!check.ok) return check;
      return { ok: true, state: moveRegiments(ctx, state, action.armyId, action.regimentIds, action.to) };
    }

    case "attack": {
      const check = canAttack(ctx, state, factionId, action.armyId, action.regimentIds, action.target, action.via);
      if (!check.ok) return check;
      const stance = action.stance;
      if (stance !== undefined && !STANCES.includes(stance)) return { ok: false, reason: "That's not a stance." };
      // The march up is made first (at peace, nothing holds it up), then the attack on a
      // faction at peace starts the war, before the battle: its allies join in.
      const marched = stageAttack(ctx, state, action.armyId, action.regimentIds, action.target, action.via);
      const foe = armyAt(marched.state, marched.target)?.owner ?? cityAt(marched.state, marched.target)?.owner;
      const staged = { ...marched, state: foe ? startWar(marched.state, factionId, foe) : marched.state };
      // The defender answers first, with its own stance (or withdraws): the battle waits.
      // The Rebels never answer: they stand Steady. Without a stance, the attacker picks one after.
      const defending = armyAt(staged.state, staged.target);
      const rebels = !defending || isRebels(defending.owner);
      if (defending && (!rebels || stance === undefined)) {
        const pendingAttack: PendingAttack = {
          attacker: factionId,
          defender: defending.owner,
          armyId: staged.armyId,
          regimentIds: staged.regimentIds,
          target: staged.target,
          ...(stance ? { attackerStance: stance } : {}),
          ...(rebels ? { defenderStance: "steady" as const } : {}),
        };
        return { ok: true, state: { ...staged.state, pendingAttack } };
      }
      return { ok: true, state: fight(ctx, staged.state, staged.armyId, staged.regimentIds, staged.target, undefined, { attacker: stance ?? "steady", defender: "steady" }) };
    }

    case "march": {
      const check = canMarch(ctx, state, factionId, action.armyId, action.regimentIds, action.destination);
      if (!check.ok) return check;
      return { ok: true, state: march(ctx, state, action.armyId, action.regimentIds, action.destination) };
    }

    case "cancelMarch": {
      const army = state.armies[action.armyId];
      if (!army || army.owner !== factionId) return { ok: false, reason: "That army isn't yours." };
      return { ok: true, state: cancelMarch(state, action.armyId) };
    }

    case "mergeRegiments": {
      const army = state.armies[action.armyId];
      if (!army || army.owner !== factionId) return { ok: false, reason: "That army isn't yours." };
      if (!canMerge(army)) return { ok: false, reason: "There are no regiments of the same type to merge." };
      return { ok: true, state: mergeRegiments(state, action.armyId) };
    }

    case "disbandRegiments": {
      const check = canDisband(state, factionId, action.armyId, action.regimentIds);
      if (!check.ok) return check;
      return { ok: true, state: disband(state, action.armyId, action.regimentIds) };
    }

    case "replenish": {
      const check = canRetrain(state, factionId, action.cityId, action.regimentIds);
      if (!check.ok) return check;
      return { ok: true, state: queueRetraining(state, factionId, action.cityId, action.regimentIds) };
    }

    case "moveCapital": {
      const check = canMoveCapital(state, factionId, action.cityId);
      if (!check.ok) return check;
      return { ok: true, state: setCapital(state, factionId, action.cityId) };
    }

    case "settleCity": {
      const check = canSettle(state, factionId, action.cityId);
      if (!check.ok) return check;
      return { ok: true, state: settleCity(state, factionId, action.cityId, action.choice) };
    }

    case "build": {
      const check = canBuild(state, factionId, action.cityId, action.building);
      if (!check.ok) return check;
      return { ok: true, state: queueConstruction(state, factionId, action.cityId, action.building) };
    }

    case "cancelConstruction": {
      const city = state.cities[action.cityId];
      if (!city || city.owner !== factionId) return { ok: false, reason: "That city isn't yours." };
      if (!city.constructionQueue[action.index]) return { ok: false, reason: "There's no such building in the queue." };
      return { ok: true, state: cancelConstruction(state, factionId, action.cityId, action.index) };
    }

    case "buildWatchtower": {
      const check = canBuildWatchtower(state, factionId, action.tile);
      if (!check.ok) return check;
      return { ok: true, state: buildWatchtower(state, factionId, action.tile) };
    }

    case "trainScout": {
      const check = canTrainScout(state, factionId, action.cityId);
      if (!check.ok) return check;
      return { ok: true, state: queueScout(state, factionId, action.cityId) };
    }

    case "moveScout": {
      const check = canMoveScout(ctx, state, factionId, action.scoutId, action.to);
      if (!check.ok) return check;
      return { ok: true, state: moveScout(ctx, state, action.scoutId, action.to) };
    }

    case "trainBoat": {
      const check = canTrainBoat(state, factionId, action.cityId, action.tier);
      if (!check.ok) return check;
      return { ok: true, state: queueBoat(state, factionId, action.cityId, action.tier) };
    }

    case "moveFleet": {
      const check = canMoveFleet(ctx, state, factionId, action.fleetId, action.boatIds, action.to);
      if (!check.ok) return check;
      return { ok: true, state: moveFleet(ctx, state, action.fleetId, action.boatIds, action.to) };
    }

    case "board": {
      const check = canBoard(ctx, state, factionId, action.armyId, action.regimentIds, action.fleetId);
      if (!check.ok) return check;
      return { ok: true, state: board(state, action.armyId, action.regimentIds, action.fleetId) };
    }

    case "land": {
      const check = canLand(ctx, state, factionId, action.fleetId, action.to);
      if (!check.ok) return check;
      return { ok: true, state: land(state, action.fleetId, action.to) };
    }

    case "sendAgent": {
      const check = canSendAgent(ctx, state, factionId, action.agent, action.id, action.destination);
      if (!check.ok) return check;
      return { ok: true, state: sendAgent(ctx, state, action.agent, action.id, action.destination) };
    }

    case "haltAgent": {
      if (agentOf(state, action.agent, action.id)?.owner !== factionId) return { ok: false, reason: `That ${action.agent} isn't yours.` };
      return { ok: true, state: haltAgent(state, action.agent, action.id) };
    }

    case "dismissScout": {
      if (state.scouts[action.scoutId]?.owner !== factionId) return { ok: false, reason: "That scout isn't yours." };
      return { ok: true, state: dismissScout(state, action.scoutId) };
    }

    case "trainDiplomat": {
      const check = canTrainDiplomat(state, factionId, action.cityId);
      if (!check.ok) return check;
      return { ok: true, state: queueDiplomat(state, factionId, action.cityId) };
    }

    case "moveDiplomat": {
      const check = canMoveDiplomat(ctx, state, factionId, action.diplomatId, action.to);
      if (!check.ok) return check;
      return { ok: true, state: moveDiplomat(ctx, state, action.diplomatId, action.to) };
    }

    case "dismissDiplomat": {
      if (state.diplomats[action.diplomatId]?.owner !== factionId) return { ok: false, reason: "That diplomat isn't yours." };
      return { ok: true, state: dismissDiplomat(state, action.diplomatId) };
    }

    case "proposeTreaty": {
      const check = canPropose(state, factionId, action.diplomatId, action.to, action.kind);
      if (!check.ok) return check;
      return { ok: true, state: propose(state, factionId, action.to, action.kind) };
    }

    case "bribe": {
      const check = canBribe(ctx, state, factionId, action.diplomatId, action.armyId);
      if (!check.ok) return check;
      return { ok: true, state: bribe(state, factionId, action.diplomatId, action.armyId) };
    }

    case "endPact": {
      const check = canEndPact(state, factionId, action.with);
      if (!check.ok) return check;
      return { ok: true, state: endPact(state, factionId, action.with) };
    }

    case "answerOffer": {
      const check = canAnswer(state, factionId, action.offerId);
      if (!check.ok) return check;
      return { ok: true, state: answer(state, action.offerId, action.accept === true) };
    }

    case "liftSiege": {
      const check = canLiftSiege(state, factionId, action.cityId);
      if (!check.ok) return check;
      return { ok: true, state: liftSiege(state, factionId, action.cityId) };
    }

    case "setTaxRate": {
      const city = state.cities[action.cityId];
      if (!city || city.owner !== factionId) return { ok: false, reason: "That city isn't yours." };
      if (!(action.rate in TAX_RATES)) return { ok: false, reason: "Unknown tax rate." };
      return { ok: true, state: { ...state, cities: { ...state.cities, [city.id]: { ...city, taxRate: action.rate } } } };
    }

    case "besiege": {
      let next = state;
      let armyId = action.armyId;
      const army = state.armies[armyId];
      if (army && action.via && action.via !== army.tile) {
        const ids = action.regimentIds ?? army.regiments.map((r) => r.id);
        const move = canMove(ctx, next, factionId, armyId, ids, action.via);
        if (!move.ok) return move;
        next = moveRegiments(ctx, next, armyId, ids, action.via);
        armyId = armyHolding(next, ids[0])!.id;
      }
      const check = canBesiege(ctx, next, factionId, armyId, action.target);
      if (!check.ok) return check;
      // Laying siege to a faction at peace starts the war.
      next = startWar(next, factionId, cityAt(next, action.target)!.owner);
      return { ok: true, state: besiege(next, factionId, action.target) };
    }

    default: {
      // A compile error here means a new Action type isn't handled yet.
      const unhandled: never = action;
      return { ok: false, reason: `Unknown action ${JSON.stringify(unhandled)}` };
    }
  }
}
