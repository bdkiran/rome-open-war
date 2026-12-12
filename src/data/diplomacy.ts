/**
 * Diplomacy: every faction starts at peace with every other (the Rebels are
 * at war with everyone). Attacking or laying siege starts a war; peace,
 * alliances and trade pacts are offered by diplomats and accepted by the
 * other side (see systems/diplomacy.ts and the AI's rules in ai/diplomacy.ts).
 */
export const DIPLOMACY = {
  /**
   * Turns after signing peace during which attacking the other side breaks
   * faith (see distrustTurns).
   */
  peaceFaithTurns: 10,
  /** Turns AIs refuse every offer from a faction that broke faith: attacked an ally, a trade partner, or soon after peace. */
  distrustTurns: 20,
  /** Turns a pair waits after an offer is refused before either may offer that pair anything again. */
  refusalTurns: 5,

  // ---- The AI ----
  /**
   * How many times the soldiers of a faction and its allies the AI needs
   * before it starts a war with it, by how many wars it's already fighting:
   * 0.6 with none, then +0.3 a war. The proposal's 1.5 (+0.5) left wars rare:
   * 10 started a game and 82 battles over 8 seeds, against master's 338 (see
   * docs/DECISIONS.md, Diplomacy).
   */
  strengthToAttack: (wars: number): number => 0.6 + 0.3 * wars,
  /** The AI offers and accepts peace when it has under this share of its enemy's soldiers... */
  losingSoldierShare: 2 / 3,
  /** ...or has lost a city to that enemy within this many turns... */
  losingCityTurns: 10,
  /** ...or is at war with at least this many factions. */
  peaceAtWars: 2,
  /** A neighbour with this many times a faction's soldiers is a threat: two factions it threatens ally against it. */
  threatShare: 1.5,
  /** Diplomats each AI keeps. */
  aiDiplomats: 2,
  /**
   * Trade pacts an AI holds at most. With no cap it signed one with nearly
   * every faction a route could reach (62 of 120 pairs by turn 100), and since
   * it never attacks a trade partner, wars stopped. Two still made foreign
   * trade 42% of AI trade gold; one brings it to about a quarter.
   */
  aiTradePacts: 1,
} as const;

/**
 * Bribes: a diplomat next to another faction's army in the field, led by a
 * general, offers him gold to bring his army over. Loyalty is rolled when a
 * general rises (GENERALS.newStats: 5 to 8); deeds and triumphs move it
 * (GENERALS.deeds), and low enough he may rebel (GENERALS.rebellion). See
 * docs/DECISIONS.md, Diplomacy: bribes.
 */
export const BRIBE = {
  /** A general this loyal or more always refuses. */
  loyalAt: 8,
  /** Chance he takes the gold, for each point of Loyalty under loyalAt: at 5, three times this. */
  chancePerPoint: 0.15,
  /** The price: this share of what the army would cost to train as it stands (every regiment, its soldiers and tier)... */
  costShare: 0.3,
  /** ...raised by this share for each point of the general's Authority. */
  perAuthority: 0.1,
} as const;

/**
 * Diplomats carry every offer: one must stand in the other faction's land.
 * Like scouts, they're not regiments: they never fight, block nothing and
 * can't be caught or killed.
 */
export const DIPLOMAT = {
  /** Gold, paid when it's queued. */
  cost: 100,
  /** Gold a turn, paid with the armies' upkeep. */
  upkeep: 3,
  /** Movement points a turn: an infantryman's pace and a bit. */
  movement: 16,
  /** The Market level a city needs to train one. */
  marketLevel: 1,
  /** Diplomats each faction starts with, in its capital. */
  starting: 1,
  /** People a diplomat dismissed in its own territory adds to that city. */
  people: 1,
} as const;
