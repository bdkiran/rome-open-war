/** How the AI behaves. Tune its aggression and caution here. */
export const AI = {
  /** Attack only when our expected strength beats the defender's by this factor. */
  attackMargin: 1.1,
  /** Send a field army out only when it's this much stronger than the target's defenders. */
  launchMargin: 1.25,
  /** Smallest field army worth sending, in regiments. */
  minLaunchRegiments: 4,

  /**
   * A city with fewer people than this trains no regiments unless it's
   * empty or threatened: soldiers come out of its people, and recruiting
   * drained small border towns to nothing.
   */
  minRecruitPopulation: 2000,
  /** Regiments every city keeps at home, at minimum. */
  baseGarrison: 2,
  capitalGarrison: 3,
  /**
   * ...and a city with no foreign city (Rebels' included) within threatRadius
   * tiles: nothing near it to fear. Half of the AI's cities are such, and the
   * flat minimum kept 61% of its regiments at home. Never 0: an empty city
   * counts as an emergency and hires at once. A capital keeps capitalGarrison.
   */
  interiorGarrison: 1,
  /**
   * The AI moves its capital (free, at any time) to the city that would raise
   * the order of all its cities, added up, by at least this much.
   */
  capitalMoveGain: 20,
  /** Enemy armies within this many tiles of a city count as a threat to it. */
  threatRadius: 6,
  /**
   * A general in a garrison rides out, before the blow, when an army at war
   * with his faction within escapeRadius tiles (a day's march: armies march
   * and storm in one turn) would take the city with this
   * chance or better (the battle preview's odds, the garrison fighting to the
   * last). 90% of generals who died fell in stormed garrisons (see
   * docs/proposals/ai-defence.md): the city falls, but he lives.
   */
  abandonAt: 0.6,
  escapeRadius: 6,
  /**
   * A faction with this many cities keeps a reserve: reserveRegiments more
   * regiments in its most central city, which ride out to one of its cities
   * threatened (an army at war within rallyRadius tiles) when they can reach
   * it this turn and would turn the odds there. 0 regiments: no reserve.
   */
  reserveCities: 4,
  reserveRegiments: 3,
  rallyRadius: 6,
  /**
   * A faction whose city lies within this many tiles of one of ours is a
   * neighbour (as is any faction whose land touches ours): someone to go to
   * war with, build up against, or fear (see neighboursOf in ai/assess.ts).
   */
  neighbourRadius: 6,
  /**
   * A faction with no neighbour counts this many of the nearest living
   * factions as neighbours, however far. Without them the edge factions
   * (no land touching anyone's, no city within neighbourRadius) never went
   * to war and saved forever (see DECISIONS, Diplomacy: edge factions).
   */
  nearestNeighbours: 2,
  /** Garrison regiments to keep per enemy regiment nearby (the city bonus covers the rest). */
  garrisonPerThreat: 0.8,

  /** A field army falls back when an adjacent enemy is this much stronger than it. */
  retreatMargin: 1.1,
  /**
   * A field army outside its own land with fewer soldiers than this share of
   * its regiments' full size marches home to refill (0: never). Without it,
   * beaten remnants lingered in enemy land to be chased down one by one.
   */
  regroupBelow: 0.5,

  /** Attack an army besieging one of our cities when our strength at least matches theirs by this factor. */
  reliefMargin: 1.0,
  /** A besieged garrison sallies out at these odds... */
  sallyMargin: 1.0,
  /** ...and, once its city is this many turns from surrendering, at these much worse ones: it's lost anyway. */
  desperateTurns: 2,
  desperateMargin: 0.6,
  /**
   * On its last turn of supplies, a garrison attacks at any odds: it will be
   * destroyed when the city surrenders anyway, so it goes down fighting.
   */
  lastStandTurns: 1,

  /** When picking a target city, each tile of distance counts like this many defending soldiers. */
  distanceWeight: 40,
  /**
   * The leader: the faction holding the most cities, strictly, if it holds at
   * least this many (about a tenth of the map). AI factions gang up on it.
   */
  leaderCities: 6,
  /**
   * When picking a target, a city of the leader's scores this times its usual
   * cost (defenders and distance), so it looks that much easier to take and
   * nobody runs away with the game unchallenged. The player can be the leader.
   */
  leaderTargetWeight: 0.5,
  /** Keep at least this share of income free after upkeep; only emergencies ignore it. */
  upkeepHeadroom: 0.25,
  /**
   * Turns sooner a field army must reach its target by sea than by land to
   * sail (boarding and landing each take a turn of their own; see ai/voyages.ts).
   */
  voyageGain: 2,
  /** A field army that would sail waits for an empty fleet of ours this many turns' sailing away, rather than march. */
  fleetWaitTurns: 2,

  /** Below this much gold, a conquered city is exterminated for its plunder (otherwise enslaved or occupied). */
  plunderWhenBelow: 100,
  /** Gold wanted in hand before taxes come back down after a debt. */
  recoveredGold: 300,
  /** A city with this share of its capacity is full: it pays high taxes, since it can't grow anyway. */
  fullCity: 0.95,
  /**
   * Public order the AI holds its cities above: it never taxes a city high
   * if that would put its order below this (the Unrest line); a city that would be below it
   * on normal taxes gets low taxes, and more garrison (see data/order.ts).
   */
  orderFloor: 30,
  /**
   * Most regiments the AI adds to a city's garrison for its order: past
   * this, it lowers the taxes instead of parking an army there.
   */
  orderGarrisonMax: 4,
  /** An AI army that's attacked withdraws, if it can, when its chance of holding (the battle panel's odds, from its side) is under this. */
  withdrawBelow: 0.4,
  /** Gold kept back for emergencies before anything is built. */
  buildReserve: 100,
  /**
   * Gold kept back for the army while one of its cities is besieged: only what's
   * above it goes on building, in the cities that aren't. Without it, one siege
   * stopped every city building however full the treasury.
   */
  siegeReserve: 2000,
  /**
   * Regiments per city the AI wants before it stops training to save for a
   * government building it can't yet afford (see governmentToSave in ai/ai.ts).
   */
  regimentsBeforeGovernment: 3,
  /** Regiments per city the AI wants before it saves up for other buildings instead of more field regiments. */
  regimentsBeforeSaving: 5,
  /** It saves for a building only if its income would pay for it within this many turns. */
  savingTurns: 10,
  /**
   * While upkeep is under this share of income, a field regiment comes before
   * any building but a government one. Without it buildings took 70% of the
   * AI's gold, and armies stayed the same size as income quadrupled. It's low
   * on purpose: 0.2 and above starved the economy (see DECISIONS, Sieges).
   */
  armyUpkeepShare: 0.15,
  /**
   * ...and only with this much gold in hand. Below it, buildings and watchtowers
   * buy first as usual, so the army takes the surplus and not the economy's share.
   */
  armyFirstGold: 500,
  /**
   * Choosing a muster city, each level of unit building above the first is worth
   * this many tiles of distance: better troops are worth a longer march.
   */
  musterTilesPerTier: 4,
  /**
   * A faction with gold to spare raises field regiments in one more city, besides
   * its muster city, for every this many cities it holds: with one city training
   * one regiment a turn, a big empire's gold had nowhere to go. Swept in docs/DECISIONS.md.
   */
  citiesPerExtraMuster: 2,
  /** Gold in hand before the extra cities train: they spend the surplus, not the buildings' share. */
  extraMusterGold: 2000,
  /** ...and only while upkeep is under this share of income. */
  extraMusterUpkeepShare: 0.3,
  /**
   * A faction campaigns against its cheapest target city, and one more for every
   * this many cities it holds: with a single target, an empire of 20 cities sent
   * all its armies at one city, like a faction of three. Swept in docs/DECISIONS.md.
   */
  citiesPerFront: 4,
  /**
   * When one of its cities is besieged, the armies within this many tiles come to
   * its relief. The others carry on: one siege used to call back every army.
   */
  reliefRadius: 12,
  /**
   * Watchtowers the AI builds in the region of each city that borders
   * another faction's land. Its own limit: the game has none.
   */
  watchtowersPerBorderCity: 1,
  /**
   * Scouts the AI keeps: this many, plus one for every citiesPerExtraScout cities.
   * Its garrisons no longer march out to look at a city they can't see (see
   * attackAction), so scouts do the looking: two, not one.
   */
  baseScouts: 2,
  citiesPerExtraScout: 5,
  /** How close to its target city a scout rides, in tiles: close enough to see the garrison. */
  scoutStandoff: 3,
} as const;
