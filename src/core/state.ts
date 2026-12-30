import type { Land } from "@/data/lands.js";
import type { BuildingType } from "@/data/buildings.js";
import type { Stance } from "@/data/combat.js";
import type { Culture } from "@/data/cultures.js";
import type { Difficulty } from "@/data/difficulty.js";
import type { VictoryPreset } from "@/data/gameSetup.js";
import type { FactionFamily, GeneralTrait } from "@/data/generals.js";
import { isRebels } from "@/data/rebels.js";
import type { TaxRate } from "@/data/economy.js";
import type { Tier, UnitType } from "@/data/units.js";
import type { TileDataMap } from "@/map/tiles.js";
import type { TileId } from "@/map/topology.js";

export type FactionId = string;
export type CityId = string;
export type ArmyId = string;
export type ScoutId = string;
export type DiplomatId = string;
export type FleetId = string;
export type BoatId = string;
export type RegimentId = string;

export interface Faction {
  id: FactionId;
  name: string;
  shortName: string;
  /** Used for borders, markers and UI. */
  color: string;
  /** How its soldiers look on the map (helmet, shield and weapon), and what its cities train (ROSTERS in data/cultures.ts). */
  culture: Culture;
  controller: "human" | "ai";
  /** The factions it must see fall to win a short campaign (see systems/victory.ts). The rebels have none. */
  rivals: FactionId[];
  alive: boolean;
  gold: number;
  /** The turn it last held a triumph (GENERALS.triumph): every city's order bonus fades from then. Absent: never. */
  triumphOn?: number;
  /** The turn its capital last fell (ORDER.capitalFell): every city's order malus fades from then. Absent: never. */
  capitalFellOn?: number;
  /** Its ruling family, whose young men come of age as generals (systems/generals.ts, familyComesOfAge). None: they take its culture's names. */
  family?: FactionFamily;
}

export interface City {
  id: CityId;
  name: string;
  owner: FactionId;
  tile: TileId;
  /** Number of people living in the city and its territory. */
  population: number;
  foundedTurn: number;
  isCapital: boolean;
  /** Turns of food left for a siege. Used up while besieged, refilled whenever a siege ends. */
  supplies: number;
  /** The faction besieging this city, if any. */
  besiegedBy: FactionId | null;
  /** The turn the siege was laid, if any: attrition starts on the next. */
  besiegedSince: number | null;
  /** How far the besieger's siege works have got (see SIEGE in data/siege.ts). 0 with no siege or no walls. */
  siegeWorks: number;
  /**
   * Regiments to train and regiments to retrain, in order. The city completes
   * one order at the end of each of its owner's turns.
   */
  recruitQueue: RecruitOrder[];
  /** Higher taxes bring in more gold but slow population growth. */
  taxRate: TaxRate;
  /** Level of each building (0 = not built). The government's level is the city's level. */
  buildings: Record<BuildingType, number>;
  /** Buildings to build, in order. The first is under construction; the rest wait their turn. */
  constructionQueue: Construction[];
  /** Just captured, and its conqueror hasn't yet chosen its fate (occupy, enslave or exterminate). */
  unsettled: boolean;
  /**
   * Ends of its owner's turn in a row it's been in Unrest (public order under
   * the line, see systems/order.ts): it riots on the 2nd and revolts on the 3rd.
   * Order itself isn't stored: cityOrder works it out from the city's situation.
   */
  unrestTurns: number;
  /** The turn the garrison last put down a revolt here, if ever: the cowed bonus fades from then. */
  cowedOn: number | null;
  /** The last harvest's mark on its order (see systems/events.ts), fading from `turn`; null if none yet. */
  eventOrder: { points: number; turn: number; label?: string } | null;
  /** Who held the city before it was last captured, if anyone: a revolt hands it back to them. */
  formerOwner: FactionId | null;
  /** The turn it was last conquered, if ever: the conquest malus fades from then. */
  conqueredOn: number | null;
  /** Sea tiles within its reach: fishing grounds that add to its capacity and growth. Set when it's founded. */
  fishingGrounds: number;
  /**
   * Sea it can build a port on: its fishing grounds, plus any sea touching
   * its land further out. Set once every city has claimed its land.
   */
  coast: number;
  /** Cities a road joins this one to (see `GameState.roads`): where roads can carry trade. Set once every city has claimed its land. */
  landNeighbours: CityId[];
  /** Its own cities whose road to this one an enemy army was cutting when its owner's turn last ended: for the reports. */
  cutRoads: CityId[];
  /** Coastal cities and the steps over the sea to each: where ports can carry trade. Set once every city has claimed its land. */
  seaDistances: Record<CityId, number>;
  /** Mercenary soldiers for hire in its territory, by anyone standing there (see MERCENARIES in data/units.ts). */
  mercenarySupply: number;
  /** The land it's in: who those mercenaries are (data/lands.ts). It never changes, whoever holds the city. */
  land: Land;
}

/** A road between two bordering cities. */
export interface Road {
  /** The cities at its ends, in the order its tiles run. */
  cities: [CityId, CityId];
  /** From the first city's tile to the second's. */
  tiles: TileId[];
  /** Its tiles and every tile next to them: an enemy army on any of these cuts the road. */
  watch: TileId[];
}

/** An order in a city's recruitment queue, paid for when it was queued. */
export type RecruitOrder =
  | { kind: "train"; unit: UnitType; tier: Tier; cost: number }
  | { kind: "retrain"; unit: UnitType; regimentId: RegimentId; soldiers: number; cost: number }
  | { kind: "scout"; cost: number }
  | { kind: "diplomat"; cost: number }
  /** A boat: launched after BOAT.turns ends of turn at the front of the queue (turnsLeft counts them down). */
  | { kind: "boat"; tier: Tier; cost: number; turnsLeft: number };

export interface Construction {
  building: BuildingType;
  /** The level it will reach. */
  level: number;
  turnsLeft: number;
  /** Gold paid, refunded if it's cancelled. */
  cost: number;
}

/** Which faction, and which of its cities, a tile belongs to. */
export interface TileClaim {
  owner: FactionId;
  cityId: CityId;
}

/** Soldiers of one unit type, trained together. */
export interface Regiment {
  id: RegimentId;
  unit: UnitType;
  /** Basic, advanced or elite, fixed when it's trained (see TIERS in data/units.ts). */
  tier: Tier;
  soldiers: number;
  /** Experience points from battles survived, which set its level (see data/experience.ts). */
  experience: number;
  /** Movement points left this turn. Refilled at the start of the owner's turn. */
  movementLeft: number;
  /**
   * Moved into an enemy army's zone of control this turn: it must stop there
   * and can't move again until the owner's next turn, though it can still attack.
   */
  pinned: boolean;
  /**
   * Hired, not trained (see MERCENARIES in data/units.ts), and the land it
   * was hired in, which with its tier says who they are (data/lands.ts):
   * dearer to keep, topped up only from a territory's mercenaries (never
   * retrained in a city), and merged only with mercenaries of the same name. Absent on
   * trained regiments.
   */
  mercenary?: Land;
  /**
   * The general this regiment guards: set on a bodyguard regiment only (see
   * data/generals.ts). He dies when it does.
   */
  general?: General;
}

/** A named commander. His traits shape how his whole army fights and moves (see systems/generals.ts). */
export interface General {
  name: string;
  /** In the order he learned them. */
  traits: GeneralTrait[];
  /** Times he's been wounded in battle (none if absent); at GENERALS.hitPoints − 1 the next blow kills him. */
  wounds?: number;
  /** His side's melee and morale in battle, and its losses defending (see data/generals.ts). 0 to GENERALS.statCap. */
  command: number;
  /** Order in his faction's city where his army stands, and experience his men earn. 0 to GENERALS.statCap. */
  authority: number;
  /** How faithful he is to his faction: the lower, the likelier he takes a bribe (see systems/bribes.ts). 0 to GENERALS.statCap. */
  loyalty: number;
  /** The turn he rose. */
  born: number;
  /** His age the turn he rose: his age now is age + (turn − born), turns being years. */
  age: number;
  /** What he's done, for traits from deeds (GENERALS.deeds); none yet if absent. */
  deeds?: GeneralDeeds;
  /** The event cards he's drawn (data/generalEvents.ts), each at most once; none yet if absent. */
  cards?: string[];
}

/** A general's record, counted toward traits from deeds. */
export interface GeneralDeeds {
  /** Battles his side won with him in it. */
  wins: number;
  /** Times his army routed or withdrew from an attack. */
  flights: number;
  /** Turns in a row he's begun in a city of his faction without a battle since. */
  idle: number;
  /** Turns in a row he's begun outside his faction's land. */
  away: number;
  /** Wins since he last stood in his faction's land. */
  awayWins: number;
  /** Turns in a row he's begun in an army led by a younger general. */
  passedOver: number;
}

/**
 * A lone rider who sees far and goes anywhere. Not a regiment or an army: it
 * never fights and blocks nothing (see systems/scouts.ts).
 */
export interface Scout {
  id: ScoutId;
  owner: FactionId;
  tile: TileId;
  /** Movement points left this turn. Refilled at the start of the owner's turn. */
  movementLeft: number;
  /** Where it's travelling to over several turns (see systems/travel.ts); absent when it has no such order. */
  destination?: TileId;
}

/**
 * An envoy who carries treaty offers (see systems/diplomacy.ts). Moves like a
 * scout: never fights, blocks nothing and can't be caught.
 */
export interface Diplomat {
  id: DiplomatId;
  owner: FactionId;
  tile: TileId;
  /** Movement points left this turn. Refilled at the start of the owner's turn. */
  movementLeft: number;
  /** Where it's travelling to over several turns (see systems/travel.ts); absent when it has no such order. */
  destination?: TileId;
}

/**
 * Where two factions stand with each other. A pair with no entry in
 * `GameState.relations` is at peace with nothing signed (see `relationOf`).
 */
export interface Relation {
  war: boolean;
  /** A defensive pact: shared sight, no zone of control, armies join each other's battles. Only at peace. */
  alliance: boolean;
  /** Their cities may trade with each other. Only at peace. */
  trade: boolean;
  /** How each side sees the other, by the viewer's id, from -100 to 100; missing is 0 (see systems/opinions.ts). */
  opinion: Partial<Record<FactionId, number>>;
  /** Attacking before this turn breaks faith: they made peace, or ended a pact, lately. */
  truceUntil: number;
  /** No offer between them before this turn (one was refused). */
  quietUntil: number;
  /** The turn each side last lost a city to the other, by the loser's id. */
  cityLost: Partial<Record<FactionId, number>>;
}

export type TreatyKind = "peace" | "alliance" | "trade";

/** A treaty offered by a diplomat, waiting for the other side's answer. It lapses when the receiver's turn ends. */
export interface Offer {
  id: number;
  from: FactionId;
  to: FactionId;
  kind: TreatyKind;
  /** The log entry that announced it: the receiver's report of it carries Accept and Decline. */
  logId: number;
}

/** A transport (see data/boats.ts): one of up to BOAT.maxBoats in a fleet. */
export interface Boat {
  id: BoatId;
  /** Barges, Transports or Galleys: sets its speed. */
  tier: Tier;
}

/**
 * Boats on one sea tile (one fleet per tile), carrying at most one army. A
 * fleet never fights: it can't attack or be attacked, puts out no zone of
 * control, and only blocks other fleets (see systems/boats.ts).
 */
export interface Fleet {
  id: FleetId;
  owner: FactionId;
  /** Always a sea tile. */
  tile: TileId;
  boats: Boat[];
  /** Sea tiles it can still sail this turn: its slowest boat's speed, refilled at the start of the owner's turn. */
  movementLeft: number;
  /**
   * The army aboard, if any: its regiments, id and general as they were on
   * land. Its tile is the fleet's while aboard. It can't be attacked, fight,
   * be replenished or retrained there, but pays upkeep as usual.
   */
  cargo: Army | null;
}

/** A stack of regiments on one tile. At most one army per tile. */
export interface Army {
  id: ArmyId;
  owner: FactionId;
  tile: TileId;
  regiments: Regiment[];
  /** Where the army is marching over several turns, if anywhere. */
  destination: TileId | null;
  /**
   * Withdrew from an attack since its owner's last turn: it can't withdraw
   * again until then, and starts that turn with only COMBAT.withdrawMovement
   * of its movement (cleared at the start of the owner's turn). Absent otherwise.
   */
  withdrew?: true;
  /**
   * Fled a lost battle since its owner's last turn: it can't withdraw until
   * then (cleared at the start of the owner's turn). Absent otherwise.
   */
  fled?: true;
  /**
   * Landed from a fleet this turn: it can't attack or lay siege until its
   * owner's next turn (cleared then). Absent otherwise.
   */
  landed?: true;
  /** A general's army that rebelled and went over to the Rebels, regiments and all: no militia, so it may hold trained units and a general. */
  rebelled?: true;
}

/**
 * An attack that's paused. The defender answers first: Withdraw where it may
 * (see systems/combat.ts, withdrawal), or stand in a stance. Then, if the
 * attacker gave no stance with the attack, it picks one, not knowing the
 * defender's. The Rebels never answer: they stand Steady at once. The attack
 * is stored as it will be fought: any march up to the target has happened.
 */
export interface PendingAttack {
  attacker: FactionId;
  defender: FactionId;
  armyId: ArmyId;
  regimentIds: RegimentId[];
  target: TileId;
  /** The attackers' stance, if given with the attack; hidden from the defender. */
  attackerStance?: Stance;
  /** The defender's stance once it has chosen to stand; hidden from the attacker. */
  defenderStance?: Stance;
}

/** Soldiers of each unit type, e.g. { spearmen: 300, cavalry: 100 }. */
export type Forces = Partial<Record<UnitType, number>>;

/**
 * A moment in a battle, for the result's account of how it went:
 * - broke: the unit lost enough men to run;
 * - shaken: it ran early, shaken by others breaking or a general's fall;
 * - cut down: it fell to the last man (trapped, it never ran);
 * - wounded: a general was struck down and carried off, his bodyguard with him;
 * - fell: a general fell (his bodyguard went with him).
 */
export interface BattleEvent {
  /** The round it happened in, counted from 1. */
  round: number;
  side: "attacker" | "defender";
  what: "broke" | "shaken" | "cut down" | "wounded" | "fell";
  unit: UnitType;
  /** The general's name, when one fell. */
  general?: string;
}

/** What happened in one battle, kept so the player can be shown the result. */
export interface BattleReport {
  id: number;
  turn: number;
  tile: TileId;
  /** e.g. "at Vostgrad", "near Vostgrad", "in the hills". */
  place: string;
  attacker: FactionId;
  defender: FactionId;
  /** How many of the attacker's armies fought together. */
  attackingArmies: number;
  /** How many of the defender's armies fought together. */
  defendingArmies: number;
  attackerForces: Forces;
  defenderForces: Forces;
  attackerLosses: number;
  defenderLosses: number;
  attackerWon: boolean;
  /** Allies whose armies fought on the attacking side, by faction (none if empty). */
  attackerAllies: FactionId[];
  /** Allies whose armies fought on the defending side. */
  defenderAllies: FactionId[];
  /** Whether any of the beaten side got away; otherwise it fought to the death. */
  loserFled: boolean;
  /** The defender's terrain, city and walls bonus, e.g. 0.55 = +55%. */
  defenseBonus: number;
  /** Rounds fought before one side broke. */
  rounds: number;
  /** The city taken, if the attackers won a battle for one. */
  cityCaptured: string | null;
  /** How each side fought (data/combat.ts, STANCE_RULES). */
  attackerStance: Stance;
  defenderStance: Stance;
  /** Units breaking and generals falling, in the order they happened. */
  events: BattleEvent[];
}

/** A line in the game's event log, e.g. a battle report. */
/** What a log entry is about, for its icon in the reports. */
/** What a log entry is about; the reports group and title entries by it. "general": a general's life away from the fighting (rising, traits, age, events). */
export type LogKind = "battle" | "general" | "siege" | "city" | "construction" | "recruitment" | "war";

export interface LogEntry {
  /** Increasing with each entry, so the reports can tell which are new. */
  id: number;
  turn: number;
  text: string;
  kind: LogKind;
  /** The factions it concerns: they're told about it. */
  factions: FactionId[];
  /** World news everyone hears about: a city changing hands, a faction falling. */
  major: boolean;
}

/** A key moment kept for the chronicle at the end of the game (the log keeps only the latest entries). */
export interface ChronicleEntry {
  turn: number;
  text: string;
  factions: FactionId[];
}

/**
 * Each faction's cities and soldiers at the start of a round, for the
 * chronicle's chart. A faction with neither is left out (counts as 0).
 */
export interface HistorySnapshot {
  turn: number;
  cities: Record<FactionId, number>;
  soldiers: Record<FactionId, number>;
}

/**
 * Everything needed to describe a game in progress. Plain data only (no
 * classes, Maps or functions) so it can be saved as JSON in Phase 7.
 *
 * The map topology is not stored here: it lives in GameContext, rebuilt from
 * the map engine and mapSeed, and never changes during a game.
 */
export interface GameState {
  turn: number;
  /** In turn order. */
  factions: Faction[];
  currentFactionIndex: number;
  tiles: TileDataMap;
  /** Claimed tiles only. Unclaimed tiles have no entry. */
  territory: Record<TileId, TileClaim>;
  /**
   * The city whose region each land tile is drawn in, so the map shows no
   * unowned gaps. For the map only: income, growth, mines, farms, roads and
   * sight count `territory` alone. Covers every claimed tile (same city) and
   * all other land that can be walked to from one. Never changes.
   */
  regions: Record<TileId, CityId>;
  /**
   * A road between every pair of cities whose land borders: the cheapest path
   * from one city to the other through their own land, laid out at the
   * start and never changed. Each city's roads building paves the part in its
   * own land (faster movement there, for everyone); with roads at both ends
   * and one owner, the road carries trade, unless an enemy army stands on it
   * or next to it.
   */
  roads: Road[];
  /**
   * Watchtowers, by tile. Each belongs to whoever owns the city whose region
   * it stands in (never stored), so taking the city takes its towers.
   */
  watchtowers: Record<TileId, true>;
  cities: Record<CityId, City>;
  armies: Record<ArmyId, Army>;
  scouts: Record<ScoutId, Scout>;
  nextScoutNumber: number;
  diplomats: Record<DiplomatId, Diplomat>;
  nextDiplomatNumber: number;
  /** Relations between factions, keyed by `pairKey`; a missing pair is at peace with nothing signed. */
  relations: Record<string, Relation>;
  /** Treaties offered and not yet answered, oldest first. */
  offers: Offer[];
  nextOfferNumber: number;
  /** By faction: what everyone holds for or against it, from -100 to 100; missing is 0 (see systems/opinions.ts). */
  reputation: Record<FactionId, number>;
  /** Fleets on the sea, each with the army it carries, if any (see systems/boats.ts). */
  fleets: Record<FleetId, Fleet>;
  nextFleetNumber: number;
  nextBoatNumber: number;
  /** Used to give each new city and army a unique id. */
  nextCityNumber: number;
  nextArmyNumber: number;
  nextRegimentNumber: number;
  /** Most recent events, oldest first. */
  log: LogEntry[];
  nextLogNumber: number;
  /** Most recent battles, oldest first. */
  battles: BattleReport[];
  nextBattleNumber: number;
  /** An attack paused for the defender to answer, during the attacker's turn. Nothing else can happen until it's answered. */
  pendingAttack: PendingAttack | null;
  /** How the AI treats the player and the strongest faction, chosen when the game starts (data/difficulty.ts). */
  difficulty: Difficulty;
  mapSeed: number;
  /** The scenario's seed: events are rolled from it, the turn and what they're about (see systems/events.ts). */
  seed: number;
  /** State of the game's RNG. Resume it with createRng(rngState). */
  rngState: number;
  /** How the game is won, and how close anyone is (see systems/victory.ts). */
  victory: VictoryState;
  /** One snapshot per round, oldest first (systems/chronicle.ts). */
  history: HistorySnapshot[];
  /** Key moments, oldest first: added by addLog with `chronicle`. */
  chronicle: ChronicleEntry[];
}

/** Why a faction won. */
/** How a game was won: the last standing, a short campaign's goal (rivals fallen, cities held) or a long one's (cities and key cities held). */
export type VictoryReason = "conquest" | "rivals" | "long";

export interface VictoryState {
  /** Chosen when the game starts. */
  preset: VictoryPreset;
  /** The scenario's key cities. */
  keyCities: CityId[];
  /** Long campaign: the faction holding enough cities and key cities, and the turn it first did (counted at the end of its turns). */
  holding: { factionId: FactionId; since: number } | null;
  /** Short campaign: the factions whose rivals have all fallen, in the order they got there. Each wins once it holds enough cities. */
  rivalsDown: FactionId[];
  /** Set once the game is won by key cities. Last faction standing needs no entry: it's plain to see. */
  winner: { factionId: FactionId; reason: VictoryReason; turn: number } | null;
}

/** Whether something is allowed, and if not, a reason to show the player. */
export type Check = { ok: true } | { ok: false; reason: string };

const MAX_LOG_ENTRIES = 400;

/** The key of a pair of factions in `GameState.relations`: their ids in order, e.g. "carthage|rome". */
export function pairKey(a: FactionId, b: FactionId): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Peace with nothing signed: how every pair starts. */
export const NO_RELATION: Relation = { war: false, alliance: false, trade: false, opinion: {}, truceUntil: 0, quietUntil: 0, cityLost: {} };

/** Where two factions stand. */
export function relationOf(state: GameState, a: FactionId, b: FactionId): Relation {
  return state.relations[pairKey(a, b)] ?? NO_RELATION;
}

/** Whether two factions are at war. The Rebels are at war with everyone; no one is at war with itself. */
export function atWar(state: GameState, a: FactionId, b: FactionId): boolean {
  if (a === b) return false;
  if (isRebels(a) || isRebels(b)) return true;
  return relationOf(state, a, b).war;
}

/** Whether two different factions are allies. */
export function allied(state: GameState, a: FactionId, b: FactionId): boolean {
  return a !== b && relationOf(state, a, b).alliance;
}

/** Whether two different factions have a trade pact. */
export function trading(state: GameState, a: FactionId, b: FactionId): boolean {
  return a !== b && relationOf(state, a, b).trade;
}

/** Whether a faction counts another as a friend: itself or an ally (for sight and passage). */
export function friendly(state: GameState, a: FactionId, b: FactionId): boolean {
  return a === b || allied(state, a, b);
}

/** The faction a paused attack waits on, if any: the defender to answer, then the attacker to pick a stance. */
export function awaitingAttack(state: GameState): FactionId | null {
  const pending = state.pendingAttack;
  if (!pending) return null;
  return pending.defenderStance === undefined ? pending.defender : pending.attacker;
}

export function currentFaction(state: GameState): Faction {
  return state.factions[state.currentFactionIndex];
}

export function getFaction(state: GameState, id: FactionId): Faction | undefined {
  return state.factions.find((f) => f.id === id);
}

/** Returns a new state with one faction replaced by update(faction). */
export function updateFaction(state: GameState, id: FactionId, update: (f: Faction) => Faction): GameState {
  return { ...state, factions: state.factions.map((f) => (f.id === id ? update(f) : f)) };
}

export function citiesOf(state: GameState, factionId: FactionId): City[] {
  return Object.values(state.cities).filter((c) => c.owner === factionId);
}

export function cityAt(state: GameState, tile: TileId): City | undefined {
  return Object.values(state.cities).find((c) => c.tile === tile);
}

export function armiesOf(state: GameState, factionId: FactionId): Army[] {
  return Object.values(state.armies).filter((a) => a.owner === factionId);
}

export function armyAt(state: GameState, tile: TileId): Army | undefined {
  return Object.values(state.armies).find((a) => a.tile === tile);
}

/**
 * A faction's armies, ashore and aboard its fleets: for everything that counts
 * or pays for every regiment it has (upkeep, the scoreboard, generals, caps).
 * Anything about the map (sight, battles, zone of control) wants armiesOf.
 */
export function allArmiesOf(state: GameState, factionId: FactionId): Army[] {
  const aboard = Object.values(state.fleets).flatMap((f) => (f.owner === factionId && f.cargo ? [f.cargo] : []));
  return [...armiesOf(state, factionId), ...aboard];
}

/** Every army in the game, ashore and aboard (see allArmiesOf). */
export function everyArmy(state: GameState): Army[] {
  return [...Object.values(state.armies), ...Object.values(state.fleets).flatMap((f) => (f.cargo ? [f.cargo] : []))];
}

export function armySoldiers(army: Army): number {
  return army.regiments.reduce((sum, r) => sum + r.soldiers, 0);
}

/** Adds a line to the event log, keeping only the most recent entries. */
/** Adds an entry to the log: what happened, what kind of thing it was, and who it concerns. */
export function addLog(
  state: GameState,
  text: string,
  about: { kind: LogKind; factions: readonly FactionId[]; major?: boolean; chronicle?: boolean },
): GameState {
  const entry: LogEntry = {
    id: state.nextLogNumber,
    turn: state.turn,
    text,
    kind: about.kind,
    factions: [...new Set(about.factions)],
    major: about.major ?? false,
  };
  const next = { ...state, log: [...state.log, entry].slice(-MAX_LOG_ENTRIES), nextLogNumber: state.nextLogNumber + 1 };
  // A key moment is also kept in the chronicle, which is never trimmed.
  return about.chronicle ? { ...next, chronicle: [...next.chronicle, { turn: entry.turn, text, factions: entry.factions }] } : next;
}
