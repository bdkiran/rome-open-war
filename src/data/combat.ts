/** Battle numbers. See systems/combat.ts for how a battle is fought. */
export const COMBAT = {
  /**
   * Soldiers each soldier kills per round, times its attack over the target's
   * armor (or its ranged over arrowDivisor). Sets how many rounds a battle
   * lasts, not who wins.
   */
  killRate: 0.06,
  /**
   * Ranged is divided by this, since arrows ignore armor and so have no armor
   * to be measured against: it's about what a line soldier's armor is worth.
   */
  arrowDivisor: 10,
  /** Rounds of volleys before the lines meet, when only ranged troops fight. */
  volleys: 2,
  /** Arrows count this much against mounted troops, and only in the first volley: horsemen close fast. */
  rangedVsMounted: 0.5,
  /** Movement each regiment that attacks spends on the battle. With less left, it spends what it has. */
  attackMovementCost: 6,
  /** A side breaks, and is routed, once it has lost this share of its soldiers. */
  breakPoint: 0.5,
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
  /** Losses dealt by each side in each round are multiplied by a random factor within ± this amount. */
  roundRandomness: 0.9,
  /**
   * How many rounds a battle usually lasts, for the quick strength estimate
   * (battleStrength): volleys and the charge count for their share of it.
   */
  typicalRounds: 8,
  /** Battles fought out, with the dice, to estimate the odds shown before an attack. */
  previewBattles: 200,
  /**
   * Extra defense for an army defending a city: 0.1 means +10%. Walls
   * (data/buildings.ts) and the terrain bonus are added on top. The defender
   * deals that much more and takes that much less, so +50% makes a garrison
   * fight like one 1.5 times its size.
   */
  cityDefenseBonus: 0.1,
} as const;
