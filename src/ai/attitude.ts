import { getFaction, type FactionId, type GameState } from "@/core/state.js";
import { DIFFICULTIES, USUAL_ATTITUDE, type Attitude } from "@/data/difficulty.js";
import { leaderOf } from "@/systems/opinions.js";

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
