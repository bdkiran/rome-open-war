import type { Action } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import {
  allied,
  atWar,
  citiesOf,
  getFaction,
  pairKey,
  relationOf,
  trading,
  type FactionId,
  type GameState,
  type TreatyKind,
} from "@/core/state.js";
import { AI } from "@/data/ai.js";
import { DIPLOMACY, DIPLOMAT } from "@/data/diplomacy.js";
import { OPINIONS } from "@/data/opinions.js";
import { isRebels } from "@/data/rebels.js";
import type { TileId } from "@/map/topology.js";
import { neighboursOf, prospects, warTargets, type Assessment } from "@/ai/assess.js";
import { factionUpkeep } from "@/systems/armies.js";
import { factionIncome } from "@/systems/cities.js";
import { alliesOf, canAnswer, canEndPact, canPropose, warsOf } from "@/systems/diplomacy.js";
import { viewOf } from "@/systems/opinions.js";
import { diplomatsOf, reachableDiplomatTiles } from "@/systems/diplomats.js";
import { bribeChance, bribePrice, canBribe } from "@/systems/bribes.js";
import { canTrainDiplomat } from "@/systems/recruitment.js";

/**
 * The AI's answer to the first offer made to it, if any: it answers every
 * offer before anything else (the AGENTS rule: whatever the player decides,
 * the AI decides too). Like all its diplomacy, from its fogged view and the
 * scoreboard's soldiers. Only the difficulty makes it treat the player apart: it
 * signs no pact with a faction it means to attack, and on Hard that's more often the player.
 */
export function answerOfferAction(
  ctx: GameContext,
  real: GameState,
  seen: GameState,
  factionId: FactionId,
  plan: Assessment,
  soldiers: ReadonlyMap<FactionId, number>,
): Action | null {
  const offer = real.offers.find((o) => o.to === factionId && canAnswer(real, factionId, o.id).ok);
  if (!offer) return null;
  return { type: "answerOffer", offerId: offer.id, accept: wants(ctx, seen, factionId, offer.from, offer.kind, soldiers, plan.prospect?.owner ?? null) };
}

/**
 * The AI's own diplomacy, one action at a time: ending its pacts with a
 * faction it has come to dislike (OPINIONS.endPactAt), or that leave it nobody
 * to fight (pactToOutgrow), then at most one offer (only
 * with none of its offers still waiting), then sending its diplomats toward
 * the factions it wants something from. Answering offers comes first
 * (answerOfferAction); training diplomats is diplomatTrainingAction, later
 * in its turn.
 */
export function diplomacyAction(
  ctx: GameContext,
  real: GameState,
  seen: GameState,
  factionId: FactionId,
  plan: Assessment,
  soldiers: ReadonlyMap<FactionId, number>,
): Action | null {
  const soured = real.factions.find((f) => f.alive && canEndPact(real, factionId, f.id).ok && viewOf(real, factionId, f.id) < OPINIONS.endPactAt);
  if (soured) return { type: "endPact", with: soured.id };
  const dropped = pactToOutgrow(ctx, real, factionId, plan);
  if (dropped) return { type: "endPact", with: dropped };
  const prospect = plan.prospect?.owner ?? null;
  const wanted = wantedTreaties(ctx, seen, factionId, soldiers, prospect);
  const waiting = real.offers.some((o) => o.from === factionId);
  const diplomats = diplomatsOf(real, factionId);
  if (!waiting) {
    for (const diplomat of diplomats) {
      const host = real.territory[diplomat.tile]?.owner;
      const kind = host ? wanted.get(host) : undefined;
      if (host && kind && canPropose(real, factionId, diplomat.id, host, kind).ok) {
        return { type: "proposeTreaty", diplomatId: diplomat.id, to: host, kind };
      }
    }
  }
  return bribeAction(ctx, real, seen, factionId, plan) ?? travelAction(ctx, real, factionId, wanted);
}

/**
 * The pact to end when pacts are all that's left: with no one to fight or
 * build up against, the neighbour it views worst. Null while it has anyone
 * else, a faction under a truce or besieged by others included.
 */
function pactToOutgrow(ctx: GameContext, state: GameState, factionId: FactionId, plan: Assessment): FactionId | null {
  if (plan.target || prospects(ctx, state, factionId).size > 0) return null;
  const bound = [...neighboursOf(ctx, state, factionId)].filter((o) => canEndPact(state, factionId, o).ok);
  const view = (o: FactionId) => viewOf(state, factionId, o);
  return bound.sort((a, b) => view(a) - view(b) || a.localeCompare(b))[0] ?? null;
}

/**
 * Bribes, when one is at hand: an army of a foe (plan.foes) that it can see,
 * led by a general who might take the gold, that a diplomat stands next to or
 * can reach this turn, and whose price leaves AI.buildReserve in the
 * treasury. The army worth the most to it comes first. It never chases
 * further than one turn's ride: bribes are a chance taken, not a plan.
 */
function bribeAction(ctx: GameContext, real: GameState, seen: GameState, factionId: FactionId, plan: Assessment): Action | null {
  const gold = getFaction(real, factionId)?.gold ?? 0;
  const targets = Object.values(seen.armies)
    .filter((a) => plan.foes.has(a.owner) && !isRebels(a.owner) && bribeChance(a) > 0 && gold - bribePrice(a) >= AI.buildReserve)
    .sort((a, b) => bribeChance(b) * bribePrice(b) - bribeChance(a) * bribePrice(a) || (a.id < b.id ? -1 : 1));
  if (targets.length === 0) return null;
  const diplomats = diplomatsOf(real, factionId);
  for (const target of targets) {
    for (const diplomat of diplomats) {
      if (canBribe(ctx, real, factionId, diplomat.id, target.id).ok) return { type: "bribe", diplomatId: diplomat.id, armyId: target.id };
    }
  }
  for (const target of targets) {
    const near = new Set([target.tile, ...ctx.topology.neighbors(target.tile)]);
    for (const diplomat of diplomats) {
      if (near.has(diplomat.tile)) continue;
      const step = [...reachableDiplomatTiles(ctx, real, diplomat).keys()].filter((t) => near.has(t)).sort()[0];
      if (!step) continue;
      // Only if the bribe would then be allowed, distance aside.
      const there = { ...real, diplomats: { ...real.diplomats, [diplomat.id]: { ...diplomat, tile: step } } };
      if (canBribe(ctx, there, factionId, diplomat.id, target.id).ok) return { type: "moveDiplomat", diplomatId: diplomat.id, to: step };
    }
  }
  return null;
}

/**
 * The treaty an AI would like with each other faction, if any: peace with
 * an enemy it wants peace with, else an alliance, else a trade pact. Pairs
 * waiting out a refusal, or with an offer waiting, are left out.
 */
function wantedTreaties(
  ctx: GameContext,
  state: GameState,
  factionId: FactionId,
  soldiers: ReadonlyMap<FactionId, number>,
  prospect: FactionId | null,
): Map<FactionId, TreatyKind> {
  const wanted = new Map<FactionId, TreatyKind>();
  const pending = new Set(state.offers.map((o) => pairKey(o.from, o.to)));
  for (const other of state.factions) {
    if (!other.alive || other.id === factionId || isRebels(other.id)) continue;
    if (pending.has(pairKey(factionId, other.id)) || state.turn < relationOf(state, factionId, other.id).quietUntil) continue;
    const kind = (["peace", "alliance", "trade"] as const).find((k) => wants(ctx, state, factionId, other.id, k, soldiers, prospect));
    if (kind) wanted.set(other.id, kind);
  }
  return wanted;
}

/** Whether an AI wants a treaty of this kind with another faction (to offer it, or to accept it). */
function wants(
  ctx: GameContext,
  state: GameState,
  factionId: FactionId,
  other: FactionId,
  kind: TreatyKind,
  soldiers: ReadonlyMap<FactionId, number>,
  prospect: FactionId | null,
): boolean {
  const at = atWar(state, factionId, other);
  if (kind === "peace") return at && wantsPeace(state, factionId, other, soldiers);
  if (at) return false;
  // No pact with a faction it means to attack: a war target, or the neighbour it's building up against.
  if (prospect === other || warTargets(ctx, state, factionId, soldiers).includes(other)) return false;
  if (kind === "alliance") return !allied(state, factionId, other) && wantsAlliance(ctx, state, factionId, other, soldiers);
  return !trading(state, factionId, other) && wantsTrade(state, factionId, other);
}

/**
 * Peace with an enemy when losing to it (it lost a city to them within
 * DIPLOMACY.losingCityTurns and hasn't taken one back since, or has under
 * DIPLOMACY.losingSoldierShare of their soldiers) or when fighting DIPLOMACY.peaceAtWars wars or more.
 * Never while besieging one of its cities: a city on its last turn can't buy
 * a reset from the army starving it.
 */
function wantsPeace(state: GameState, factionId: FactionId, enemy: FactionId, soldiers: ReadonlyMap<FactionId, number>): boolean {
  if (Object.values(state.cities).some((c) => c.owner === enemy && c.besiegedBy === factionId)) return false;
  // Losing the exchange of cities: it lost one to them lately, and hasn't taken one back since.
  const { cityLost } = relationOf(state, factionId, enemy);
  const lost = cityLost[factionId];
  const took = cityLost[enemy];
  const losingCities = lost !== undefined && state.turn - lost < DIPLOMACY.losingCityTurns && (took === undefined || took < lost);
  const outnumbered = (soldiers.get(factionId) ?? 0) < (soldiers.get(enemy) ?? 0) * DIPLOMACY.losingSoldierShare;
  return losingCities || outnumbered || warsOf(state, factionId).length >= DIPLOMACY.peaceAtWars;
}

/**
 * An alliance with a faction it views well (OPINIONS.allyAt), or, unless it
 * views it badly (OPINIONS.threatAllyAt), one that borders the same much
 * stronger neighbour (DIPLOMACY.threatShare times this faction's soldiers),
 * when neither is at war with the other's allies. (Never one it means to attack: see wants.)
 */
function wantsAlliance(
  ctx: GameContext,
  state: GameState,
  factionId: FactionId,
  other: FactionId,
  soldiers: ReadonlyMap<FactionId, number>,
): boolean {
  const mine = alliesOf(state, factionId);
  const theirs = alliesOf(state, other);
  if (mine.some((a) => atWar(state, other, a)) || theirs.some((a) => atWar(state, factionId, a))) return false;
  const view = viewOf(state, factionId, other);
  if (view >= OPINIONS.allyAt) return true;
  if (view < OPINIONS.threatAllyAt) return false;
  const ours = soldiers.get(factionId) ?? 0;
  const sharedBorder = neighboursOf(ctx, state, other);
  for (const threat of neighboursOf(ctx, state, factionId)) {
    if (threat === other || !sharedBorder.has(threat) || allied(state, factionId, threat) || allied(state, other, threat)) continue;
    if ((soldiers.get(threat) ?? 0) >= ours * DIPLOMACY.threatShare) return true;
  }
  return false;
}

/**
 * A trade pact with a faction at peace whose cities a route could join to
 * its own (a road between them, or ports within sailing distance once both
 * build them), unless it views it badly (OPINIONS.tradeAt) or already holds DIPLOMACY.aiTradePacts pacts.
 */
function wantsTrade(state: GameState, factionId: FactionId, other: FactionId): boolean {
  if (viewOf(state, factionId, other) < OPINIONS.tradeAt) return false;
  if (state.factions.filter((f) => f.alive && trading(state, factionId, f.id)).length >= DIPLOMACY.aiTradePacts) return false;
  const theirs = new Set(citiesOf(state, other).map((c) => c.id));
  return citiesOf(state, factionId).some(
    (c) => c.landNeighbours.some((id) => theirs.has(id)) || Object.keys(c.seaDistances).some((id) => theirs.has(id)),
  );
}

/**
 * Sends a diplomat toward a faction it wants a treaty with and has no
 * diplomat in: the nearest such faction's nearest city, stopping as soon as
 * it's in that faction's land. One ride a turn, from full movement, so its
 * turn's actions are never spent chasing a changing goal.
 */
function travelAction(ctx: GameContext, real: GameState, factionId: FactionId, wanted: ReadonlyMap<FactionId, TreatyKind>): Action | null {
  const diplomats = diplomatsOf(real, factionId);
  const covered = new Set(diplomats.map((d) => real.territory[d.tile]?.owner).filter((o): o is FactionId => !!o && wanted.has(o)));
  const goals = [...wanted.keys()].filter((f) => !covered.has(f)).sort();
  if (goals.length === 0) return null;
  for (const diplomat of diplomats) {
    if (diplomat.movementLeft < DIPLOMAT.movement) continue;
    const host = real.territory[diplomat.tile]?.owner;
    if (host && wanted.has(host)) continue;
    // The nearest city of a faction it wants something from.
    let goal: { tile: TileId; owner: FactionId; d: number } | null = null;
    for (const city of Object.values(real.cities)) {
      if (!goals.includes(city.owner)) continue;
      const d = ctx.topology.distance(diplomat.tile, city.tile);
      if (!goal || d < goal.d || (d === goal.d && city.tile < goal.tile)) goal = { tile: city.tile, owner: city.owner, d };
    }
    if (!goal) continue;
    const target = goal;
    const reach = [...reachableDiplomatTiles(ctx, real, diplomat).keys()];
    // Into its land if he can get there this turn (the nearest such tile to where he stands), else as close as he can.
    const inside = reach.filter((t) => real.territory[t]?.owner === target.owner);
    const from = (t: TileId) => ctx.topology.distance(t, diplomat.tile);
    const to = (t: TileId) => ctx.topology.distance(t, target.tile);
    const pick = inside.length > 0
      ? inside.reduce((best, t) => (from(t) < from(best) || (from(t) === from(best) && t < best) ? t : best))
      : reach.filter((t) => to(t) < target.d).reduce<TileId | null>((best, t) => (best === null || to(t) < to(best) || (to(t) === to(best) && t < best) ? t : best), null);
    if (pick) return { type: "moveDiplomat", diplomatId: diplomat.id, to: pick };
  }
  return null;
}

/**
 * Keeps DIPLOMACY.aiDiplomats diplomats: trains one in its capital (or any
 * city with a Market) when it can spare the gold and the upkeep, and sends
 * one home when it's broke, keeping the last (a losing faction needs him to
 * make peace).
 */
export function diplomatTrainingAction(ctx: GameContext, real: GameState, factionId: FactionId, plan: Assessment): Action | null {
  const diplomats = diplomatsOf(real, factionId);
  const gold = getFaction(real, factionId)?.gold ?? 0;
  const income = factionIncome(ctx, real, factionId);
  const upkeep = factionUpkeep(real, factionId);
  if ((gold < 0 || income < upkeep) && diplomats.length > 1) return { type: "dismissDiplomat", diplomatId: diplomats[0].id };
  if (plan.relief) return null;
  const cities = citiesOf(real, factionId);
  const queued = cities.reduce((n, c) => n + c.recruitQueue.filter((o) => o.kind === "diplomat").length, 0);
  if (diplomats.length + queued >= DIPLOMACY.aiDiplomats) return null;
  if (gold < DIPLOMAT.cost + AI.buildReserve) return null;
  if (income * (1 - AI.upkeepHeadroom) - upkeep < DIPLOMAT.upkeep) return null;
  const able = cities.filter((c) => canTrainDiplomat(real, factionId, c.id).ok).sort((a, b) => Number(b.isCapital) - Number(a.isCapital));
  return able.length > 0 ? { type: "trainDiplomat", cityId: able[0].id } : null;
}
