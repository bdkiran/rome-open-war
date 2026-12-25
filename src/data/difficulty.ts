/**
 * Difficulty: how the AI treats the person playing and the strongest faction.
 * It never changes what the AI earns or sees, only whom it turns on. Diplomacy
 * follows: an AI signs no pact with a faction it means to attack. Chosen on the start screen and kept in the game state. See
 * docs/DECISIONS.md, "Difficulty".
 */
export type Difficulty = "easy" | "hard";

/** How AI factions treat another faction. */
export interface Attitude {
  /** Times the soldiers it usually needs before starting a war with them (DIPLOMACY.strengthToAttack). Lower is more aggressive. */
  warStrength: number;
  /** Times the usual cost of their cities when it picks a target. Lower draws more attacks. */
  targetWeight: number;
}

/** How AIs treat everyone but the player and the strongest faction, at every difficulty. */
export const USUAL_ATTITUDE: Attitude = {
  warStrength: 1,
  targetWeight: 1,
};

/**
 * Each difficulty's attitude to the player and to the leader (the faction
 * with the most cities, see leaderOf in systems/opinions.ts), where it differs from
 * the usual one. The leader draws the AI the same at both. A player who leads gets the harsher of the two, value by value.
 */
export const DIFFICULTIES: Record<Difficulty, { name: string; summary: string; player: Partial<Attitude>; leader: Partial<Attitude> }> = {
  easy: {
    name: "Easy",
    summary: "AI factions treat you like any other.",
    player: {},
    leader: { targetWeight: 0.5 },
  },
  hard: {
    name: "Hard",
    summary: "AI factions are much quicker to go to war with you.",
    player: { warStrength: 0.25, targetWeight: 0.5 },
    leader: { targetWeight: 0.5 },
  },
};

/** The start screen's choice if the player makes none. */
export const DEFAULT_DIFFICULTY: Difficulty = "easy";
