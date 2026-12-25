import {
  addLog,
  allied,
  atWar,
  getFaction,
  pairKey,
  relationOf,
  trading,
  type Check,
  type DiplomatId,
  type FactionId,
  type GameState,
  type Offer,
  type Relation,
  type TreatyKind,
} from "@/core/state.js";
import { DIPLOMACY } from "@/data/diplomacy.js";
import { OPINIONS } from "@/data/opinions.js";
import { isRebels } from "@/data/rebels.js";
import { maxSupplies } from "@/systems/siege.js";
import { involvesPlayer } from "@/systems/chronicle.js";
import { changeReputation, warmBoth, wrong } from "@/systems/opinions.js";

const name = (state: GameState, id: FactionId) => getFaction(state, id)?.shortName ?? "Unknown";

/** Returns a new state with the relation between two factions changed. */
function setRelation(state: GameState, a: FactionId, b: FactionId, change: Partial<Relation>): GameState {
  const key = pairKey(a, b);
  return { ...state, relations: { ...state.relations, [key]: { ...relationOf(state, a, b), ...change } } };
}

/**
 * Whether attacking `target` now would break faith: it's an ally or a trade
 * partner, or a truce still holds: peace was signed under
 * DIPLOMACY.peaceFaithTurns ago, or a pact ended under pactFaithTurns ago.
 */
export function breaksFaith(state: GameState, attacker: FactionId, target: FactionId): boolean {
  const relation = relationOf(state, attacker, target);
  if (relation.war) return false;
  if (relation.alliance || relation.trade) return true;
  return state.turn < relation.truceUntil;
}

/**
 * The factions an attack on `target` would bring into a war with `attacker`:
 * the target, and its allies not already at war with the attacker.
 */
export function warWith(state: GameState, attacker: FactionId, target: FactionId): FactionId[] {
  if (atWar(state, attacker, target) || attacker === target) return [];
  const allies = state.factions.filter((f) => f.alive && f.id !== attacker && allied(state, f.id, target) && !atWar(state, attacker, f.id));
  return [target, ...allies.map((f) => f.id)];
}

/**
 * Starts a war: `attacker` has attacked or laid siege to `target`, a faction
 * at peace with it. No declaration is needed. Any alliance or trade pact
 * between them ends, and the target's allies join the war against the
 * attacker. The target thinks worse of the attacker (see wrong), and worse
 * again if it broke faith (see breaksFaith), which also costs the attacker
 * its reputation. Nothing happens if they're already at war.
 */
export function startWar(state: GameState, attacker: FactionId, target: FactionId): GameState {
  const enemies = warWith(state, attacker, target);
  if (enemies.length === 0) return state;
  let next = state;
  if (breaksFaith(state, attacker, target)) {
    next = changeReputation(wrong(next, attacker, target, OPINIONS.betrayed), attacker, OPINIONS.reputation.brokeFaith);
  }
  next = wrong(next, attacker, target, OPINIONS.attacked);
  for (const enemy of enemies) next = setRelation(next, attacker, enemy, { war: true, alliance: false, trade: false });
  const allies = enemies.slice(1).map((id) => name(state, id));
  const text =
    `${name(state, attacker)} attacked ${name(state, target)}: they are at war.` +
    (allies.length > 0 ? ` ${allies.join(" and ")} ${allies.length === 1 ? "joins" : "join"} ${name(state, target)}.` : "");
  const factions = [attacker, ...enemies];
  next = addLog(next, text, { kind: "war", factions, major: true, chronicle: involvesPlayer(state, factions) });
  return pruneOffers(next);
}

/** Why a treaty of this kind can't be offered between two factions now, or null if it can. */
function treatyBlocked(state: GameState, from: FactionId, to: FactionId, kind: TreatyKind): string | null {
  const relation = relationOf(state, from, to);
  const them = name(state, to);
  if (kind === "peace") return relation.war ? null : `You're not at war with ${them}.`;
  if (relation.war) return `You're at war with ${them}: make peace first.`;
  if (kind === "alliance") return relation.alliance ? `You're already allied with ${them}.` : null;
  return relation.trade ? `You already trade with ${them}.` : null;
}

/**
 * Whether a faction can offer a treaty: its diplomat stands in the other
 * faction's territory, the treaty makes sense between them now (peace only
 * at war; an alliance or a trade pact only at peace, and not twice), no offer
 * between them is waiting, and they're not waiting out a refusal.
 */
export function canPropose(state: GameState, factionId: FactionId, diplomatId: DiplomatId, to: FactionId, kind: TreatyKind): Check {
  const diplomat = state.diplomats[diplomatId];
  if (!diplomat || diplomat.owner !== factionId) return { ok: false, reason: "That diplomat isn't yours." };
  const other = getFaction(state, to);
  if (!other || !other.alive || to === factionId || isRebels(to)) return { ok: false, reason: "There's no one to offer that to." };
  if (!(["peace", "alliance", "trade"] as const).includes(kind)) return { ok: false, reason: "That's not a treaty." };
  if (state.territory[diplomat.tile]?.owner !== to) return { ok: false, reason: `Your diplomat must stand in ${possessive(other.shortName)} land.` };
  const blocked = treatyBlocked(state, factionId, to, kind);
  if (blocked) return { ok: false, reason: blocked };
  if (state.offers.some((o) => pairKey(o.from, o.to) === pairKey(factionId, to))) {
    return { ok: false, reason: `An offer between you and ${other.shortName} is already waiting.` };
  }
  const quiet = relationOf(state, factionId, to).quietUntil;
  if (state.turn < quiet) return { ok: false, reason: `${other.shortName} refused you lately: wait ${quiet - state.turn} more turn${quiet - state.turn === 1 ? "" : "s"}.` };
  return { ok: true };
}

const TREATY_NAMES: Record<TreatyKind, string> = { peace: "peace", alliance: "an alliance", trade: "a trade pact" };

/** Makes an offer. Call canPropose first. The diplomat stays where he is. */
export function propose(state: GameState, factionId: FactionId, to: FactionId, kind: TreatyKind): GameState {
  const offer: Offer = { id: state.nextOfferNumber, from: factionId, to, kind, logId: state.nextLogNumber };
  const next = { ...state, offers: [...state.offers, offer], nextOfferNumber: state.nextOfferNumber + 1 };
  return addLog(next, `Offer from ${name(state, factionId)} to ${name(state, to)}: ${TREATY_NAMES[kind]}.`, { kind: "war", factions: [factionId, to] });
}

/** Whether a faction can answer an offer: one made to it that still makes sense. */
export function canAnswer(state: GameState, factionId: FactionId, offerId: number): Check {
  const offer = state.offers.find((o) => o.id === offerId);
  if (!offer || offer.to !== factionId) return { ok: false, reason: "There's no such offer to you." };
  if (treatyBlocked(state, offer.from, offer.to, offer.kind)) return { ok: false, reason: "That offer no longer stands." };
  return { ok: true };
}

/**
 * Answers an offer. Accepted: peace ends the war (and lifts their sieges of
 * each other's cities, which refill their supplies); an alliance or a trade
 * pact is signed, and both sides think better of each other. Refused: neither side may offer the other anything for
 * DIPLOMACY.refusalTurns. Call canAnswer first.
 */
export function answer(state: GameState, offerId: number, accept: boolean): GameState {
  const offer = state.offers.find((o) => o.id === offerId)!;
  let next: GameState = { ...state, offers: state.offers.filter((o) => o.id !== offerId) };
  const [from, to] = [name(state, offer.from), name(state, offer.to)];
  const factions = [offer.from, offer.to];
  if (!accept) {
    next = setRelation(next, offer.from, offer.to, { quietUntil: state.turn + DIPLOMACY.refusalTurns });
    return addLog(next, `${to} refused ${possessive(from)} offer of ${TREATY_NAMES[offer.kind]}.`, { kind: "war", factions });
  }
  if (offer.kind === "peace") {
    next = setRelation(next, offer.from, offer.to, { war: false, truceUntil: state.turn + DIPLOMACY.peaceFaithTurns });
    next = liftSiegesBetween(next, offer.from, offer.to);
    next = addLog(next, `${from} and ${to} made peace.`, { kind: "war", factions, major: true, chronicle: involvesPlayer(state, factions) });
  } else if (offer.kind === "alliance") {
    next = setRelation(next, offer.from, offer.to, { alliance: true });
    next = warmBoth(next, offer.from, offer.to, OPINIONS.allianceSigned);
    next = addLog(next, `${from} and ${to} are now allies.`, { kind: "war", factions, major: true, chronicle: involvesPlayer(state, factions) });
  } else {
    next = setRelation(next, offer.from, offer.to, { trade: true });
    next = warmBoth(next, offer.from, offer.to, OPINIONS.tradeSigned);
    next = addLog(next, `${from} and ${to} signed a trade pact.`, { kind: "war", factions });
  }
  return pruneOffers(next);
}

/** Whether a faction can end its pacts with another: there's an alliance or a trade pact to end. */
export function canEndPact(state: GameState, factionId: FactionId, other: FactionId): Check {
  if (allied(state, factionId, other) || trading(state, factionId, other)) return { ok: true };
  return { ok: false, reason: `You have no pact with ${name(state, other)}.` };
}

/**
 * Ends every pact between two factions, openly and at no cost: attacking
 * within DIPLOMACY.pactFaithTurns still breaks faith (a longer truce already
 * running stands). Call canEndPact first.
 */
export function endPact(state: GameState, factionId: FactionId, other: FactionId): GameState {
  const { alliance, trade, truceUntil } = relationOf(state, factionId, other);
  const what = alliance && trade ? "alliance and trade pact" : alliance ? "alliance" : "trade pact";
  const factions = [factionId, other];
  const next = setRelation(state, factionId, other, {
    alliance: false,
    trade: false,
    truceUntil: Math.max(truceUntil, state.turn + DIPLOMACY.pactFaithTurns),
  });
  return addLog(next, `${name(state, factionId)} ended its ${what} with ${name(state, other)}.`, {
    kind: "war",
    factions,
    major: alliance,
    chronicle: alliance && involvesPlayer(state, factions),
  });
}

const possessive = (s: string) => (s.endsWith("s") ? `${s}'` : `${s}'s`);

/** Lifts every siege either faction holds on the other's cities: supplies refill, as when any siege ends. */
function liftSiegesBetween(state: GameState, a: FactionId, b: FactionId): GameState {
  let cities = state.cities;
  for (const city of Object.values(state.cities)) {
    const between = (city.owner === a && city.besiegedBy === b) || (city.owner === b && city.besiegedBy === a);
    if (!between) continue;
    cities = { ...cities, [city.id]: { ...city, besiegedBy: null, besiegedSince: null, siegeWorks: 0, supplies: maxSupplies(city) } };
  }
  return cities === state.cities ? state : { ...state, cities };
}

/** Drops offers that no longer make sense (the war or pact they're about has changed) or whose sender has fallen. */
function pruneOffers(state: GameState): GameState {
  const offers = state.offers.filter(
    (o) => getFaction(state, o.from)?.alive && getFaction(state, o.to)?.alive && !treatyBlocked(state, o.from, o.to, o.kind),
  );
  return offers.length === state.offers.length ? state : { ...state, offers };
}

/**
 * At the end of a faction's turn, the offers made to it lapse unanswered
 * (offers never hold up a turn), along with any that no longer make sense.
 */
export function lapseOffers(state: GameState, factionId: FactionId): GameState {
  const offers = state.offers.filter((o) => o.to !== factionId);
  return pruneOffers(offers.length === state.offers.length ? state : { ...state, offers });
}

/** The factions a faction is at war with, the Rebels left out. */
export function warsOf(state: GameState, factionId: FactionId): FactionId[] {
  return state.factions.filter((f) => f.alive && !isRebels(f.id) && atWar(state, factionId, f.id)).map((f) => f.id);
}

/** A faction's allies. */
export function alliesOf(state: GameState, factionId: FactionId): FactionId[] {
  return state.factions.filter((f) => f.alive && allied(state, factionId, f.id)).map((f) => f.id);
}

/** A faction's trade partners. */
export function tradePartnersOf(state: GameState, factionId: FactionId): FactionId[] {
  return state.factions.filter((f) => f.alive && trading(state, factionId, f.id)).map((f) => f.id);
}
