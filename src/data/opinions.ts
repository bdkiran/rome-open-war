/**
 * Opinions: how each faction sees each other one, from -100 to 100, and each
 * faction's reputation with everyone, on the same scale. Both start at 0 (see
 * systems/opinions.ts, and docs/DECISIONS.md, "Opinions"). "Share" means a
 * share of the way left to -100 or 100, so the same deed moves an opinion
 * less the nearer it already is.
 */
export const OPINIONS = {
  /** Lowest and highest an opinion or a reputation can be, and the ends every share leads toward. */
  limit: 100,

  // ---- Wrongs: only the wronged side's opinion falls ----
  /** Share the victim's opinion falls when it's attacked at peace... */
  attacked: 1 / 5,
  /** ...again if that broke faith... */
  betrayed: 1 / 5,
  /** ...and when it loses a city to them. */
  cityTaken: 1 / 5,
  /** With each of these, the share the opinions of the victim's allies fall and its enemies' rise. */
  onlookers: 1 / 20,

  // ---- Pacts: both sides' opinions rise ----
  /** Points on signing an alliance. */
  allianceSigned: 20,
  /** Points on signing a trade pact. */
  tradeSigned: 7,

  // ---- Fighting in an ally's battle ----
  /** Points the ally's opinion of the helper rises. */
  helpedAlly: 20,
  /** Share the opinions of that ally's other allies rise. */
  helpedAllysAllies: 1 / 20,

  /** Points a deed moves a faction's reputation. */
  reputation: { brokeFaith: -50, helpedAlly: 10, occupy: 0, enslave: -2, exterminate: -5 },

  // ---- Every round ----
  /** Share opinions and reputations fade back toward 0. */
  fade: 1 / 50,
  /** Share an opinion rises for each pact held: one for an alliance, one for trade. */
  perPact: 1 / 50,
  /** Share everyone's opinion of the leader (the faction with the most cities) falls. */
  leader: 1 / 50,

  // ---- What the AI does with its view of a faction (its opinion plus their reputation) ----
  /** The soldiers it needs to start a war with them rise or fall by this share a point... */
  warPerPoint: 0.01,
  /** ...to no less and no more than these times the usual. */
  warLeast: 0.25,
  warMost: 2,
  /** It signs a trade pact at this view or better. */
  tradeAt: -10,
  /** It allies against a shared threat at this view or better... */
  threatAllyAt: -20,
  /** ...and with no threat at all at this one. */
  allyAt: 40,
  /** It ends its pacts with a faction it views worse than this. */
  endPactAt: -15,
} as const;
