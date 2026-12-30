/** Battle numbers. See systems/combat.ts for how a battle is fought. */
export const COMBAT = {
  /**
   * Soldiers each soldier kills per round, times its attack over the target's
   * armor (or its missiles over piercingArmor). Sets how many rounds a battle
   * lasts, not who wins.
   */
  killRate: 0.06,
  /**
   * How much each soldier a side has beyond the enemy's number adds to its
   * melee blows: 0.25 means a quarter of one, as few find someone to fight; 1
   * would be every soldier striking. They still count in full for how much
   * the side can lose, and missiles fly from all of them. Near 0, battles
   * against a last stand never end.
   */
  extraMen: 0.25,
  /**
   * What armor-piercing blows and missiles strike against when the target
   * wears more (a lighter target is struck at its own armor), so piercing is
   * never worse than a plain blow and is worth more the heavier the target's
   * armor. About the lightest armor of trained troops; militia wear less.
   */
  piercingArmor: 10,
  /** Missiles count this much against mounted troops, and only in the first round: horsemen close fast. */
  missilesVsMounted: 0.5,
  /** Movement each regiment that attacks spends on the battle. With less left, it spends what it has. */
  attackMovementCost: 6,
  /** How far a routed army flees, in tiles. With nowhere to go, it fights to the death. */
  fleeTiles: 3,
  /**
   * How far an army that's attacked falls back if it withdraws instead of
   * fighting, in tiles: the same way a routed army flees, but losing nothing.
   * Once until its owner's next turn.
   */
  withdrawTiles: 3,
  /**
   * Share of its movement an army that withdrew starts its owner's next turn
   * with (rounded down to half points), so it can't march straight back and
   * attack.
   */
  withdrawMovement: 0.25,
  /** Share of a routed army's survivors lost as it flees, whoever chases it. */
  routLoss: 0.1,
  /** Fleeing soldiers cut down by each of the winner's surviving horsemen (counted at their tier's stats). */
  cavalryPursuit: 0.5,
  /** A fleeing regiment left with less than this share of a full regiment scatters and is lost. */
  scatterBelow: 0.1,
  /** A battle ends after this many rounds at most; the side that lost the bigger share breaks. */
  maxRounds: 30,
  /**
   * When a unit breaks, every unit still fighting on its side loses this much
   * of its morale for each share of the side's soldiers the broken unit
   * brought: militia half the side, breaking, take 0.125 off the rest.
   */
  breakShock: 0.25,
  /**
   * The most morale a unit can have, with tier and general added: everyone
   * who can flee breaks in the end (an elite unit with a general would
   * otherwise fight to the last man).
   */
  moraleCap: 0.95,
  /** Losses dealt by each side in each round are multiplied by a random factor within ± this amount. */
  roundRandomness: 0.9,
  /**
   * How many rounds a battle usually lasts, for the quick strength estimate
   * (battleStrength): missiles and the charge count for their share of it.
   */
  typicalRounds: 8,
  /** Battles fought out, with the dice, to estimate the odds the AI attacks and withdraws by. */
  previewBattles: 200,
  /**
   * Extra defense for an army defending a city: 0.1 means +10%. Walls
   * (data/buildings.ts) and the terrain bonus are added on top. The defender
   * deals that much more and takes that much less, so +50% makes a garrison
   * fight like one nearly twice its size (extraMen helps it too).
   */
  cityDefenseBonus: 0.1,
} as const;

/**
 * What a won battle is called, by the share of its soldiers the winner lost:
 * close from `close` up, crushing below `crushing`, and plain in between.
 */
export const VERDICT = { close: 0.35, crushing: 0.1 } as const;

/**
 * How a side fights a battle, picked by each side when it starts: Steady
 * (hold the line: the battle as it always was), Aggressive (close fast) or
 * Skirmish (keep your distance). The other side's pick is hidden until the
 * battle is fought.
 */
export type Stance = "steady" | "aggressive" | "skirmish";

/** The stances, in the order they're offered. Steady first: it's the default. */
export const STANCES: readonly Stance[] = ["steady", "aggressive", "skirmish"];

/** What each stance is called, for the battle panel and reports. */
export const STANCE_NAMES: Record<Stance, string> = { steady: "Steady", aggressive: "Aggressive", skirmish: "Skirmish" };

/**
 * What the stances do: how the two lines meet, not what each unit's stats
 * are. Aggressive spreads wide and closes fast, Skirmish keeps its distance,
 * and a Steady line lets the enemy do neither of Aggressive's. Each beats one
 * of the others (docs/DECISIONS.md, Combat: stances are how the lines meet).
 */
export const STANCE_RULES = {
  /** The stance each one gets the better of. */
  beats: { steady: "aggressive", aggressive: "skirmish", skirmish: "steady" } as Record<Stance, Stance>,
  /** How much more a side deals in melee when its stance beats the enemy's: 0.1 means +10%. */
  counterEdge: 0.1,
  /** What each soldier beyond the enemy's number adds to an Aggressive side's blows, in place of COMBAT.extraMen. Not against Steady. */
  extraMenAggressive: 0.75,
  /** Rounds of missiles both sides lose to an Aggressive side (every shooter keeps at least one). Not against Steady. */
  roundsLost: 1,
  /** Rounds of missiles both sides gain when one Skirmishes. Not against Aggressive. */
  roundsGained: 1,
};
