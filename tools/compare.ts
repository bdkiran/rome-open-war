/**
 * Balance comparison: plays the same AI-vs-AI games (one per seed) with the
 * current code and, with --base, with another version from git, and prints
 * the two side by side. A single game is noisy (one early war changes
 * everything after it), so judge a change by the medians over several seeds.
 *
 *   npm run compare                                  # current code, seeds 1-4
 *   npm run compare -- --base master                 # against master
 *   npm run compare -- --base HEAD~1 --seeds 6 --turns 60 --garrison
 *
 * --base takes any git ref. That version is checked out in a temporary
 * worktree, built there and removed afterwards; uncommitted changes count as
 * the current code. Games run in parallel, one Node process each (--jobs to
 * limit them). --garrison gives the passive player strong garrisons, as in
 * `npm run simulate`. --runaway has the AI play the player's faction from a
 * head start, as a stand-in for a strong human (versions before it ignore it,
 * so compare it between runs of the current code). --victory short|long|conquest
 * picks how the games can be won (a long campaign if left out), --difficulty
 * easy|hard how the AI treats the player and the leader, and --goals
 * 12,20,4 sets the goals' numbers for the current code's games: a short
 * campaign's cities, and a long one's cities and key cities.
 *
 * Each game runs in a worker process started with the register hook of the
 * version it plays, so the `@/` imports below the worker resolve to that
 * version's build. That's why the worker loads the game modules by path and
 * reads the final state field by field: it must work with older versions.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Action } from "@/core/actions.js";
import type { GameState } from "@/core/state.js";

/** One game's numbers. */
interface GameMetrics {
  seed: number;
  invalid: number;
  stuck: number;
  aiInDebt: number;
  factionsFallen: number;
  citiesChangedHands: number;
  battles: number;
  battleRounds: number;
  maxRoundsShare: number;
  earlyConquests: number;
  leaderTargeted: number;
  playerTargeted: number;
  playerCities30: number;
  playerCities60: number;
  playerCitiesEnd: number;
  firstPlayerAttack: number;
  leaderRounds: number;
  largest30: number;
  largest60: number;
  largestEnd: number;
  largestLead: number;
  earlyTreasury: number;
  earlyBuildings: number;
  merges: number;
  level1: number;
  level2: number;
  level3: number;
  medianAiIncome: number;
  medianAiGold: number;
  totalAiGold: number;
  isolatedGoldShare: number;
  aiSoldiers: number;
  watchtowers: number;
  veterans: number;
  seasoned: number;
  topLevel: number;
  regiments: number;
  regimentsPerCity: number;
  upkeepShare: number;
  upkeepShare10: number;
  upkeepShare30: number;
  upkeepShare60: number;
  regimentCost10: number;
  regimentCost30: number;
  regimentCost60: number;
  regimentCostEnd: number;
  fieldArmies: number;
  fieldArmySize: number;
  fieldArmyMedian: number;
  basicShare: number;
  militiaShare: number;
  spearmenShare: number;
  swordsmenShare: number;
  skirmishersShare: number;
  archersShare: number;
  cavalryShare: number;
  walledSieges: number;
  walledSiegesAbandoned: number;
  walledStorms: number;
  stormSiegeTurns: number;
  stormWorks: number;
  stormsAboveMinimum: number;
  surrenders: number;
  scouts: number;
  citiesWithRoads: number;
  templeLevels: number;
  withdrawals: number;
  caught: number;
  caughtShare: number;
  fledCaught: number;
  destroyedOutright: number;
  remnantBattles: number;
  batteredTurns: number;
  stragglerTurns: number;
  flights: number;
  fartherFromHome: number;
  prompts: number;
  attackSteady: number;
  attackAggressive: number;
  attackSkirmish: number;
  defendSteady: number;
  defendAggressive: number;
  defendSkirmish: number;
  smallerWins: number;
  msPerAction: number;
  landRoutes: number;
  seaRoutes: number;
  routeTurnsCut: number;
  tradeShare: number;
  gamesWon: number;
  winningTurn: number;
  mostKeyCities: number;
  boatsOrdered: number;
  bribesOffered: number;
  bribesTaken: number;
  bribesOfPlayer: number;
  bribeGold: number;
  boatsEnd: number;
  boatsTopShare: number;
  landings: number;
  regimentsCarried: number;
  mercenariesHired: number;
  mercenariesToppedUp: number;
  mercenariesAlive: number;
  generalsGranted: number;
  generalsFallen: number;
  generalsAlive: number;
  generalLifetime: number;
  generalTraits: number;
  generalArmiesWin: number;
  deedTraits: number;
  deedTraitsEach: number;
  badTraitShare: number;
  idleShare: number;
  oldAgeDeaths: number;
  familyComeOfAge: number;
  cardsDrawn: number;
  cardRate: number;
  cardsLoyalty: number;
  cardGold: number;
  eventTraits: number;
  rebellions: number;
  rebellionCities: number;
  triumphs: number;
  honoured: number;
  resentful: number;
  disloyalShare: number;
  loyaltyEnd: number;
  oldestGeneral: number;
  carthage30: number;
  carthageEnd: number;
  renowned: number;
  veteran: number;
  timid: number;
  butcher: number;
  just: number;
  idle: number;
  ambitious: number;
  old: number;
  wagesShare: number;
  revolts: number;
  revoltsPutDown: number;
  revoltsReturned: number;
  revoltsToRebels: number;
  capitalsMoved: number;
  capitalsChosen: number;
  bigCapitalFalls: number;
  bigCapitalKept: number;
  revoltsAfterFall: number;
  rebelCities: number;
  restlessTurns: number;
  riots: number;
  unrestTurns: number;
  highTaxTurns: number;
  lowTaxTurns: number;
  garrisonRegiments: number;
  conqueredGarrison: number;
  goodHarvests: number;
  poorHarvests: number;
  rebelArmies: number;
  rebelArmyCities: number;
  rebelArmiesDestroyed: number;
  rebelArmyLifetime: number;
  pairsFought10: number;
  pairsFought25: number;
  pairsFought: number;
  pairsAtWar10: number;
  pairsAtWar25: number;
  pairsAtWarEnd: number;
  warsStarted: number;
  peaceTreaties: number;
  alliancesEnd: number;
  tradePactsEnd: number;
  foreignTradeShare: number;
  neverAtWar: number;
  seconds: number;
}

/** The rows of the table, in order, with how to label them. */
const ROWS: { key: keyof GameMetrics; label: string }[] = [
  { key: "medianAiIncome", label: "Median AI net income/turn" },
  { key: "medianAiGold", label: "Median AI treasury" },
  { key: "totalAiGold", label: "All AI treasuries together" },
  { key: "isolatedGoldShare", label: "...held by factions with no neighbour, %" },
  { key: "aiSoldiers", label: "AI soldiers" },
  { key: "citiesChangedHands", label: "Cities not with first owner" },
  { key: "factionsFallen", label: "Factions fallen" },
  { key: "battles", label: "Battles" },
  { key: "battleRounds", label: "...rounds each, median ×10" },
  { key: "maxRoundsShare", label: "...fought to the round limit, %" },
  { key: "earlyConquests", label: "Cities not with first owner, turn 30" },
  { key: "leaderTargeted", label: "AI attacks and sieges on the faction with most cities, %" },
  { key: "playerTargeted", label: "AI attacks and sieges on the player, %" },
  { key: "firstPlayerAttack", label: "...first one, turn (none: the last turn)" },
  { key: "playerCities30", label: "Player's cities, turn 30" },
  { key: "playerCities60", label: "...turn 60" },
  { key: "playerCitiesEnd", label: "...at the end" },
  { key: "leaderRounds", label: "Rounds with a leader (most cities, strictly, 6+)" },
  { key: "largest30", label: "Largest faction's cities, turn 30" },
  { key: "largest60", label: "...turn 60" },
  { key: "largestEnd", label: "...at the end" },
  { key: "largestLead", label: "...its lead over the second, at the end" },
  { key: "earlyTreasury", label: "Median AI treasury, turn 10" },
  { key: "earlyBuildings", label: "AI building levels by turn 20" },
  { key: "merges", label: "AI merges" },
  { key: "level1", label: "Cities at level 1" },
  { key: "level2", label: "Cities at level 2" },
  { key: "level3", label: "Cities at level 3" },
  { key: "watchtowers", label: "Watchtowers" },
  { key: "scouts", label: "Scouts" },
  { key: "regiments", label: "Regiments alive" },
  { key: "regimentsPerCity", label: "AI regiments per city, median ×10" },
  { key: "upkeepShare10", label: "AI upkeep, % of income, turn 10" },
  { key: "upkeepShare30", label: "...turn 30" },
  { key: "upkeepShare60", label: "...turn 60" },
  { key: "upkeepShare", label: "...at the end (median)" },
  { key: "regimentCost10", label: "Spearmen regiment's upkeep, % of AI income per city ×10, turn 10" },
  { key: "regimentCost30", label: "...turn 30" },
  { key: "regimentCost60", label: "...turn 60" },
  { key: "regimentCostEnd", label: "...at the end" },
  { key: "fieldArmies", label: "AI field armies" },
  { key: "fieldArmySize", label: "Regiments per field army, largest" },
  { key: "fieldArmyMedian", label: "...median over every round, ×10" },
  { key: "basicShare", label: "AI regiments of basic tier, %" },
  { key: "militiaShare", label: "AI regiments of militia, %" },
  { key: "spearmenShare", label: "...of spearmen, %" },
  { key: "swordsmenShare", label: "...of swordsmen, %" },
  { key: "skirmishersShare", label: "...of skirmishers, %" },
  { key: "archersShare", label: "...of archers, %" },
  { key: "cavalryShare", label: "...of cavalry, %" },
  { key: "walledSieges", label: "Sieges of walled cities" },
  { key: "walledSiegesAbandoned", label: "...walked away from" },
  { key: "walledStorms", label: "Storms of walled cities" },
  { key: "stormSiegeTurns", label: "...siege turns first, median ×10" },
  { key: "stormWorks", label: "...siege works at the storm, median ×10" },
  { key: "stormsAboveMinimum", label: "...with more works than needed" },
  { key: "surrenders", label: "Cities that surrendered" },
  { key: "veterans", label: "Regiments at experience 1-2" },
  { key: "seasoned", label: "Regiments at experience 3-5" },
  { key: "topLevel", label: "Regiments at experience 6" },
  { key: "citiesWithRoads", label: "Cities with roads" },
  { key: "templeLevels", label: "Temple levels built, at the end" },
  { key: "withdrawals", label: "Withdrawals from an attack" },
  { key: "caught", label: "...caught and fought the same round" },
  { key: "caughtShare", label: "...caught, % of withdrawals" },
  { key: "fledCaught", label: "Routed armies caught again the same round" },
  { key: "destroyedOutright", label: "Armies destroyed outright (beaten, nowhere to flee)" },
  { key: "remnantBattles", label: "Battles against a remnant (under 1/4 of the attackers)" },
  { key: "batteredTurns", label: "AI army-turns battered (<1/2) in another's land" },
  { key: "stragglerTurns", label: "AI field-army-turns with another of theirs within 2" },
  { key: "flights", label: "Flights and withdrawals" },
  { key: "fartherFromHome", label: "...ending farther from home" },
  { key: "prompts", label: "Attack prompts the player would have seen" },
  { key: "attackSteady", label: "Attackers' stance, battles that aren't chases: Steady, %" },
  { key: "attackAggressive", label: "...Aggressive, %" },
  { key: "attackSkirmish", label: "...Skirmish, %" },
  { key: "defendSteady", label: "Defenders' stance, battles that aren't chases: Steady, %" },
  { key: "defendAggressive", label: "...Aggressive, %" },
  { key: "defendSkirmish", label: "...Skirmish, %" },
  { key: "smallerWins", label: "Battles won by the side with fewer soldiers, %" },
  { key: "msPerAction", label: "AI milliseconds per action ×10" },
  { key: "landRoutes", label: "Trade routes by land, at the end" },
  { key: "seaRoutes", label: "Trade routes by sea, at the end" },
  { key: "routeTurnsCut", label: "Land route-turns cut, %" },
  { key: "tradeShare", label: "Trade, % of AI city gold" },
  { key: "gamesWon", label: "Games won before the last turn" },
  { key: "winningTurn", label: "...on turn (0: not won)" },
  { key: "mostKeyCities", label: "Most key cities held by one faction" },
  { key: "bribesOffered", label: "Bribes offered" },
  { key: "bribesTaken", label: "...taken (armies that changed sides)" },
  { key: "bribesOfPlayer", label: "...of them the player's" },
  { key: "bribeGold", label: "...gold paid for them" },
  { key: "boatsOrdered", label: "Boats ordered" },
  { key: "boatsEnd", label: "...afloat at the end" },
  { key: "boatsTopShare", label: "...one faction's largest share of them, %" },
  { key: "landings", label: "Landings from boats" },
  { key: "regimentsCarried", label: "...regiments landed" },
  { key: "mercenariesHired", label: "Mercenary regiments hired" },
  { key: "mercenariesToppedUp", label: "...soldiers topped up" },
  { key: "mercenariesAlive", label: "...still serving at the end" },
  { key: "generalsGranted", label: "Generals risen" },
  { key: "generalsFallen", label: "...fallen" },
  { key: "generalsAlive", label: "...alive at the end" },
  { key: "generalLifetime", label: "...turns lived, fallen ones, median" },
  { key: "generalTraits", label: "...traits each at the end, median ×10" },
  { key: "generalArmiesWin", label: "...battles won when led, %" },
  { key: "deedTraits", label: "Traits from deeds gained (and Old)" },
  { key: "renowned", label: "...Renowned" },
  { key: "veteran", label: "...Veteran" },
  { key: "timid", label: "...Timid" },
  { key: "butcher", label: "...Butcher" },
  { key: "just", label: "...Just" },
  { key: "idle", label: "...Idle" },
  { key: "ambitious", label: "...Ambitious" },
  { key: "old", label: "...Old" },
  { key: "deedTraitsEach", label: "AI generals' deed traits each at the end, median ×10" },
  { key: "badTraitShare", label: "...with a bad trait (Timid, Butcher, Idle, Ambitious), %" },
  { key: "idleShare", label: "...Idle, %" },
  { key: "oldAgeDeaths", label: "Generals dead of old age" },
  { key: "familyComeOfAge", label: "Family members come of age as generals" },
  { key: "cardsDrawn", label: "Event cards drawn" },
  { key: "cardRate", label: "...per general-turn, % ×10" },
  { key: "cardsLoyalty", label: "...changing Loyalty, %" },
  { key: "cardGold", label: "...gold they moved, net" },
  { key: "eventTraits", label: "...traits they gave (Drunkard, Pious, Popular, Corrupt, Learned)" },
  { key: "rebellions", label: "Generals' rebellions" },
  { key: "rebellionCities", label: "...cities they took with them" },
  { key: "triumphs", label: "Triumphs held" },
  { key: "honoured", label: "...Honoured" },
  { key: "resentful", label: "...Resentful" },
  { key: "disloyalShare", label: "AI generals disloyal at the end, %" },
  { key: "loyaltyEnd", label: "AI generals' Loyalty at the end, median" },
  { key: "oldestGeneral", label: "Oldest general at the end, age" },
  { key: "carthage30", label: "Carthage's cities (Hannibal), turn 30" },
  { key: "carthageEnd", label: "...at the end" },
  { key: "wagesShare", label: "Generals' wages, % of AI upkeep" },
  { key: "riots", label: "Riots" },
  { key: "revolts", label: "Revolts" },
  { key: "revoltsPutDown", label: "...put down by the garrison" },
  { key: "revoltsReturned", label: "...handing the city back" },
  { key: "revoltsToRebels", label: "...going over to the rebels" },
  { key: "capitalsMoved", label: "Capitals moved after a fall" },
  { key: "capitalsChosen", label: "Capitals moved by choice" },
  { key: "bigCapitalFalls", label: "Capitals lost by factions of 6+ cities" },
  { key: "bigCapitalKept", label: "...their cities still held 20 turns on, %" },
  { key: "revoltsAfterFall", label: "Revolts within 10 turns of a capital's fall" },
  { key: "rebelCities", label: "Rebel cities at the end" },
  { key: "restlessTurns", label: "AI city-turns Restless/Uneasy, %" },
  { key: "unrestTurns", label: "AI city-turns in Unrest, %" },
  { key: "highTaxTurns", label: "AI city-turns on high taxes, %" },
  { key: "lowTaxTurns", label: "AI city-turns on low taxes, %" },
  { key: "garrisonRegiments", label: "AI garrison regiments, median ×10" },
  { key: "conqueredGarrison", label: "...in cities taken in the last 30 turns ×10" },
  { key: "goodHarvests", label: "Good harvests" },
  { key: "poorHarvests", label: "Poor harvests" },
  { key: "rebelArmies", label: "Rebel armies risen" },
  { key: "rebelArmyCities", label: "...cities they took" },
  { key: "rebelArmiesDestroyed", label: "...destroyed" },
  { key: "rebelArmyLifetime", label: "...turns before destroyed, median" },
  { key: "pairsFought10", label: "Pairs of factions that have fought, turn 10" },
  { key: "pairsFought25", label: "...turn 25" },
  { key: "pairsFought", label: "...at the end" },
  { key: "pairsAtWar10", label: "Pairs at war, turn 10 (no diplomacy: every pair)" },
  { key: "pairsAtWar25", label: "...turn 25" },
  { key: "pairsAtWarEnd", label: "...at the end" },
  { key: "warsStarted", label: "Wars started" },
  { key: "peaceTreaties", label: "Peace treaties signed" },
  { key: "alliancesEnd", label: "Alliances, at the end" },
  { key: "tradePactsEnd", label: "Trade pacts, at the end" },
  { key: "foreignTradeShare", label: "Foreign trade, % of AI trade gold" },
  { key: "neverAtWar", label: "Living factions never at war all game" },
  { key: "seconds", label: "Seconds per game" },
];

/** The six great capitals, by name (see keyCities in data/scenarios/romanWorld.ts). */
const KEY_CITIES = ["Roma", "Carthago", "Pella", "Corinthus", "Antiochia", "Alexandria"];

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const option = (name: string) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : undefined;
};

if (flag("worker")) {
  await runWorker();
} else {
  await runComparison();
}

// ---- Worker: one game -------------------------------------------------------

/** Plays one game with the version at --root and prints its numbers as JSON. */
async function runWorker(): Promise<void> {
  const root = option("root")!;
  const load = (path: string) => import(pathToFileURL(join(root, "build", path)).href);
  const { simulate } = await load("tools/simulation.js");
  // Turns a year: 1 before the calendar had seasons.
  const turnsPerYear: number = (await load("src/data/gameSetup.js")).GAME_SETUP.turnsPerYear ?? 1;
  // Loyalty under this may rebel (5 before rebellion existed: only for this row).
  const disloyalAt: number = (await load("src/data/generals.js")).GENERALS.rebellion?.disloyalAt ?? 5;
  const cities_ = await load("src/systems/cities.js");
  // The map's context, handed over as the game starts (see prepare below).
  let ctx: unknown;
  // Since public order is worked out from the map, cityStats and factionIncome take the context first.
  const withCtx = Boolean((await load("src/systems/order.js").catch(() => ({}))).cityOrder);
  const cityStats = (s: GameState, c: object) => (withCtx ? cities_.cityStats(ctx, s, c) : cities_.cityStats(s, c));
  const factionIncome = (s: GameState, id: string): number => (withCtx ? cities_.factionIncome(ctx, s, id) : cities_.factionIncome(s, id));
  // A city's order: worked out (since the rework) or stored (before it). Versions before public order have none.
  const orderModule = await load("src/systems/order.js").catch(() => ({}));
  const ORDER_DATA = (await load("src/data/order.js").catch(() => ({}))).ORDER as { bands?: { content: number } } | undefined;
  const contentFrom = ORDER_DATA?.bands?.content ?? 50;
  const orderOf = (s: GameState, city: object): number | undefined =>
    orderModule.cityOrder ? orderModule.cityOrder(ctx, s, city).total : (city as { order?: number }).order;
  const armies_ = await load("src/systems/armies.js");
  const { factionUpkeep } = armies_;
  // A regiment's price against what a city earns: the fade of upkeep, whatever the AI fields.
  const spearmenUpkeep = (): number => armies_.upkeepFor("spearmen", regimentSizeOf("spearmen"), 1);
  const upkeepAt: Record<number, { share: number; cost: number }> = {};
  const upkeepNow = (s: GameState) => {
    const alive = s.factions.filter((f) => f.alive && f.controller === "ai" && f.id !== "rebels");
    const share = median(alive.map((f) => Math.round((factionUpkeep(s, f.id) / Math.max(1, factionIncome(s, f.id))) * 100)));
    const cost = median(alive.map((f) => {
      const cities = Object.values(s.cities).filter((c) => c.owner === f.id).length;
      return Math.round((spearmenUpkeep() / Math.max(1, factionIncome(s, f.id) / Math.max(1, cities))) * 1000);
    }));
    return { share, cost };
  };
  // Versions before trade have no routes: every trade row shows 0.
  type Route = { by: string; cut?: boolean };
  const tradeRoutes: (s: GameState, city: object) => Route[] = (await load("src/systems/cities.js")).tradeRoutes ?? (() => []);
  const routeTurns = { all: 0, cut: 0 };
  // Versions before public order have no order: those rows show 0.
  const order = { revolts: 0, putDown: 0, returned: 0, toRebels: 0, riots: 0, capitals: 0, chosen: 0, cityTurns: 0, restless: 0, unrest: 0, high: 0, low: 0 };
  const garrisons: number[] = [];
  const conqueredGarrisons: number[] = [];
  const takenOn = new Map<string, number>();
  // Capitals lost (not moved by choice): who lost one, when, and how many cities it held just before.
  const falls: { faction: string; round: number; before: number }[] = [];
  const cityCountsByRound: Record<string, number>[] = [];
  const lastFall = new Map<string, number>();
  let capitalsBefore: Record<string, string> | null = null;
  let revoltsAfterFall = 0;

  // Events (versions before them show 0): harvests and rebel armies, read from the log as it grows.
  const events = { good: 0, poor: 0, risen: 0, took: 0, destroyed: 0, lifetimes: [] as number[] };
  let lastLog = 0;
  const readLog = (s: GameState) => {
    for (const entry of s.log) {
      if (entry.id <= lastLog) continue;
      lastLog = entry.id;
      if (entry.text.startsWith("Good harvest at ")) events.good++;
      if (entry.text.startsWith("Poor harvest at ")) events.poor++;
      if (entry.text.startsWith("Rebels have risen near ")) events.risen++;
      if (/^Rebels captured |surrendered to Rebels\.|, and Rebels marched in\./.test(entry.text)) events.took++;
    }
  };
  // Rebel armies in the field, by id, with the turn each was first seen; one gone from the map was destroyed.
  const rebelArmies = new Map<string, number>();
  const watchRebels = (s: GameState) => {
    const cityTiles = new Map(Object.values(s.cities).map((c) => [c.tile, c.owner] as const));
    for (const army of Object.values(s.armies)) {
      if (army.owner === "rebels" && cityTiles.get(army.tile) !== "rebels" && !rebelArmies.has(army.id)) rebelArmies.set(army.id, s.turn);
    }
    for (const [id, born] of [...rebelArmies]) {
      const army = s.armies[id];
      if (army && cityTiles.get(army.tile) !== "rebels") continue;
      rebelArmies.delete(id);
      if (!army) {
        events.destroyed++;
        events.lifetimes.push(s.turn - born);
      }
    }
  };

  const seed = Number(option("seed"));
  let firstOwners: Record<string, string> | null = null;
  const started = performance.now();
  const mercenaries = { hired: 0, toppedUp: 0 };
  const boats = { ordered: 0, landings: 0, carried: 0 };
  const bribes = { offered: 0, taken: 0, ofPlayer: 0, gold: 0 };
  // Versions before generals have none: every generals row shows 0.
  const withdraws = { done: 0, caught: 0, fledCaught: 0, destroyed: 0 };
  // Battle lengths, early conquest and merges: how fronts (formations) change the fighting.
  const maxRounds: number = await load("src/data/combat.js").then((m) => m.COMBAT.maxRounds, () => 30);
  const fighting = { rounds: [] as number[], atLimit: 0, early: 0, merges: 0 };
  // The opening: how much gold the AI holds, and how much it has built.
  const opening = { treasury: 0, buildings: 0 };
  // Who the AI goes after: the faction with the most cities, and the player.
  const targets = { all: 0, leader: 0, player: 0, firstPlayer: 0, leaderRounds: 0, largest: {} as Record<number, number> };
  // The player's cities over time, and the size of every AI field army each round.
  const playerCities: Record<number, number> = {};
  const fieldSizes: number[] = [];
  const humanCities = (s: GameState) => {
    const human = new Set(s.factions.filter((f) => f.controller === "human").map((f) => f.id));
    return Object.values(s.cities).filter((c) => human.has(c.owner)).length;
  };
  const cityCounts = (s: GameState) => {
    const held = new Map<string, number>();
    for (const c of Object.values(s.cities)) if (c.owner !== "rebels") held.set(c.owner, (held.get(c.owner) ?? 0) + 1);
    return [...held.entries()].sort((a, b) => b[1] - a[1]);
  };
  /** The faction holding strictly the most cities, of any number; null on a tie. */
  const mostCities = (s: GameState): string | null => {
    const [first, second] = cityCounts(s);
    return first && (!second || second[1] < first[1]) ? first[0] : null;
  };
  // Chases: battles against remnants, battered armies lingering abroad, and where beaten armies run.
  const regimentSizeOf: (unit: string) => number = await load("src/data/units.js").then((m) => m.regimentSize ?? (() => 100), () => () => 100);
  const chase = { remnant: 0, battered: 0, stragglers: 0, flights: 0, farther: 0 };
  // Stances in battles that aren't chases (versions before stances have none), and upsets.
  const stances = { attack: {} as Record<string, number>, defend: {} as Record<string, number>, counted: 0, smallerWon: 0, battles: 0 };
  const soldiersIn = (forces: object) => Object.values(forces as Record<string, number>).reduce((n, x) => n + x, 0);
  const distance = (a: string, b: string): number => (ctx as { topology: { distance(a: string, b: string): number } }).topology.distance(a, b);
  const homeDistance = (s: GameState, owner: string, tile: string) =>
    Math.min(...Object.values(s.cities).filter((c) => c.owner === owner).map((c) => distance(tile, c.tile)));
  const generals = { granted: 0, fallen: 0, lifetimes: [] as number[], born: new Map<string, number>(), ledBattles: 0, ledWins: 0 };
  const DEEDS = ["renowned", "veteran", "timid", "butcher", "just", "idle", "ambitious", "honoured", "resentful", "old"] as const;
  const deedsGained = Object.fromEntries(DEEDS.map((d) => [d, 0])) as Record<(typeof DEEDS)[number], number>;
  let oldAgeDeaths = 0;
  // Event cards (versions before the deck show 0): each card's line, matched by its text.
  type Card = { text: string; effect: { trait?: string; stats?: { loyalty?: number }; gold?: number } };
  const deck: Card[] = await load("src/data/generalEvents.js").then((m) => m.GENERAL_EVENTS.cards, () => []);
  const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const cardPatterns = deck.map((c) => ({ card: c, re: new RegExp("^" + escape(c.text).replace("\\{general\\}", ".+").replace("\\{place\\}", ".+") + "[:.]") }));
  const cards = { drawn: 0, loyalty: 0, gold: 0, traits: 0, generalTurns: 0 };
  let familyComeOfAge = 0;
  const loyalty = { rebellions: 0, rebellionCities: 0, triumphs: 0 };
  let carthage30 = 0;
  type Led = { id: string; soldiers: number; general?: { traits: string[]; age: number; born: number } };
  const generalsIn = (s: GameState) =>
    new Map(Object.values(s.armies).flatMap((a) => (a.regiments as Led[]).filter((r) => r.general).map((r) => [r.id, a.owner] as const)));
  const sieges = { laid: 0, abandoned: 0, storms: 0, aboveMinimum: 0, surrenders: 0, siegeTurns: [] as number[], works: [] as number[] };
  // Versions before siege works have none, so every storm counts as 0 works.
  const worksOf = (city: object) => (city as { siegeWorks?: number }).siegeWorks ?? 0;
  // Diplomacy (versions before it have every pair at war): pairs that fought, wars, treaties.
  type Relations = Record<string, { war: boolean; alliance: boolean; trade: boolean }>;
  const relationsOf = (s: GameState) => (s as { relations?: Relations }).relations;
  const livingIds = (s: GameState) => s.factions.filter((f) => f.alive && f.id !== "rebels").map((f) => f.id);
  const pairsAtWar = (s: GameState) => {
    const ids = livingIds(s);
    const relations = relationsOf(s);
    if (!relations) return (ids.length * (ids.length - 1)) / 2;
    return Object.entries(relations).filter(([key, r]) => r.war && key.split("|").every((id) => ids.includes(id))).length;
  };
  const diplomacy = { fought: new Set<string>(), fought10: 0, fought25: 0, atWar10: 0, atWar25: 0, wars: 0, peace: 0, warring: new Set<string>() };
  // Campaign goals: --victory picks the preset (versions before the presets ignore it); --goals
  // shortCities,longCities,keyCities sets their numbers for this game.
  if (option("goals")) {
    const [shortCities, longCities, keyCitiesNeeded] = option("goals")!.split(",").map(Number);
    Object.assign((await load("src/data/gameSetup.js")).VICTORY, { shortCities, longCities, keyCitiesNeeded });
  }
  // Each round's standing towards the campaign goals, and who won and how: in the worker's output for a script to read, not in the table.
  const track: [turn: number, faction: string, cities: number, keyCities: number, rivalsFallen: number][] = [];
  const result = simulate({
    turns: Number(option("turns")),
    seed,
    victory: option("victory"),
    garrison: flag("garrison"),
    runaway: flag("runaway"),
    difficulty: option("difficulty"),
    prepare: (c: unknown, s: GameState) => {
      ctx = c;
      return s;
    },
    onRound: (s: GameState) => {
      for (const f of s.factions) {
        const rivals = (f as { rivals?: string[] }).rivals ?? [];
        if (!f.alive || f.id === "rebels") continue;
        const held = Object.values(s.cities).filter((c) => c.owner === f.id);
        const fallen = rivals.length > 0 && rivals.every((r) => !s.factions.find((x) => x.id === r)?.alive);
        track.push([s.turn, f.id, held.length, held.filter((c) => KEY_CITIES.includes(c.name)).length, fallen ? 1 : 0]);
      }
      if (s.turn === 10) [diplomacy.fought10, diplomacy.atWar10] = [diplomacy.fought.size, pairsAtWar(s)];
      if (s.turn === 25) [diplomacy.fought25, diplomacy.atWar25] = [diplomacy.fought.size, pairsAtWar(s)];
      readLog(s);
      watchRebels(s);
      if (deck.length > 0 && s.turn >= 5) {
        cards.generalTurns += Object.values(s.armies).filter((a) => a.owner !== "rebels").reduce((n, a) => n + a.regiments.filter((r) => (r as { general?: object }).general).length, 0);
      }
      {
        const counts: Record<string, number> = {};
        const capitals: Record<string, string> = {};
        for (const c of Object.values(s.cities)) {
          counts[c.owner] = (counts[c.owner] ?? 0) + 1;
          if (c.isCapital) capitals[c.owner] = c.id;
        }
        for (const [faction, id] of Object.entries(capitalsBefore ?? {})) {
          if (faction === "rebels" || s.cities[id].owner === faction) continue;
          lastFall.set(faction, s.turn);
          const before = cityCountsByRound[cityCountsByRound.length - 1]?.[faction] ?? 0;
          if (before >= 6) falls.push({ faction, round: cityCountsByRound.length, before });
        }
        cityCountsByRound.push(counts);
        capitalsBefore = capitals;
      }
      firstOwners ??= Object.fromEntries(Object.values(s.cities).map((c) => [c.id, c.owner]));
      if (s.turn === 30) fighting.early = Object.values(s.cities).filter((c) => firstOwners![c.id] !== c.owner).length;
      if (s.turn === 30) carthage30 = Object.values(s.cities).filter((c) => c.owner === "carthage").length;
      const aiNow = s.factions.filter((f) => f.alive && f.controller === "ai" && f.id !== "rebels");
      if (s.turn === 10) opening.treasury = median(aiNow.map((f) => f.gold));
      if ((s.turn === 10 || s.turn === 30 || s.turn === 60) && !upkeepAt[s.turn]) upkeepAt[s.turn] = upkeepNow(s);
      {
        const ranked = cityCounts(s);
        if (ranked[0] && ranked[0][1] >= 6 && (!ranked[1] || ranked[1][1] < ranked[0][1])) targets.leaderRounds++;
        if (s.turn === 30 || s.turn === 60) targets.largest[s.turn] = ranked[0]?.[1] ?? 0;
        if (s.turn === 30 || s.turn === 60) playerCities[s.turn] = humanCities(s);
      }
      if (s.turn === 20) {
        const aiIdsNow = new Set(aiNow.map((f) => f.id));
        opening.buildings = Object.values(s.cities)
          .filter((c) => aiIdsNow.has(c.owner))
          .reduce((n, c) => n + Object.values((c as { buildings?: Record<string, number> }).buildings ?? {}).reduce((m, l) => m + l, 0), 0);
      }
      const aiFactions = new Set(s.factions.filter((f) => f.controller === "ai" && f.id !== "rebels").map((f) => f.id));
      for (const a of Object.values(s.armies)) {
        if (!aiFactions.has(a.owner)) continue;
        const land = s.territory[a.tile]?.owner;
        if (!land || land === a.owner) continue;
        const soldiers = a.regiments.reduce((n, r) => n + r.soldiers, 0);
        const full = a.regiments.reduce((n, r) => n + regimentSizeOf(r.unit), 0);
        if (soldiers < full / 2) chase.battered++;
      }
      // Field armies (outside their own cities) with another of their own field armies close by.
      const field = Object.values(s.armies).filter((a) => aiFactions.has(a.owner) && !Object.values(s.cities).some((c) => c.tile === a.tile && c.owner === a.owner));
      for (const a of field) {
        if (field.some((b) => b !== a && b.owner === a.owner && distance(a.tile, b.tile) <= 2)) chase.stragglers++;
      }
      for (const a of field) fieldSizes.push(a.regiments.length);
      for (const city of Object.values(s.cities)) {
        if (city.owner === "rome") continue;
        order.cityTurns++;
        const level = orderOf(s, city);
        if (level !== undefined && level < contentFrom && level >= 30) order.restless++;
        if (level !== undefined && level < 30) order.unrest++;
        if (city.taxRate === "high") order.high++;
        if (city.taxRate === "low") order.low++;
        const army = Object.values(s.armies).find((a) => a.tile === city.tile && a.owner === city.owner);
        const regiments = army ? army.regiments.length : 0;
        garrisons.push(regiments);
        const taken = takenOn.get(city.id);
        if (taken !== undefined && s.turn - taken < 30) conqueredGarrisons.push(regiments);
      }
      for (const city of Object.values(s.cities)) {
        for (const r of tradeRoutes(s, city)) {
          if (r.by !== "land") continue;
          routeTurns.all++;
          if (r.cut) routeTurns.cut++;
        }
      }
    },
    // Versions before this option ignore it, and show 0 in the siege rows.
    onAction: (before: GameState, given: Action, factionId: string, after: GameState) => {
      // A Fight answer to a paused attack is that attack, for every row below. Versions before withdrawing have none.
      const paused = (before as { pendingAttack?: { armyId: string; regimentIds: string[]; target: string } | null }).pendingAttack;
      const answer = given as { type: string; choice?: string };
      if (answer.type === "answerAttack" && answer.choice === "withdraw") withdraws.done++;
      const action: Action = answer.type === "answerAttack" && answer.choice === "fight" && paused
        ? ({ type: "attack", armyId: paused.armyId, regimentIds: paused.regimentIds, target: paused.target } as Action)
        : given;
      {
        const was = relationsOf(before) ?? {};
        for (const [key, r] of Object.entries(relationsOf(after) ?? {})) {
          if (r.war && !was[key]?.war) {
            diplomacy.wars++;
            for (const id of key.split("|")) diplomacy.warring.add(id);
          }
          if (!r.war && was[key]?.war) diplomacy.peace++;
        }
      }
      for (const battle of after.battles) {
        if (battle.id < before.nextBattleNumber) continue;
        if (battle.attacker !== "rebels" && battle.defender !== "rebels") {
          diplomacy.fought.add([battle.attacker, battle.defender].sort().join("|"));
          if (!relationsOf(after)) diplomacy.warring.add(battle.attacker).add(battle.defender);
        }
        fighting.rounds.push(battle.rounds);
        if (battle.rounds >= maxRounds) fighting.atLimit++;
        if (!battle.loserFled) withdraws.destroyed++;
        if (soldiersIn(battle.defenderForces) < soldiersIn(battle.attackerForces) / 4) chase.remnant++;
        else {
          const b = battle as { attackerStance?: string; defenderStance?: string };
          if (b.attackerStance && b.defenderStance) {
            stances.counted++;
            stances.attack[b.attackerStance] = (stances.attack[b.attackerStance] ?? 0) + 1;
            stances.defend[b.defenderStance] = (stances.defend[b.defenderStance] ?? 0) + 1;
          }
        }
        const attackerSoldiers = soldiersIn(battle.attackerForces);
        const defenderSoldiers = soldiersIn(battle.defenderForces);
        if (attackerSoldiers !== defenderSoldiers) {
          stances.battles++;
          if (battle.attackerWon === attackerSoldiers < defenderSoldiers) stances.smallerWon++;
        }
        const held = Object.values(before.armies).find((a) => a.tile === battle.tile);
        if ((held as { withdrew?: true } | undefined)?.withdrew) withdraws.caught++;
        if ((held as { fled?: true } | undefined)?.fled) withdraws.fledCaught++;
      }
      // An army that fled or withdrew in this action: marked, and on a new tile.
      const tileBefore = new Map(Object.values(before.armies).flatMap((a) => a.regiments.map((r) => [r.id, a.tile] as const)));
      for (const a of Object.values(after.armies)) {
        const marked = a as { fled?: true; withdrew?: true };
        if (!marked.fled && !marked.withdrew) continue;
        const was = a.regiments.map((r) => tileBefore.get(r.id)).find((t) => t !== undefined && t !== a.tile);
        if (!was) continue;
        chase.flights++;
        if (homeDistance(before, a.owner, a.tile) > homeDistance(before, a.owner, was)) chase.farther++;
      }
      readLog(after);
      if (action.type === "mergeRegiments") fighting.merges++;
      if (action.type === "settleCity") takenOn.set(action.cityId, after.turn);
      for (const entry of after.log) {
        if (entry.id < before.nextLogNumber) continue;
        if (entry.text.includes(" revolted against ")) {
          order.revolts++;
          const city = Object.values(before.cities).find((c) => entry.text.startsWith(`${c.name} revolted against `));
          const fell = city ? lastFall.get(city.owner) : undefined;
          if (fell !== undefined && entry.turn - fell <= 10) revoltsAfterFall++;
        }
        if (entry.text.includes("The garrison put it down")) order.putDown++;
        if (entry.text.includes(" and returned to ")) order.returned++;
        if (entry.text.includes(" and declared for no one")) order.toRebels++;
        if (entry.text.includes(" is rioting: ")) order.riots++;
        if (entry.text.includes(" died of old age at ")) oldAgeDeaths++;
        if (entry.text.includes(" comes of age at ")) familyComeOfAge++;
        const drawn = cardPatterns.find((p) => p.re.test(entry.text))?.card;
        if (drawn) {
          cards.drawn++;
          if (drawn.effect.stats?.loyalty || drawn.effect.trait === "popular" || drawn.effect.trait === "corrupt") cards.loyalty++;
          cards.gold += drawn.effect.gold ?? 0;
          if (drawn.effect.trait) cards.traits++;
        }
        if (/ rebels against .*: his army of /.test(entry.text)) {
          loyalty.rebellions++;
          if (/ regiments? and .* declare for no one/.test(entry.text)) loyalty.rebellionCities++;
        }
        if (entry.text.includes(" holds a triumph in ")) loyalty.triumphs++;
        const deed = entry.text.match(/ is now (renowned|veteran|timid|butcher|just|idle|ambitious|honoured|resentful|old): /);
        if (deed) deedsGained[deed[1] as (typeof DEEDS)[number]]++;
        if (entry.text.includes(" capital moves to ")) action.type === "moveCapital" ? order.chosen++ : order.capitals++;
      }
      const was = generalsIn(before);
      const now = generalsIn(after);
      for (const id of now.keys()) {
        if (!was.has(id)) {
          generals.granted++;
          generals.born.set(id, after.turn);
        }
      }
      for (const id of was.keys()) {
        if (now.has(id)) continue;
        generals.fallen++;
        if (generals.born.has(id)) generals.lifetimes.push(after.turn - generals.born.get(id)!);
      }
      if (action.type === "attack" && after.battles.length > 0 && after.nextBattleNumber > before.nextBattleNumber) {
        const battle = after.battles[after.battles.length - 1];
        const ledBy = (owner: string) => Object.values(before.armies).some((a) => a.owner === owner && (a.regiments as Led[]).some((r) => r.general)
          && (a.tile === battle.tile || a.id === action.armyId));
        for (const [owner, won] of [[battle.attacker, battle.attackerWon], [battle.defender, !battle.attackerWon]] as const) {
          if (!ledBy(owner)) continue;
          generals.ledBattles++;
          if (won) generals.ledWins++;
        }
      }
      // Versions before boats have no such actions, and show 0.
      const plain = action as { type: string; fleetId?: string };
      if (plain.type === "trainBoat") boats.ordered++;
      // Versions before bribes have no such action, and show 0.
      if (plain.type === "bribe") {
        bribes.offered++;
        const armyId = (action as { armyId?: string }).armyId!;
        const victim = before.armies[armyId]?.owner;
        if (after.armies[armyId]?.owner === factionId) {
          bribes.taken++;
          if (before.factions.find((f) => f.id === victim)?.controller === "human") bribes.ofPlayer++;
          const gold = (s: GameState) => s.factions.find((f) => f.id === factionId)?.gold ?? 0;
          bribes.gold += gold(before) - gold(after);
        }
      }
      if (plain.type === "land") {
        boats.landings++;
        const fleets = (before as { fleets?: Record<string, { cargo: { regiments: unknown[] } | null }> }).fleets ?? {};
        boats.carried += fleets[plain.fleetId!]?.cargo?.regiments.length ?? 0;
      }
      // Versions before mercenaries have no such action, and show 0.
      if ((action as { type: string }).type === "hireMercenaries") mercenaries.hired++;
      if ((action as { type: string }).type === "topUpMercenaries") {
        const soldiers = (s: GameState) => Object.values(s.armies).reduce((n, a) => n + a.regiments.reduce((m, r) => m + r.soldiers, 0), 0);
        mercenaries.toppedUp += soldiers(after) - soldiers(before);
      }
      if ((action.type === "attack" || action.type === "besiege") && before.factions.find((f) => f.id === factionId)?.controller === "ai") {
        const city = Object.values(before.cities).find((c) => c.tile === action.target);
        const owner = city?.owner ?? Object.values(before.armies).find((a) => a.tile === action.target)?.owner;
        if (owner) {
          targets.all++;
          if (owner === mostCities(before)) targets.leader++;
          if (before.factions.find((f) => f.id === owner)?.controller === "human") {
            targets.player++;
            targets.firstPlayer ||= before.turn;
          }
        }
      }
      if (action.type === "besiege") {
        const city = Object.values(before.cities).find((c) => c.tile === action.target);
        if (city && city.buildings.walls > 0) sieges.laid++;
      }
      if (action.type === "attack") {
        const city = Object.values(before.cities).find((c) => c.tile === action.target);
        const garrisoned = Object.values(before.armies).some((a) => a.tile === action.target);
        if (city && city.owner !== factionId && city.buildings.walls > 0 && garrisoned) {
          sieges.storms++;
          sieges.siegeTurns.push(city.besiegedBy === factionId && city.besiegedSince !== null ? before.turn - city.besiegedSince : 0);
          sieges.works.push(worksOf(city));
          if (Math.floor(worksOf(city)) > city.buildings.walls) sieges.aboveMinimum++;
        }
      }
      for (const city of Object.values(before.cities)) {
        if (city.besiegedBy !== factionId) continue;
        const now = after.cities[city.id];
        if (action.type === "endTurn" && now.owner === factionId) sieges.surrenders++;
        if (action.type !== "attack" && city.buildings.walls > 0 && now.besiegedBy === null && now.owner === city.owner) sieges.abandoned++;
      }
    },
  });
  const state: GameState = result.state;

  // The rebels (versions with them) are no AI faction: they take no turns.
  const ai = state.factions.filter((f) => f.controller === "ai" && f.id !== "rebels");
  const aliveAi = ai.filter((f) => f.alive);
  const aiIds = new Set(ai.map((f) => f.id));
  const cities = Object.values(state.cities);
  const level = (n: number) => cities.filter((c) => c.buildings.government === n).length;
  // Versions before experience have no such file or field: every regiment counts as level 0.
  const experienceLevel: (points: number) => number = await load("src/data/experience.js").then(
    (m) => m.experienceLevel,
    () => () => 0,
  );
  const levels = Object.values(state.armies).flatMap((a) =>
    a.regiments.map((r) => experienceLevel((r as { experience?: number }).experience ?? 0)),
  );
  const wages: number = await load("src/data/generals.js").then((m) => m.GENERALS.wages, () => 0);
  const aiArmies = Object.values(state.armies).filter((a) => aiIds.has(a.owner));
  const aiRegiments = aiArmies.flatMap((a) => a.regiments);
  const fieldArmies = aiArmies.filter((a) => !cities.some((c) => c.tile === a.tile && c.owner === a.owner));
  const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
  // A faction with no neighbour, as the AI counted it before the fallback for edge factions:
  // no foreign land touching its own, and no foreign city within AI.threatRadius of its cities.
  const threatRadius: number = await load("src/data/ai.js").then((m) => m.AI.threatRadius, () => 6);
  const topology = (ctx as { topology: { neighbors(t: string): readonly string[] } }).topology;
  const isolated = (id: string): boolean => {
    const own = cities.filter((c) => c.owner === id);
    if (own.some((c) => cities.some((o) => o.owner !== id && o.owner !== "rebels" && distance(c.tile, o.tile) <= threatRadius))) return false;
    for (const [tile, claim] of Object.entries(state.territory)) {
      if (claim.owner !== id) continue;
      for (const n of topology.neighbors(tile)) {
        const other = state.territory[n]?.owner;
        if (other && other !== id && other !== "rebels") return false;
      }
    }
    return true;
  };
  const metrics: GameMetrics = {
    seed,
    invalid: result.invalid.length,
    stuck: result.stuck.length,
    aiInDebt: aliveAi.filter((f) => f.gold < 0).length,
    factionsFallen: state.factions.filter((f) => !f.alive && f.id !== "rebels").length,
    citiesChangedHands: cities.filter((c) => firstOwners && firstOwners[c.id] !== c.owner).length,
    battles: state.nextBattleNumber - 1,
    battleRounds: Math.round(median(fighting.rounds) * 10),
    maxRoundsShare: percent(fighting.atLimit, fighting.rounds.length),
    earlyConquests: fighting.early,
    leaderTargeted: percent(targets.leader, targets.all),
    playerTargeted: percent(targets.player, targets.all),
    firstPlayerAttack: targets.firstPlayer || state.turn,
    playerCities30: playerCities[30] ?? 0,
    playerCities60: playerCities[60] ?? 0,
    playerCitiesEnd: humanCities(state),
    leaderRounds: targets.leaderRounds,
    largest30: targets.largest[30] ?? 0,
    largest60: targets.largest[60] ?? 0,
    largestEnd: cityCounts(state)[0]?.[1] ?? 0,
    largestLead: (cityCounts(state)[0]?.[1] ?? 0) - (cityCounts(state)[1]?.[1] ?? 0),
    earlyTreasury: opening.treasury,
    earlyBuildings: opening.buildings,
    merges: fighting.merges,
    level1: level(1),
    level2: level(2),
    level3: level(3),
    medianAiIncome: median(aliveAi.map((f) => Math.round(factionIncome(state, f.id) - factionUpkeep(state, f.id)))),
    medianAiGold: median(aliveAi.map((f) => f.gold)),
    totalAiGold: aliveAi.reduce((n, f) => n + Math.max(0, f.gold), 0),
    isolatedGoldShare: percent(
      aliveAi.filter((f) => isolated(f.id)).reduce((n, f) => n + Math.max(0, f.gold), 0),
      aliveAi.reduce((n, f) => n + Math.max(0, f.gold), 0),
    ),
    aiSoldiers: Object.values(state.armies)
      .filter((a) => aiIds.has(a.owner))
      .reduce((n, a) => n + a.regiments.reduce((m, r) => m + r.soldiers, 0), 0),
    // Versions before watchtowers have none.
    watchtowers: Object.keys((state as { watchtowers?: object }).watchtowers ?? {}).length,
    // Versions before scouts have none.
    scouts: Object.keys((state as { scouts?: object }).scouts ?? {}).length,
    regiments: levels.length,
    regimentsPerCity: median(aliveAi.map((f) => {
      const held = cities.filter((c) => c.owner === f.id).length;
      const regiments = aiArmies.filter((a) => a.owner === f.id).reduce((n, a) => n + a.regiments.length, 0);
      return Math.round((regiments / Math.max(1, held)) * 10);
    })),
    upkeepShare: median(aliveAi.map((f) => percent(factionUpkeep(state, f.id), factionIncome(state, f.id)))),
    upkeepShare10: upkeepAt[10]?.share ?? 0,
    upkeepShare30: upkeepAt[30]?.share ?? 0,
    upkeepShare60: upkeepAt[60]?.share ?? 0,
    regimentCost10: upkeepAt[10]?.cost ?? 0,
    regimentCost30: upkeepAt[30]?.cost ?? 0,
    regimentCost60: upkeepAt[60]?.cost ?? 0,
    regimentCostEnd: upkeepNow(state).cost,
    fieldArmies: fieldArmies.length,
    fieldArmySize: Math.max(0, ...fieldArmies.map((a) => a.regiments.length)),
    fieldArmyMedian: Math.round(median(fieldSizes) * 10),
    basicShare: percent(aiRegiments.filter((r) => r.tier === 1).length, aiRegiments.length),
    militiaShare: percent(aiRegiments.filter((r) => r.unit === "militia").length, aiRegiments.length),
    // Compared by name, so versions without swordsmen or skirmishers read 0.
    spearmenShare: percent(aiRegiments.filter((r) => r.unit === "spearmen").length, aiRegiments.length),
    swordsmenShare: percent(aiRegiments.filter((r) => (r.unit as string) === "swordsmen").length, aiRegiments.length),
    skirmishersShare: percent(aiRegiments.filter((r) => (r.unit as string) === "skirmishers").length, aiRegiments.length),
    archersShare: percent(aiRegiments.filter((r) => r.unit === "archers").length, aiRegiments.length),
    cavalryShare: percent(aiRegiments.filter((r) => r.unit === "cavalry").length, aiRegiments.length),
    walledSieges: sieges.laid,
    walledSiegesAbandoned: sieges.abandoned,
    walledStorms: sieges.storms,
    stormSiegeTurns: Math.round(medianExact(sieges.siegeTurns) * 10),
    stormWorks: Math.round(medianExact(sieges.works) * 10),
    stormsAboveMinimum: sieges.aboveMinimum,
    surrenders: sieges.surrenders,
    veterans: levels.filter((l) => l >= 1 && l <= 2).length,
    seasoned: levels.filter((l) => l >= 3 && l <= 5).length,
    topLevel: levels.filter((l) => l >= 6).length,
    citiesWithRoads: cities.filter((c) => c.buildings.roads > 0).length,
    // A base ref from before temples has no such key.
    withdrawals: withdraws.done,
    caught: withdraws.caught,
    caughtShare: percent(withdraws.caught, withdraws.done),
    fledCaught: withdraws.fledCaught,
    destroyedOutright: withdraws.destroyed,
    remnantBattles: chase.remnant,
    batteredTurns: chase.battered,
    stragglerTurns: chase.stragglers,
    flights: chase.flights,
    fartherFromHome: chase.farther,
    prompts: (result as { prompts?: number }).prompts ?? 0,
    attackSteady: percent(stances.attack.steady ?? 0, stances.counted),
    attackAggressive: percent(stances.attack.aggressive ?? 0, stances.counted),
    attackSkirmish: percent(stances.attack.skirmish ?? 0, stances.counted),
    defendSteady: percent(stances.defend.steady ?? 0, stances.counted),
    defendAggressive: percent(stances.defend.aggressive ?? 0, stances.counted),
    defendSkirmish: percent(stances.defend.skirmish ?? 0, stances.counted),
    smallerWins: percent(stances.smallerWon, stances.battles),
    msPerAction: result.actions > 0 ? Math.round((result.ms / result.actions) * 10) : 0,
    templeLevels: cities.reduce((sum, c) => sum + ((c.buildings as Partial<typeof c.buildings>).temple ?? 0), 0),
    landRoutes: cities.reduce((n, c) => n + tradeRoutes(state, c).filter((r) => r.by === "land").length, 0) / 2,
    seaRoutes: cities.reduce((n, c) => n + tradeRoutes(state, c).filter((r) => r.by === "sea").length, 0) / 2,
    routeTurnsCut: percent(routeTurns.cut, routeTurns.all),
    tradeShare: percent(
      cities.filter((c) => aiIds.has(c.owner)).reduce((n, c) => {
        const i = cityStats(state, c).income as { trade?: number; tradeMarket?: number; taxes: number };
        return n + (i.trade ?? 0) * (i.tradeMarket ?? 1) * i.taxes;
      }, 0),
      cities.filter((c) => aiIds.has(c.owner)).reduce((n, c) => n + cityStats(state, c).gold, 0),
    ),
    // Versions before victory conditions stop only at last faction standing.
    gamesWon: (result as { winner?: object | null }).winner ? 1 : 0,
    winningTurn: (result as { winner?: { turn: number } | null }).winner?.turn ?? 0,
    // Counted by name, so versions without key cities report it too.
    mostKeyCities: Math.max(0, ...state.factions.map((f) => cities.filter((c) => KEY_CITIES.includes(c.name) && c.owner === f.id).length)),
    boatsOrdered: boats.ordered,
    bribesOffered: bribes.offered,
    bribesTaken: bribes.taken,
    bribesOfPlayer: bribes.ofPlayer,
    bribeGold: bribes.gold,
    ...(() => {
      const fleets = Object.values((state as { fleets?: Record<string, { owner: string; boats: unknown[] }> }).fleets ?? {});
      const total = fleets.reduce((n, f) => n + f.boats.length, 0);
      const byOwner = new Map<string, number>();
      for (const f of fleets) byOwner.set(f.owner, (byOwner.get(f.owner) ?? 0) + f.boats.length);
      return { boatsEnd: total, boatsTopShare: total ? Math.round((100 * Math.max(...byOwner.values())) / total) : 0 };
    })(),
    landings: boats.landings,
    regimentsCarried: boats.carried,
    mercenariesHired: mercenaries.hired,
    mercenariesToppedUp: mercenaries.toppedUp,
    mercenariesAlive: aiRegiments.filter((r) => (r as { mercenary?: boolean }).mercenary).length,
    generalsGranted: generals.granted,
    generalsFallen: generals.fallen,
    generalsAlive: (aiRegiments as Led[]).filter((r) => r.general).length,
    generalLifetime: medianExact(generals.lifetimes),
    generalTraits: Math.round(medianExact((aiRegiments as Led[]).flatMap((r) => (r.general ? [r.general.traits.length] : []))) * 10),
    generalArmiesWin: percent(generals.ledWins, generals.ledBattles),
    ...(() => {
      const BAD = ["timid", "butcher", "idle", "ambitious"];
      const aiGenerals = (aiRegiments as Led[]).flatMap((r) => (r.general ? [r.general] : []));
      const everyGeneral = Object.values(state.armies).flatMap((a) => (a.regiments as Led[]).flatMap((r) => (r.general ? [r.general] : [])));
      return {
        deedTraits: Object.values(deedsGained).reduce((n, x) => n + x, 0),
        ...deedsGained,
        deedTraitsEach: Math.round(medianExact(aiGenerals.map((g) => g.traits.filter((t) => (DEEDS as readonly string[]).includes(t)).length)) * 10),
        badTraitShare: percent(aiGenerals.filter((g) => g.traits.some((t) => BAD.includes(t))).length, aiGenerals.length),
        idleShare: percent(aiGenerals.filter((g) => g.traits.includes("idle")).length, aiGenerals.length),
        oldAgeDeaths,
        familyComeOfAge,
        cardsDrawn: cards.drawn,
        cardRate: Math.round((1000 * cards.drawn) / Math.max(1, cards.generalTurns)),
        cardsLoyalty: percent(cards.loyalty, cards.drawn),
        cardGold: cards.gold,
        eventTraits: cards.traits,
        ...loyalty,
        honoured: deedsGained.honoured,
        resentful: deedsGained.resentful,
        disloyalShare: percent(aiGenerals.filter((g) => (g as { loyalty?: number }).loyalty! < disloyalAt).length, aiGenerals.length),
        loyaltyEnd: medianExact(aiGenerals.map((g) => (g as { loyalty?: number }).loyalty ?? 0)),
        oldestGeneral: Math.max(0, ...everyGeneral.map((g) => g.age + Math.floor((state.turn - g.born) / turnsPerYear))),
        carthage30,
        carthageEnd: Object.values(state.cities).filter((c) => c.owner === "carthage").length,
      };
    })(),
    revolts: order.revolts,
    revoltsPutDown: order.putDown,
    revoltsReturned: order.returned,
    revoltsToRebels: order.toRebels,
    capitalsMoved: order.capitals,
    capitalsChosen: order.chosen,
    bigCapitalFalls: falls.length,
    bigCapitalKept: Math.round(median(falls.map((f) => {
      const later = cityCountsByRound[Math.min(cityCountsByRound.length - 1, f.round + 20)]?.[f.faction] ?? 0;
      return (100 * Math.min(later, f.before)) / f.before;
    }))),
    revoltsAfterFall,
    rebelCities: cities.filter((c) => c.owner === "rebels").length,
    restlessTurns: percent(order.restless, order.cityTurns),
    riots: order.riots,
    unrestTurns: percent(order.unrest, order.cityTurns),
    highTaxTurns: percent(order.high, order.cityTurns),
    lowTaxTurns: percent(order.low, order.cityTurns),
    garrisonRegiments: Math.round(medianExact(garrisons) * 10),
    conqueredGarrison: Math.round(medianExact(conqueredGarrisons) * 10),
    wagesShare: percent(
      (aiRegiments as Led[]).filter((r) => r.general).length * wages,
      aliveAi.reduce((n, f) => n + factionUpkeep(state, f.id), 0),
    ),
    goodHarvests: events.good,
    poorHarvests: events.poor,
    rebelArmies: events.risen,
    rebelArmyCities: events.took,
    rebelArmiesDestroyed: events.destroyed,
    rebelArmyLifetime: medianExact(events.lifetimes),
    pairsFought10: diplomacy.fought10,
    pairsFought25: diplomacy.fought25,
    pairsFought: diplomacy.fought.size,
    pairsAtWar10: diplomacy.atWar10,
    pairsAtWar25: diplomacy.atWar25,
    pairsAtWarEnd: pairsAtWar(state),
    warsStarted: diplomacy.wars,
    peaceTreaties: diplomacy.peace,
    alliancesEnd: Object.values(relationsOf(state) ?? {}).filter((r) => r.alliance).length,
    tradePactsEnd: Object.values(relationsOf(state) ?? {}).filter((r) => r.trade).length,
    foreignTradeShare: (() => {
      let foreign = 0;
      let all = 0;
      for (const c of cities.filter((c) => aiIds.has(c.owner))) {
        for (const r of tradeRoutes(state, c) as unknown as { partner: string; gold: number }[]) {
          all += r.gold;
          if (state.cities[r.partner]?.owner !== c.owner) foreign += r.gold;
        }
      }
      return percent(foreign, all);
    })(),
    neverAtWar: livingIds(state).filter((id) => !diplomacy.warring.has(id)).length,
    seconds: Math.round((performance.now() - started) / 100) / 10,
  };
  const won = (result as { winner?: { factionId: string; reason: string } | null }).winner;
  process.stdout.write(JSON.stringify({ ...metrics, winnerId: won?.factionId, winnerReason: won?.reason, track }));
}

// ---- Comparison: many games, two versions ---------------------------------

async function runComparison(): Promise<void> {
  const here = fileURLToPath(import.meta.url); // build/tools/compare.js
  const current = resolve(dirname(here), "..", "..");
  const seeds = Number(option("seeds") ?? 4);
  const turns = Number(option("turns") ?? 100);
  const base = option("base");
  const games = seeds * (base ? 2 : 1);
  const jobs = Number(option("jobs") ?? Math.max(1, Math.min(games, availableParallelism() - 1)));

  let baseRoot: string | null = null;
  try {
    if (base) baseRoot = prepareBase(current, base);
    console.log(
      `Playing ${seeds} seed${seeds === 1 ? "" : "s"} × ${base ? 2 : 1} version${base ? "s" : ""}, ` +
        `${turns} turns${flag("garrison") ? ", garrisoned player" : ""}, ${jobs} at a time…`,
    );

    const tasks: { version: "base" | "current"; root: string; seed: number }[] = [];
    for (let seed = 1; seed <= seeds; seed++) {
      if (baseRoot) tasks.push({ version: "base", root: baseRoot, seed });
      tasks.push({ version: "current", root: current, seed });
    }
    const results = await runAll(tasks, jobs, (t) => playGame(here, t.root, t.seed, turns));
    const byVersion = (v: string) => results.filter((_, i) => tasks[i].version === v);
    printReport(byVersion("current"), baseRoot ? byVersion("base") : null, base ?? null);
  } finally {
    if (baseRoot) removeBase(current, baseRoot);
  }
}

/** Checks out a git ref in a temporary worktree and builds it. Returns its folder. */
function prepareBase(current: string, ref: string): string {
  const folder = mkdtempSync(join(tmpdir(), "open-war-rome-base-"));
  rmSync(folder, { recursive: true });
  run("git", ["worktree", "add", "--detach", folder, ref], current);
  try {
    symlinkSync(join(current, "node_modules"), join(folder, "node_modules"));
    console.log(`Building ${ref} in ${folder}…`);
    run("npx", ["tsc", "-p", "tsconfig.node.json"], folder);
    if (!existsSync(join(folder, "build", "tools", "simulation.js"))) {
      throw new Error(`${ref} has no tools/simulation.ts to play games with`);
    }
  } catch (error) {
    removeBase(current, folder);
    throw error;
  }
  return folder;
}

function removeBase(current: string, folder: string): void {
  spawnSync("git", ["worktree", "remove", "--force", folder], { cwd: current });
}

function run(command: string, commandArgs: string[], cwd: string): void {
  const result = spawnSync(command, commandArgs, { cwd, encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`${command} ${commandArgs.join(" ")} failed:\n${result.stdout}${result.stderr}`);
  }
}

/** Plays one game in a worker process for the version at `root`. */
function playGame(script: string, root: string, seed: number, turns: number): Promise<GameMetrics> {
  const workerArgs = [
    "--import", pathToFileURL(join(root, "tests", "register.mjs")).href,
    script, "--worker", "--root", root, "--seed", String(seed), "--turns", String(turns),
    ...(flag("garrison") ? ["--garrison"] : []),
    ...(flag("runaway") ? ["--runaway"] : []),
    ...(option("difficulty") ? ["--difficulty", option("difficulty")!] : []),
    ...(option("victory") ? ["--victory", option("victory")!] : []),
    ...(option("goals") ? ["--goals", option("goals")!] : []),
  ];
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, workerArgs, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("close", (code) => {
      if (code !== 0) return fail(new Error(`Seed ${seed} in ${root} failed:\n${err}`));
      done(JSON.parse(out) as GameMetrics);
    });
  });
}

/** Runs tasks with at most `limit` at once, keeping results in task order. */
async function runAll<T, R>(tasks: T[], limit: number, work: (t: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(tasks.length);
  let next = 0;
  const lane = async () => {
    while (next < tasks.length) {
      const i = next++;
      results[i] = await work(tasks[i]);
      process.stdout.write(".");
    }
  };
  await Promise.all(Array.from({ length: limit }, lane));
  process.stdout.write("\n");
  return results;
}

// ---- Report -----------------------------------------------------------------

/** The median of possibly fractional values, not rounded. */
function medianExact(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/** "median (min–max)" for one metric over the games (whole numbers, except seconds). */
function cell(games: GameMetrics[], key: keyof GameMetrics): string {
  const values = games.map((g) => g[key]);
  const range = values.length > 1 ? ` (${Math.min(...values)}–${Math.max(...values)})` : "";
  return `${median(values)}${range}`;
}

function printReport(current: GameMetrics[], base: GameMetrics[] | null, baseRef: string | null): void {
  const header = base ? ["", baseRef!, "current", "change"] : ["", "current"];
  const rows = ROWS.map(({ key, label }) => {
    if (!base) return [label, cell(current, key)];
    const before = median(base.map((g) => g[key]));
    const after = median(current.map((g) => g[key]));
    const change = before === 0 ? (after === 0 ? "" : "new") : `${after >= before ? "+" : ""}${Math.round(((after - before) / Math.abs(before)) * 100)}%`;
    return [label, cell(base, key), cell(current, key), change];
  });
  const widths = header.map((_, i) => Math.max(...[header, ...rows].map((r) => r[i].length)));
  const line = (r: string[]) => r.map((c, i) => (i === 0 ? c.padEnd(widths[i]) : c.padStart(widths[i]))).join("   ");
  console.log(`\nMedians over seeds, with the range in brackets.\n`);
  console.log(line(header));
  for (const r of rows) console.log(line(r));

  // What must never happen, game by game: the same checks npm test fails on.
  const problems = (label: string, games: GameMetrics[]) =>
    games.flatMap((g) => {
      const found = [
        g.invalid && `${g.invalid} invalid AI orders`,
        g.stuck && `${g.stuck} stuck AI turns`,
        g.aiInDebt && `${g.aiInDebt} AI factions in debt`,
      ].filter(Boolean);
      return found.length ? [`  ${label}, seed ${g.seed}: ${found.join(", ")}`] : [];
    });
  const found = [...(base ? problems(baseRef!, base) : []), ...problems("current", current)];
  console.log(found.length ? `\nProblems:\n${found.join("\n")}` : `\nNo invalid AI orders, stuck AI turns or AI debt.`);
}
