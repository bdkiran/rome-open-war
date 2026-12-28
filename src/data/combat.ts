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
 * A unit's formation under a stance: changes to its battle stats. Multipliers
 * scale a stat; `shield` and `armorPiercing` are added; `range` replaces it
 * (so archers can shoot fewer or more rounds before the lines meet).
 */
export interface Formation {
  attack?: number;
  armor?: number;
  bonusVsMounted?: number;
  charge?: number;
  missiles?: number;
  armorPiercing?: number;
  shield?: number;
  range?: number;
}

/**
 * Each unit's formation under Aggressive and Skirmish. Steady changes
 * nothing, and militia fight the same way whatever the stance. A general's
 * bodyguard takes the cavalry's formation. Every formation trades a strength
 * for a weakness, so the right stance depends on the army and on the enemy's
 * (docs/DECISIONS.md, Combat: battle stances). Found by a search over
 * thousands of tables, then tuned with the unit stats: every stance is some
 * army's best pick, and no regiment matchup changes winner when both sides
 * pick their best stance.
 */
export const FORMATIONS: Record<Exclude<Stance, "steady">, Partial<Record<"spearmen" | "swordsmen" | "archers" | "skirmishers" | "cavalry", Formation>>> = {
  aggressive: {
    /** Levelled spears: more attack, looser against horse. */
    spearmen: { attack: 1.1, bonusVsMounted: 0.51 },
    /** Wedge: hits harder and pierces more, guards less. */
    swordsmen: { attack: 1.1, armorPiercing: 0.1, armor: 0.65 },
    /** Advance and loose: one round of arrows, a little harder, then the lines meet sooner. */
    archers: { range: 1, missiles: 1.3 },
    /** Close and throw: harder javelins, less armor. */
    skirmishers: { missiles: 1.3, armor: 0.75 },
    /** Charge: a bigger charge and attack, less armor. */
    cavalry: { charge: 2.3, attack: 1.13, armor: 0.8 },
  },
  skirmish: {
    /** Open order: shields up against missiles, much weaker in the press. */
    spearmen: { shield: 0.15, armor: 0.55 },
    /** Locked shields: block missiles, strike far less. */
    swordsmen: { shield: 0.41, attack: 0.64 },
    /** Long range: a third round of arrows, less armor. */
    archers: { range: 3, armor: 0.55 },
    /** Harass: two throws of lighter javelins, weaker in melee. */
    skirmishers: { range: 2, missiles: 0.65, attack: 0.8 },
    /** Screen and harass: more armor, a smaller charge and attack. */
    cavalry: { armor: 1.24, charge: 0.3, attack: 0.78 },
  },
};

/** Shields can't block more than this share of missiles, whatever the formation. */
export const MAX_SHIELD = 0.9;
