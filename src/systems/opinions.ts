import { allied, atWar, pairKey, relationOf, trading, type FactionId, type GameState, type Relation } from "@/core/state.js";
import { AI } from "@/data/ai.js";
import { OPINIONS } from "@/data/opinions.js";
import { isRebels } from "@/data/rebels.js";

const { limit } = OPINIONS;
const clamp = (x: number) => Math.max(-limit, Math.min(limit, x));
/** A share of the way from `from` to `goal`. */
const toward = (from: number, goal: number, share: number) => from + (goal - from) * share;

/** How `viewer` sees `other` from what has passed between them, -100 to 100. Each side has its own opinion. */
export function opinionOf(state: GameState, viewer: FactionId, other: FactionId): number {
  return relationOf(state, viewer, other).opinion[viewer] ?? 0;
}

/** What everyone holds for or against a faction, -100 to 100. */
export function reputationOf(state: GameState, factionId: FactionId): number {
  return state.reputation[factionId] ?? 0;
}

/** What `viewer` acts on: its own opinion of `other` plus the other's reputation, -100 to 100. */
export function viewOf(state: GameState, viewer: FactionId, other: FactionId): number {
  return clamp(opinionOf(state, viewer, other) + reputationOf(state, other));
}

/** Sets one side's opinion of the other. The Rebels have none, and nobody has one of them. */
function setOpinion(state: GameState, viewer: FactionId, other: FactionId, value: number): GameState {
  if (viewer === other || isRebels(viewer) || isRebels(other)) return state;
  const relation = relationOf(state, viewer, other);
  const changed: Relation = { ...relation, opinion: { ...relation.opinion, [viewer]: clamp(value) } };
  return { ...state, relations: { ...state.relations, [pairKey(viewer, other)]: changed } };
}

/** Moves one side's opinion a share of the way to -100 or 100. */
function moveOpinion(state: GameState, viewer: FactionId, other: FactionId, goal: number, share: number): GameState {
  return setOpinion(state, viewer, other, toward(opinionOf(state, viewer, other), goal, share));
}

/** Raises both sides' opinions of each other by some points: they signed something. */
export function warmBoth(state: GameState, a: FactionId, b: FactionId, points: number): GameState {
  return setOpinion(setOpinion(state, a, b, opinionOf(state, a, b) + points), b, a, opinionOf(state, b, a) + points);
}

/** Moves a faction's reputation by some points. */
export function changeReputation(state: GameState, factionId: FactionId, points: number): GameState {
  if (points === 0 || isRebels(factionId)) return state;
  return { ...state, reputation: { ...state.reputation, [factionId]: clamp(reputationOf(state, factionId) + points) } };
}

/** The living factions besides these two, the Rebels left out. */
function onlookers(state: GameState, a: FactionId, b: FactionId): FactionId[] {
  return state.factions.filter((f) => f.alive && !isRebels(f.id) && f.id !== a && f.id !== b).map((f) => f.id);
}

/**
 * `offender` wrongs `victim`: the victim's opinion of it falls by `share`,
 * the victim's allies' a little, and the victim's enemies' rises a little.
 * What the offender thinks of anyone doesn't change.
 */
export function wrong(state: GameState, offender: FactionId, victim: FactionId, share: number): GameState {
  if (isRebels(offender) || isRebels(victim)) return state;
  let next = moveOpinion(state, victim, offender, -limit, share);
  for (const other of onlookers(state, offender, victim)) {
    if (allied(state, other, victim)) next = moveOpinion(next, other, offender, -limit, OPINIONS.onlookers);
    else if (atWar(state, other, victim)) next = moveOpinion(next, other, offender, limit, OPINIONS.onlookers);
  }
  return next;
}

/** `helper` fought in its ally's battle, won or lost: the ally thinks better of it, the ally's other allies a little, and its reputation rises. */
export function thankHelper(state: GameState, helper: FactionId, ally: FactionId): GameState {
  let next = setOpinion(state, ally, helper, opinionOf(state, ally, helper) + OPINIONS.helpedAlly);
  next = changeReputation(next, helper, OPINIONS.reputation.helpedAlly);
  for (const other of onlookers(state, helper, ally)) {
    if (allied(state, other, ally)) next = moveOpinion(next, other, helper, limit, OPINIONS.helpedAllysAllies);
  }
  return next;
}

/**
 * Once a round: every opinion fades toward 0, rises for each pact held, and
 * falls if it's of the leader; every reputation fades toward 0.
 */
export function driftOpinions(state: GameState): GameState {
  const factions = state.factions.filter((f) => f.alive && !isRebels(f.id)).map((f) => f.id);
  const leader = leaderOf(state);
  const relations = { ...state.relations };
  factions.forEach((a, i) => {
    for (const b of factions.slice(i + 1)) {
      const pacts = Number(allied(state, a, b)) + Number(trading(state, a, b));
      const drifted = (viewer: FactionId, other: FactionId) => {
        const now = opinionOf(state, viewer, other);
        return clamp(
          now - now * OPINIONS.fade + (limit - now) * OPINIONS.perPact * pacts + (leader === other ? (-limit - now) * OPINIONS.leader : 0),
        );
      };
      const opinion = { [a]: drifted(a, b), [b]: drifted(b, a) };
      if (opinion[a] === 0 && opinion[b] === 0) continue;
      relations[pairKey(a, b)] = { ...relationOf(state, a, b), opinion };
    }
  });
  const reputation = Object.fromEntries(Object.entries(state.reputation).map(([id, value]) => [id, toward(value, 0, OPINIONS.fade)]));
  return { ...state, relations, reputation };
}

/** The leader for each map of cities: asked for many times a turn, and it only changes with them. */
const leaderByCities = new WeakMap<GameState["cities"], FactionId | null>();

/**
 * The strongest faction, whom the AI gangs up on: the one holding the most
 * cities, if strictly more than any other and at least AI.leaderCities. Null
 * if there's none. The Rebels never count. City owners are known to everyone,
 * so the AI's fogged view sees the same leader.
 */
export function leaderOf(state: GameState): FactionId | null {
  const known = leaderByCities.get(state.cities);
  if (known !== undefined) return known;
  const held = new Map<FactionId, number>();
  for (const city of Object.values(state.cities)) {
    if (isRebels(city.owner)) continue;
    held.set(city.owner, (held.get(city.owner) ?? 0) + 1);
  }
  const [first, second] = [...held.entries()].sort((a, b) => b[1] - a[1]);
  const leader = !first || first[1] < AI.leaderCities || (second && second[1] === first[1]) ? null : first[0];
  leaderByCities.set(state.cities, leader);
  return leader;
}
