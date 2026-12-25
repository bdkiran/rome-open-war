import { getFaction, type FactionId, type GameState } from "@/core/state.js";
import { AI } from "@/data/ai.js";
import { DIFFICULTIES, USUAL_ATTITUDE, type Attitude } from "@/data/difficulty.js";
import { isRebels } from "@/data/rebels.js";

/**
 * How AI factions treat another faction at this game's difficulty: the player,
 * the leader, or anyone else (USUAL_ATTITUDE). A player who leads gets the
 * harsher of the two, value by value: they don't add up.
 */
export function attitudeTo(state: GameState, other: FactionId): Attitude {
  const { player, leader } = DIFFICULTIES[state.difficulty];
  const isPlayer = getFaction(state, other)?.controller === "human";
  const isLeader = leaderOf(state) === other;
  if (!isPlayer && !isLeader) return USUAL_ATTITUDE;
  const toPlayer = { ...USUAL_ATTITUDE, ...player };
  const toLeader = { ...USUAL_ATTITUDE, ...leader };
  if (!isLeader) return toPlayer;
  if (!isPlayer) return toLeader;
  return {
    warStrength: Math.min(toPlayer.warStrength, toLeader.warStrength),
    targetWeight: Math.min(toPlayer.targetWeight, toLeader.targetWeight),
  };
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
