import type { GameContext } from "@/core/context.js";
import { createRng, type Rng } from "@/core/rng.js";
import {
  addLog,
  allied,
  armyAt,
  atWar,
  cityAt,
  getFaction,
  type Army,
  type ArmyId,
  type BattleEvent,
  type BattleReport,
  type Check,
  type Forces,
  type FactionId,
  type GameState,
  type General,
  type Regiment,
  type RegimentId,
} from "@/core/state.js";
import { BUILDING_EFFECTS } from "@/data/buildings.js";
import { COMBAT, FORMATIONS, MAX_SHIELD, STANCES, type Stance } from "@/data/combat.js";
import { EXPERIENCE, experienceLevel, MAX_EXPERIENCE } from "@/data/experience.js";
import { GENERALS } from "@/data/generals.js";
import { isRebels } from "@/data/rebels.js";
import { SIEGE } from "@/data/siege.js";
import { TERRAIN } from "@/data/terrain.js";
import { ARMY_RULES, morale, regimentSize, TIERS, UNITS, unitStats, type Tier, type UnitStats, type UnitType } from "@/data/units.js";
import type { TileId } from "@/map/topology.js";
import {
  armyHolding,
  attackTargets,
  besiegedCity,
  stormBlocked,
  mayFightAt,
  canMove,
  describeRegiments,
  moveRegiments,
  pickRegiments,
  placeNewArmy,
  relocate,
} from "@/systems/armies.js";
import { cityChangeIsKeyMoment } from "@/systems/chronicle.js";
import { isKeyCity } from "@/systems/victory.js";
import { thankHelper } from "@/systems/opinions.js";
import { captureCity, eliminateIfDefeated } from "@/systems/cities.js";
import { generalMorale, leadershipOf, noteBattle, noteWithdrawal, reportFallen, rewardVictors, woundGenerals } from "@/systems/generals.js";

// ---- Battle maths -------------------------------------------------------
//
// A battle is fought in rounds. First come the missiles, as many rounds as
// the longest range in the battle (none without missile troops): each unit
// shoots for its own range, archers 2 rounds, skirmishers' javelins 1.
// Missiles ignore armor, but horsemen close fast, so only the first round
// reaches them, at reduced effect, and shields block their share. Then the
// lines meet and every regiment fights in melee each round, dealing losses by
// its attack over the target's armor. Its armor-piercing share strikes as if
// the target wore only COMBAT.piercingArmor; a unit adds its bonus against
// mounted units (spearmen) or units on foot (cavalry), and attackers add
// their charge in the first melee round on open ground. Losses dealt are
// spread over the enemy's kinds by their soldiers.
//
// Each side fights in the stance it picked (Battlefield.attackerStance and
// defenderStance): each unit then takes its formation's stats (inFormation,
// data/combat.ts FORMATIONS), so Aggressive archers shoot one round and
// Skirmish archers three. Steady changes nothing.
//
// The defender deals (1 + defense bonus) times the losses and takes that much
// less. Each side's general, if it has one, adds his traits (systems/generals.ts).
// Each unit on a side (all its regiments of one unit type) breaks on its own,
// once it has lost its morale (the share of its soldiers it will lose,
// data/units.ts, averaged over its regiments by soldiers): it leaves the line,
// and the blows fall on the units still fighting. Each break shakes the rest of
// its side (COMBAT.breakShock, by the broken unit's share of the side); a
// general on the line steadies his side, and his fall shakes it hard
// (data/generals.ts). A side whose units have all broken has lost: it is
// routed or destroyed; the winner keeps the losses it took up to that moment,
// which may come partway through a round.

/** Anything with a unit type and a soldier count: a regiment, or a hypothetical one (basic, if no tier is given). */
export interface Troops {
  unit: UnitType;
  soldiers: number;
  tier?: Tier;
  /** Experience points (see data/experience.ts). None if not given. */
  experience?: number;
  /** Set on a general's bodyguard: his traits lead the side (see systems/generals.ts). */
  general?: General;
}

/** Where a battle is fought: the defender's bonus, whether attacking cavalry can charge, and each side's stance. */
export interface Battlefield {
  /** Terrain, city and walls together, e.g. 0.55 = +55%. */
  defenseBonus: number;
  /** Open ground outside a city, where attacking cavalry can charge. */
  openGround: boolean;
  /** The walls' share of the defense bonus, which a Besieger general cuts. None if not given. */
  walls?: number;
  /** How the attackers fight (see FORMATIONS). Steady if not given. */
  attackerStance?: Stance;
  /** How the defenders fight. Steady if not given. */
  defenderStance?: Stance;
  /**
   * Which regiments on each side could flee if beaten (see escapes). Those
   * that can't never break: they fight until they fall or the enemy runs.
   * All could if not given.
   */
  escapes?: Escapes;
}

/** Both sides' stances in a battle. */
export interface Stances {
  attacker: Stance;
  defender: Stance;
}

/**
 * A unit's stats in the formation it takes under a stance (data/combat.ts,
 * FORMATIONS). Steady, and militia in any stance, change nothing; a general's
 * bodyguard fights as cavalry do.
 */
export function inFormation(unit: UnitType, stats: UnitStats, stance: Stance = "steady"): UnitStats {
  if (stance === "steady") return stats;
  const formation = FORMATIONS[stance][unit === "bodyguard" ? "cavalry" : (unit as keyof (typeof FORMATIONS)["aggressive"])];
  if (!formation) return stats;
  return {
    ...stats,
    attack: stats.attack * (formation.attack ?? 1),
    armor: stats.armor * (formation.armor ?? 1),
    bonusVsMounted: stats.bonusVsMounted * (formation.bonusVsMounted ?? 1),
    charge: stats.charge * (formation.charge ?? 1),
    missiles: stats.missiles * (formation.missiles ?? 1),
    armorPiercing: Math.min(1, stats.armorPiercing + (formation.armorPiercing ?? 0)),
    shield: Math.min(MAX_SHIELD, stats.shield + (formation.shield ?? 0)),
    range: formation.range ?? stats.range,
  };
}

/** One kind of troops on a side, a unit at a tier and level, with its soldiers pooled: they all fight alike. */
interface Kind {
  unit: UnitType;
  stats: UnitStats;
  /** The tier's multiplier: better-drilled troops also weather arrows better. */
  drill: number;
  soldiers: number;
  /** Soldiers it brought to the battle, all regiments together. */
  start: number;
  /** Its morale: the share of its soldiers it loses before it runs (data/units.ts). */
  morale: number;
  /** A general's bodyguard: each general is a kind of his own, so he can fall alone. */
  general: boolean;
  /** The general's Command, if this kind is a general's bodyguard (0 otherwise). */
  command: number;
  /** Off the line: its unit broke, or it was a general who fell. It deals and takes no more blows. */
  out: boolean;
  /** A general who fell in the battle: his bodyguard goes with him. */
  fallen: boolean;
  /** A general struck down but not killed: carried off the field, his bodyguard with him, riders kept. */
  wounded: boolean;
  /** A general's wounds before the battle. */
  wounds: number;
  /** With nowhere to flee: it never breaks, and fights to the last soldier. */
  trapped: boolean;
  /** The general's name, on a general's bodyguard. */
  name?: string;
}

/** Pools a side's troops into kinds, and which kind each troop belongs to. */
function kindsOf(side: readonly Troops[], stance: Stance = "steady", free?: readonly boolean[]): { kinds: Kind[]; kindOf: number[] } {
  const keys: string[] = [];
  const kinds: Kind[] = [];
  const kindOf = side.map((t, index) => {
    const tier = t.tier ?? 1;
    const level = experienceLevel(t.experience ?? 0);
    const trapped = free ? !free[index] : false;
    const key = t.general ? `general:${index}` : `${t.unit}:${tier}:${level}:${trapped}`;
    let i = keys.indexOf(key);
    if (i < 0) {
      i = keys.push(key) - 1;
      kinds.push({
        unit: t.unit, stats: inFormation(t.unit, unitStats(t.unit, tier, level), stance), drill: TIERS[tier].stats,
        soldiers: 0, start: 0, morale: morale(t.unit, tier), general: Boolean(t.general), command: t.general?.command ?? 0, out: false, fallen: false, wounded: false, wounds: t.general?.wounds ?? 0, trapped,
        ...(t.general ? { name: t.general.name } : {}),
      });
    }
    kinds[i].soldiers += t.soldiers;
    kinds[i].start += t.soldiers;
    return i;
  });
  return { kinds, kindOf };
}

const soldiersIn = (kinds: readonly { soldiers: number }[]) => kinds.reduce((sum, k) => sum + k.soldiers, 0);

/**
 * The most a side loses before it breaks, with no unit shaken: each
 * regiment's morale times the soldiers it brought, added up. Shakes from
 * other units breaking and a general's fall make it break sooner.
 */
export function breakingLosses(side: readonly Troops[]): number {
  return side.reduce((sum, t) => sum + t.soldiers * morale(t.unit, t.tier ?? 1), 0);
}

/**
 * Rounds of missiles before the lines meet: the longest range among the
 * regiments on both sides that shoot. None without missile troops.
 */
function missilePhase(...sides: readonly Kind[][]): number {
  return Math.max(0, ...sides.flat().map((k) => (k.stats.missiles > 0 ? k.stats.range : 0)));
}

/**
 * Losses one soldier of `from` deals to `to` in a round, before the kill rate
 * and the dice. `phase` is the battle's rounds of missiles (missilePhase).
 */
function blow(from: Kind, to: Kind, round: number, phase: number, charging: boolean): number {
  if (round < phase) return missileBlow(from.stats, to.stats, round, to.drill);
  return meleeBlow(from.stats, to.stats, charging && round === phase);
}

/**
 * Losses one soldier deals another in a round of missiles, before the kill
 * rate, the dice and the front. Each unit shoots for its own range (archers
 * 2 rounds, skirmishers' javelins 1); missiles ignore armor (they strike as if
 * against COMBAT.piercingArmor), shields block their share, better-drilled
 * troops (`drill`, the tier's multiplier) weather them better, and horsemen
 * close fast, so only the first round reaches them, at reduced effect.
 */
export function missileBlow(from: UnitStats, to: UnitStats, round: number, drill = 1): number {
  if (from.missiles === 0 || round >= from.range) return 0;
  const missiles = (from.missiles / COMBAT.piercingArmor / drill) * (1 - to.shield);
  if (!to.mounted) return missiles;
  return round === 0 ? missiles * COMBAT.missilesVsMounted : 0;
}

/**
 * Losses one soldier deals another in a melee round, before the kill rate,
 * the dice and the front: its attack, plus its bonus against mounted units or
 * units on foot (and its charge, if charging), over the target's armor. The
 * armor-piercing share strikes as if the target wore only COMBAT.piercingArmor.
 */
export function meleeBlow(from: UnitStats, to: UnitStats, charging = false): number {
  const attack = from.attack + (to.mounted ? from.bonusVsMounted : from.bonusVsInfantry) + (charging ? from.charge : 0);
  const piercing = from.armorPiercing;
  return (attack * (1 - piercing)) / to.armor + (attack * piercing) / Math.min(to.armor, COMBAT.piercingArmor);
}

/** The share of a side's losses each of its kinds takes in a round: by soldiers. */
function targetShares(to: readonly Kind[]): number[] {
  const total = to.reduce((sum, k) => (onLine(k) ? sum + k.soldiers : sum), 0);
  return to.map((k) => (total > 0 && onLine(k) ? k.soldiers / total : 0));
}

/** Still fighting: not broken or fallen, and with soldiers left. */
const onLine = (k: Kind) => !k.out && k.soldiers > 0;

/** Losses a side deals to each of the enemy's kinds in one round, spread over them by targetShares. */
function dealt(from: readonly Kind[], to: readonly Kind[], round: number, phase: number, charging: boolean): number[] {
  const shares = targetShares(to);
  const losses = to.map(() => 0);
  for (const f of from) {
    if (!onLine(f)) continue;
    to.forEach((t, j) => {
      if (onLine(t)) losses[j] += f.soldiers * COMBAT.killRate * shares[j] * blow(f, t, round, phase, charging);
    });
  }
  return losses;
}

/**
 * The share of a side's soldiers who can strike in melee: all of them, unless
 * it outnumbers the enemy, whose number is then how many find someone to
 * fight, plus COMBAT.extraMen of the rest.
 */
function striking(side: readonly Kind[], enemy: readonly Kind[]): number {
  const count = (kinds: readonly Kind[]) => kinds.reduce((sum, k) => (onLine(k) ? sum + k.soldiers : sum), 0);
  const [ours, theirs] = [count(side), count(enemy)];
  return ours <= theirs ? 1 : (theirs + COMBAT.extraMen * (ours - theirs)) / ours;
}

/** What each of a side's kinds deals to the enemy as a whole in one round, before the kill rate's side-wide factors. */
function dealtBy(from: readonly Kind[], to: readonly Kind[], round: number, phase: number, charging: boolean): number[] {
  const shares = targetShares(to);
  return from.map((f) =>
    !onLine(f) ? 0 : to.reduce((sum, t, j) => (onLine(t) ? sum + f.soldiers * COMBAT.killRate * shares[j] * blow(f, t, round, phase, charging) : sum), 0),
  );
}

export interface BattleResult {
  attackerWins: boolean;
  /**
   * Soldiers left in each attacking regiment, in the order given, when the
   * battle ended. The loser's survivors still have to flee (see rout).
   */
  attackerSoldiers: number[];
  defenderSoldiers: number[];
  /** Total soldiers each side lost in the battle itself, before any rout. */
  attackerLosses: number;
  defenderLosses: number;
  /**
   * Enemy soldiers each attacking regiment killed in the battle, in the order
   * given (not whole numbers): the enemy's losses, shared out by what each
   * regiment dealt. Experience is earned from them.
   */
  attackerKills: number[];
  defenderKills: number[];
  /** Rounds fought before one side broke. */
  rounds: number;
  /** Units breaking and generals falling, in order. */
  events: BattleEvent[];
  /** Which attacking troops (by index) are generals wounded in the battle; the defenders' likewise. */
  attackerWounded: boolean[];
  defenderWounded: boolean[];
}

/**
 * Fights a battle out, round by round (see the top of this section). With
 * an RNG, the losses each side deals in a round are thrown by the dice;
 * without one, the battle is fought with no luck at all.
 */
export function resolveBattle(
  attackers: readonly Troops[],
  defenders: readonly Troops[],
  field: Battlefield,
  rng: Rng | null,
): BattleResult {
  const a = kindsOf(attackers, field.attackerStance, field.escapes?.attackers);
  const d = kindsOf(defenders, field.defenderStance, field.escapes?.defenders);
  const attackerStart = soldiersIn(a.kinds);
  const defenderStart = soldiersIn(d.kinds);
  const luck = () => (rng ? 1 + (rng.next() * 2 - 1) * COMBAT.roundRandomness : 1);
  const attackLead = leadershipOf(attackers);
  const defendLead = leadershipOf(defenders);
  const edge = 1 + field.defenseBonus - Math.min(field.walls ?? 0, attackLead.wallsCut);

  const phase = missilePhase(a.kinds, d.kinds);
  const attackLine = lineOf(a.kinds);
  const defendLine = lineOf(d.kinds);
  let rounds = 0;
  let attackerWins = defenderStart === 0;
  // What happened, for the report: `now` is the round being fought, from 1.
  const events: BattleEvent[] = [];
  let now = 1;
  const told = (side: BattleEvent["side"]) => (unit: UnitType, what: BattleEvent["what"]) =>
    events.push({ round: now, side, what, unit });
  const toldAttackers = told("attacker");
  const toldDefenders = told("defender");
  // What each kind has dealt, for sharing out the kills at the end.
  const attackerDealt = a.kinds.map(() => 0);
  const defenderDealt = d.kinds.map(() => 0);
  /** Whether the battle is decided: a side with no unit left on the line has lost; if both, the defenders hold. */
  const decided = () => {
    const attackersLeft = attackLine.units.some((u) => !u.broken);
    const defendersLeft = defendLine.units.some((u) => !u.broken);
    if (attackersLeft && defendersLeft) return false;
    attackerWins = attackersLeft;
    return true;
  };
  battle: while (attackerStart > 0 && defenderStart > 0) {
    // A general on the line may be struck down: wounded and carried off while
    // he has hit points to spare, else killed. Either way his side is shaken, and may break.
    if (rng) {
      for (const [line, side, tell] of [[attackLine, "attacker", toldAttackers], [defendLine, "defender", toldDefenders]] as const) {
        for (const k of line.kinds) {
          if (!k.general || k.out || rng.next() >= GENERALS.fallPerRound) continue;
          k.out = true;
          if (k.wounds + 1 < GENERALS.hitPoints) k.wounded = true;
          else {
            k.fallen = true;
            k.soldiers = 0;
          }
          events.push({ round: now, side, what: k.wounded ? "wounded" : "fell", unit: k.unit, ...(k.name ? { general: k.name } : {}) });
          for (const u of line.units) if (!u.broken) u.shaken += GENERALS.deathShock;
          breakUnits(line, tell);
        }
      }
      // Lost to a general's fall at the start of a round: that round counts as fought.
      if (decided()) {
        rounds = now;
        break;
      }
    }
    const attackLuck = luck();
    const defendLuck = luck();
    const round = rounds++;
    now = rounds;
    const melee = round >= phase;
    const attackFactor = (attackLuck / edge) * (melee ? attackLead.meleeDealt : 1) * defendLead.takenWhenDefending;
    const defendFactor = defendLuck * edge * (melee ? defendLead.meleeDealt : 1);
    // The round is fought in pieces: up to the next unit to break, then on
    // with the units left, until the round is over or a side has none.
    let left = 1;
    while (left > 1e-9) {
      const attackBlows = attackFactor * (melee ? striking(a.kinds, d.kinds) : 1);
      const defendBlows = defendFactor * (melee ? striking(d.kinds, a.kinds) : 1);
      const toDefenders = dealt(a.kinds, d.kinds, round, phase, field.openGround).map((n) => n * attackBlows);
      const toAttackers = dealt(d.kinds, a.kinds, round, phase, false).map((n) => n * defendBlows);
      const byAttackers = dealtBy(a.kinds, d.kinds, round, phase, field.openGround);
      const byDefenders = dealtBy(d.kinds, a.kinds, round, phase, false);
      const lasts = Math.min(left, nextBreak(attackLine, toAttackers), nextBreak(defendLine, toDefenders));
      byAttackers.forEach((n, i) => (attackerDealt[i] += n * attackBlows * lasts));
      byDefenders.forEach((n, i) => (defenderDealt[i] += n * defendBlows * lasts));
      d.kinds.forEach((k, i) => (k.soldiers = Math.max(0, k.soldiers - toDefenders[i] * lasts)));
      a.kinds.forEach((k, i) => (k.soldiers = Math.max(0, k.soldiers - toAttackers[i] * lasts)));
      left -= lasts;
      breakUnits(attackLine, toldAttackers);
      breakUnits(defendLine, toldDefenders);
      if (decided()) break battle;
    }
    now = rounds + 1;
    if (rounds >= COMBAT.maxRounds) {
      attackerWins = soldiersIn(d.kinds) / defenderStart < soldiersIn(a.kinds) / attackerStart;
      break;
    }
  }

  const attackerSoldiers = survivors(attackers, a, attackerWins);
  const defenderSoldiers = survivors(defenders, d, !attackerWins);
  const lost = (side: readonly Troops[], left: number[]) => side.reduce((sum, t, i) => sum + t.soldiers - left[i], 0);
  const attackerLosses = lost(attackers, attackerSoldiers);
  const defenderLosses = lost(defenders, defenderSoldiers);
  return {
    attackerWins,
    attackerSoldiers,
    defenderSoldiers,
    attackerLosses,
    defenderLosses,
    attackerKills: killsOf(attackers, a.kindOf, attackerDealt, defenderLosses),
    defenderKills: killsOf(defenders, d.kindOf, defenderDealt, attackerLosses),
    rounds,
    events,
    attackerWounded: attackers.map((_, i) => a.kinds[a.kindOf[i]].wounded),
    defenderWounded: defenders.map((_, i) => d.kinds[d.kindOf[i]].wounded),
  };
}

/**
 * One unit on a side in battle: all its kinds of one unit type ("the
 * spearmen"), those with nowhere to flee apart from the rest.
 */
interface LineUnit {
  kinds: Kind[];
  /** With nowhere to flee: it never breaks, and is out only once it has no one left. */
  trapped: boolean;
  /** Its morale before the battle's events: its kinds' morale, averaged by the soldiers they brought. */
  morale: number;
  /** Morale lost to other units' breaking and to a general's fall. */
  shaken: number;
  broken: boolean;
}

/** A side's line: its units, and the soldiers the whole side brought (a unit's break shakes the rest by its share of them). */
interface Line {
  kinds: Kind[];
  units: LineUnit[];
  start: number;
}

/** Groups a side's kinds into units, by unit type (and whether they're trapped). */
function lineOf(kinds: Kind[]): Line {
  const units: LineUnit[] = [];
  const byType = new Map<string, Kind[]>();
  for (const k of kinds) {
    const key = `${k.unit}:${k.trapped}`;
    byType.set(key, [...(byType.get(key) ?? []), k]);
  }
  for (const group of byType.values()) {
    const start = group.reduce((sum, k) => sum + k.start, 0);
    if (start <= 0) continue;
    units.push({
      kinds: group, trapped: group[0].trapped,
      morale: group.reduce((sum, k) => sum + k.start * k.morale, 0) / start, shaken: 0, broken: false,
    });
  }
  return { kinds, units, start: soldiersIn(kinds.map((k) => ({ soldiers: k.start }))) };
}

/** A unit's soldiers at the start, and lost since, leaving out the bodyguard of a general who fell or was carried off. */
function unitCount(u: LineUnit): { start: number; lost: number } {
  let start = 0;
  let lost = 0;
  for (const k of u.kinds) if (!k.fallen && !k.wounded) { start += k.start; lost += k.start - k.soldiers; }
  return { start, lost };
}

/**
 * The losses at which a unit breaks: its morale, plus a general's if one is
 * on its side's line, less what it's been shaken. A trapped unit only when
 * it has no one left.
 */
function breakingPoint(line: Line, u: LineUnit, start: number): number {
  if (u.trapped) return start;
  // The best general still on the line steadies everyone (several don't add up).
  const on = line.kinds.filter((k) => k.general && !k.out);
  const general = on.length > 0 ? generalMorale(Math.max(...on.map((k) => k.command))) : 0;
  return Math.max(0, Math.min(COMBAT.moraleCap, u.morale + general - u.shaken)) * start;
}

/** How far into a round (a share of it) the first of a side's units still fighting reaches its breaking point, at these losses per round. */
function nextBreak(line: Line, losses: readonly number[]): number {
  let first = Infinity;
  for (const u of line.units) {
    if (u.broken) continue;
    const { start, lost } = unitCount(u);
    const rate = u.kinds.reduce((sum, k) => sum + losses[line.kinds.indexOf(k)], 0);
    if (rate > 0) first = Math.min(first, Math.max(0, breakingPoint(line, u, start) - lost) / rate);
  }
  return first;
}

/**
 * Breaks every unit on a side at or past its breaking point: it leaves the
 * line, and each unit still fighting is shaken by COMBAT.breakShock times the
 * broken unit's share of the side, which may break it in turn. Tells `tell`
 * how each went: cut down to the last man, broken early by the shaking, or
 * broken by its losses. A bodyguard gone with its fallen general isn't told
 * again.
 */
function breakUnits(line: Line, tell?: (unit: UnitType, what: BattleEvent["what"]) => void): void {
  for (let again = true; again; ) {
    again = false;
    for (const u of line.units) {
      if (u.broken) continue;
      const { start, lost } = unitCount(u);
      const onTheLine = u.kinds.some(onLine);
      if (onTheLine && lost < breakingPoint(line, u, start) - 1e-6) continue;
      if (start > 0) {
        const steady = breakingPoint(line, { ...u, shaken: 0 }, start);
        tell?.(u.kinds[0].unit, !onTheLine || lost >= start - 1e-6 ? "cut down" : lost < steady - 1e-6 ? "shaken" : "broke");
      }
      u.broken = true;
      for (const k of u.kinds) k.out = true;
      for (const other of line.units) if (!other.broken) other.shaken += (COMBAT.breakShock * start) / line.start;
      again = true;
    }
  }
}

/**
 * Each troop's kills: the enemy's losses shared out over the kinds by what
 * each dealt, then within a kind by soldiers (they fought as one).
 */
function killsOf(side: readonly Troops[], kindOf: readonly number[], dealtByKind: readonly number[], enemyLosses: number): number[] {
  const total = dealtByKind.reduce((sum, n) => sum + n, 0);
  if (total <= 0 || enemyLosses <= 0) return side.map(() => 0);
  const kindSoldiers = dealtByKind.map((_, k) => side.reduce((sum, t, i) => (kindOf[i] === k ? sum + t.soldiers : sum), 0));
  return side.map((t, i) => {
    const k = kindOf[i];
    return kindSoldiers[k] > 0 ? ((enemyLosses * dealtByKind[k]) / total) * (t.soldiers / kindSoldiers[k]) : 0;
  });
}

/**
 * A side's soldiers left in each regiment: each kind's losses, in whole
 * soldiers, spread over its regiments by size. The winner always keeps at
 * least one soldier.
 */
function survivors(side: readonly Troops[], pooled: { kinds: Kind[]; kindOf: number[] }, won: boolean): number[] {
  const left = side.map((t) => t.soldiers);
  pooled.kinds.forEach((kind, k) => {
    const members = side.flatMap((_, i) => (pooled.kindOf[i] === k ? [i] : []));
    const before = members.reduce((sum, i) => sum + side[i].soldiers, 0);
    const spread = spreadLosses(members.map((i) => side[i].soldiers), before - Math.round(kind.soldiers));
    members.forEach((i, j) => (left[i] = spread[j]));
  });
  if (won && left.length > 0 && left.every((n) => n <= 0)) left[0] = 1;
  return left;
}

/** Takes `losses` from a list of soldier counts in proportion to their size. Returns what's left of each. */
function spreadLosses(soldiers: readonly number[], losses: number): number[] {
  const total = soldiers.reduce((sum, n) => sum + n, 0);
  if (losses >= total) return soldiers.map(() => 0);
  const left = soldiers.map((n) => n - Math.min(n, Math.floor((losses * n) / total)));
  // Rounding down leaves a few soldiers over: one each from the regiments in turn.
  let remaining = losses - (total - left.reduce((sum, n) => sum + n, 0));
  for (let i = 0; remaining > 0; i = (i + 1) % left.length) {
    if (left[i] > 0) {
      left[i]--;
      remaining--;
    }
  }
  return left;
}

/**
 * A quick measure of a side's strength against another, without fighting the
 * battle (the AI uses it to choose what to train): its soldiers times the square root of the losses each deals per
 * round against the enemy's mix, averaged over a typical battle
 * (COMBAT.typicalRounds, missiles and charge included). Two sides of equal
 * strength are an even fight. Scaled so that militia against militia are just
 * their soldiers.
 */
export function sideStrength(side: readonly Troops[], enemy: readonly Troops[], charging: boolean): number {
  const own = kindsOf(side).kinds;
  const theirs = kindsOf(enemy).kinds;
  const soldiers = soldiersIn(own);
  const enemies = soldiersIn(theirs);
  if (enemies === 0) return soldiers;

  const phase = missilePhase(own, theirs);
  let power = 0;
  for (let round = 0; round < COMBAT.typicalRounds; round++) {
    const shares = targetShares(theirs);
    for (const f of own) theirs.forEach((t, j) => (power += (f.soldiers / soldiers) * shares[j] * blow(f, t, round, phase, charging)));
  }
  const meleeRounds = COMBAT.typicalRounds - phase;
  return soldiers * Math.sqrt(power / meleeRounds);
}

export interface BattleStrength {
  attacker: number;
  defender: number;
}

/**
 * Each side's strength, whose ratio says how one-sided the battle is: the
 * battle is fought once without luck, and each side's share of losses is
 * read back through the square law (strength² × (1 − (1 − share lost)²) is
 * the same for both sides). Equal strengths are an even fight; 1.2 times the
 * enemy's strength wins comfortably. The size of the numbers comes from
 * sideStrength, so they read like soldiers.
 */
export function battleStrength(
  attackers: readonly Troops[],
  defenders: readonly Troops[],
  field: Battlefield,
): BattleStrength {
  const soldiers = (side: readonly Troops[]) => side.reduce((sum, t) => sum + t.soldiers, 0);
  const attackerStart = soldiers(attackers);
  const defenderStart = soldiers(defenders);
  if (attackerStart === 0 || defenderStart === 0) return { attacker: attackerStart, defender: defenderStart };

  const calm = resolveBattle(attackers, defenders, field, null);
  const worn = (lost: number, start: number) => Math.max(1e-6, 1 - (1 - Math.min(1, lost / start)) ** 2);
  const [attackerLost, defenderLost] = [calm.attackerLosses, calm.defenderLosses];
  const ratio = Math.min(MAX_STRENGTH_RATIO, Math.max(1 / MAX_STRENGTH_RATIO,
    Math.sqrt(worn(defenderLost, defenderStart) / worn(attackerLost, attackerStart))));

  const scale = Math.sqrt(sideStrength(attackers, defenders, field.openGround) * sideStrength(defenders, attackers, false));
  return { attacker: scale * Math.sqrt(ratio), defender: scale / Math.sqrt(ratio) };
}

/** A battle won without loss would be infinitely one-sided: cap the ratio. */
const MAX_STRENGTH_RATIO = 10;

/**
 * The stance with the best worst case for one side: each of its stances is
 * fought, without luck, against each of the other side's, and the one whose
 * poorest result is best wins. Ties go to the earlier stance (Steady first).
 * The AI picks its stance this way, attacking and defending alike.
 */
export function bestStance(
  attackers: readonly Troops[],
  defenders: readonly Troops[],
  field: Battlefield,
  side: "attacker" | "defender",
): Stance {
  if (attackers.length === 0 || defenders.length === 0) return "steady";
  // The attacker's edge: its strength over the defender's.
  const edge = (attacker: Stance, defender: Stance) => {
    const s = battleStrength(attackers, defenders, { ...field, attackerStance: attacker, defenderStance: defender });
    return s.attacker / s.defender;
  };
  const grid = STANCES.map((a) => STANCES.map((d) => edge(a, d)));
  if (side === "attacker") {
    const worst = grid.map((row) => Math.min(...row));
    return STANCES[worst.indexOf(Math.max(...worst))];
  }
  const worst = STANCES.map((_, j) => Math.max(...grid.map((row) => row[j])));
  return STANCES[worst.indexOf(Math.min(...worst))];
}

/** The battlefield on a tile: its defense bonus, and whether it's open ground (never in a city). */
export function battlefieldAt(state: GameState, tile: TileId): Battlefield {
  const city = cityAt(state, tile);
  return {
    defenseBonus: defenseBonusAt(state, tile),
    openGround: TERRAIN[state.tiles[tile].terrain].openGround && !city,
    walls: city ? cityDefense(city) - COMBAT.cityDefenseBonus : 0,
  };
}

/** Spreads losses across regiments in proportion to their size. Emptied regiments are removed. */
export function applyLosses(regiments: readonly Regiment[], losses: number): Regiment[] {
  const left = spreadLosses(regiments.map((r) => r.soldiers), losses);
  return regiments.map((r, i) => ({ ...r, soldiers: left[i] })).filter((r) => r.soldiers > 0);
}

/** Terrain bonus, plus the city bonus and its walls when defending a city. */
export function defenseBonusAt(state: GameState, tile: TileId): number {
  const terrain = TERRAIN[state.tiles[tile].terrain].defenseBonus;
  const city = cityAt(state, tile);
  return terrain + (city ? cityDefense(city) : 0);
}

/** A city's own defense bonus: the base city bonus plus its walls, less what the besieger's siege works have taken off them. */
export function cityDefense(city: { buildings: { walls: number }; siegeWorks?: number }): number {
  const standing = Math.max(0, 1 - Math.floor(city.siegeWorks ?? 0) * SIEGE.wallWeakeningPerWork);
  return COMBAT.cityDefenseBonus + BUILDING_EFFECTS.wallsDefense[city.buildings.walls] * standing;
}

// ---- Flight -------------------------------------------------------------
//
// A side that breaks is routed. Each of its armies that fought flees with its
// survivors, up to COMBAT.fleeTiles tiles, losing more on the way. An army
// that can't flee fights to the death and is destroyed: a garrison defending
// its city, a besieged garrison, or one with nowhere to go. An army that
// fought from its own city falls back inside its walls. An army that fled
// can't withdraw from another attack until its owner's next turn.

/**
 * Soldiers a routed side loses as it flees: a share of its survivors, plus
 * those cut down by the winner's surviving horsemen (better tiers count for
 * more), times `factor` (a Wary general's). Never more than it has.
 */
export function routLosses(fleeing: number, winners: readonly Troops[], factor = 1): number {
  return Math.min(fleeing, Math.round((fleeing * COMBAT.routLoss + pursuers(winners) * COMBAT.cavalryPursuit) * factor));
}

/** The winners' horsemen who ride down the fleeing, better tiers counting for more. */
function pursuers(winners: readonly Troops[]): number {
  return winners.reduce((sum, t) => sum + horseman(t), 0);
}

/** One troop's weight in the pursuit: its soldiers times its tier, if it's mounted. */
function horseman(t: Troops): number {
  return UNITS[t.unit].mounted ? t.soldiers * TIERS[t.tier ?? 1].stats : 0;
}

/**
 * Where a routed army of `owner` standing on `from` flees with `regiments`
 * regiments: up to COMBAT.fleeTiles steps over land, ignoring terrain and
 * zones of control, but never past or onto another faction's army or city,
 * a besieged city, or `closed` (a city being stormed). It stops on an empty
 * tile or joins one of its own armies with room. It makes for its nearest
 * own city in reach; otherwise for a tile closer to its nearest own city
 * than where it stands (the one farthest from `enemy`, then the closest to
 * home, then the one with the fewest enemy armies next to it). Cut off from
 * home, it goes as far from `enemy` as it can, but never stops in the land
 * of `enemyFaction` (the side it ran from): an army caught deep in enemy
 * land with no way home has nowhere to go. Null if there's nowhere to go.
 * `reach` is how far it may go: a rout's distance unless told otherwise.
 */
export function fleeTile(
  ctx: GameContext,
  state: GameState,
  owner: FactionId,
  from: TileId,
  regiments: number,
  enemy: TileId,
  enemyFaction: FactionId,
  closed: TileId | null = null,
  reach: number = COMBAT.fleeTiles,
): TileId | null {
  const blocked = new Set<TileId>(closed ? [closed] : []);
  const room = new Map<TileId, number>();
  for (const army of Object.values(state.armies)) {
    if (army.owner !== owner) blocked.add(army.tile);
    else room.set(army.tile, ARMY_RULES.maxRegiments - army.regiments.length);
  }
  for (const city of Object.values(state.cities)) {
    if (city.owner !== owner || city.besiegedBy) blocked.add(city.tile);
  }

  const steps = new Map<TileId, number>([[from, 0]]);
  const queue: TileId[] = [from];
  while (queue.length > 0) {
    const tile = queue.shift()!;
    const d = steps.get(tile)!;
    if (d >= reach) continue;
    for (const n of ctx.topology.neighbors(tile)) {
      // Next door only: a routed army doesn't take a sea crossing.
      if (steps.has(n) || blocked.has(n) || !TERRAIN[state.tiles[n].terrain].passable) continue;
      if (ctx.topology.distance(tile, n) !== 1) continue;
      steps.set(n, d + 1);
      queue.push(n);
    }
  }

  const candidates = [...steps].filter(([t, d]) => d > 0 && (room.get(t) ?? ARMY_RULES.maxRegiments) >= regiments);
  if (candidates.length === 0) return null;
  const homes = candidates.filter(([t]) => cityAt(state, t)?.owner === owner).sort((a, b) => a[1] - b[1] || compareTiles(a[0], b[0]));
  if (homes.length > 0) return homes[0][0];

  const threats = (t: TileId) => ctx.topology.neighbors(t).filter((n) => blocked.has(n) && armyAt(state, n)).length;
  const fromEnemy = (t: TileId) => ctx.topology.distance(t, enemy);

  // Toward home: a beaten army runs back the way it came, not deeper into enemy land.
  const cities = Object.values(state.cities).filter((c) => c.owner === owner).map((c) => c.tile);
  const homeDistances = new Map<TileId, number>();
  const homeDistance = (t: TileId) => {
    if (!homeDistances.has(t)) homeDistances.set(t, Math.min(...cities.map((c) => ctx.topology.distance(t, c))));
    return homeDistances.get(t)!;
  };
  const here = homeDistance(from);
  const homeward = candidates.filter(([t]) => homeDistance(t) < here);
  if (homeward.length > 0) {
    homeward.sort(
      ([a], [b]) => fromEnemy(b) - fromEnemy(a) || homeDistance(a) - homeDistance(b) || threats(a) - threats(b) || compareTiles(a, b),
    );
    return homeward[0][0];
  }

  // Cut off from home: away from the enemy, but not to hide in its land.
  const outside = candidates.filter(([t]) => state.territory[t]?.owner !== enemyFaction);
  if (outside.length === 0) return null;
  outside.sort(([a], [b]) => fromEnemy(b) - fromEnemy(a) || threats(a) - threats(b) || compareTiles(a, b));
  return outside[0][0];
}

const compareTiles = (a: TileId, b: TileId) => (a < b ? -1 : a > b ? 1 : 0);

/** What became of a routed side. */
interface Routed {
  state: GameState;
  /** Soldiers it lost in all, battle and rout. */
  losses: number;
  /** Of those, how many the winners' horsemen rode down in the rout. */
  pursued: number;
  /** Whether any of it got away. */
  fled: boolean;
  /** Generals the pursuit would have cut down, wounded instead and got away (see GENERALS.routEscapeRiders). */
  woundedInRout: Regiment[];
}

/**
 * Routs a beaten side (see the top of this section). `left` holds each of
 * `regiments`' survivors at the end of the battle, `winners` the winning
 * side's survivors, `enemy` where the winners stand, and `stormed` the city
 * being stormed, if any; `enemyFaction` is the winners' faction. Regiments of its armies that didn't fight stay where
 * they are.
 */
function rout(
  ctx: GameContext,
  state: GameState,
  group: readonly BattleSide[],
  regiments: readonly Regiment[],
  left: readonly number[],
  winners: readonly Troops[],
  enemy: TileId,
  enemyFaction: FactionId,
  stormed: TileId | null,
  woundedInBattle: ReadonlySet<RegimentId>,
): Routed {
  const survivors = new Map(regiments.map((r, i) => [r.id, { ...r, soldiers: left[i], movementLeft: 0 }]));

  // Take everyone who fought off the map; regiments that didn't fight stay.
  const armies = { ...state.armies };
  for (const side of group) {
    const fought = new Set(side.regiments.map((r) => r.id));
    const kept = side.army.regiments.filter((r) => !fought.has(r.id));
    if (kept.length > 0) armies[side.army.id] = { ...side.army, regiments: kept };
    else delete armies[side.army.id];
  }
  let next: GameState = { ...state, armies };

  // Decide where each army goes, placing them one at a time so they share
  // the room on any tile.
  const placed: { side: BattleSide; tile: TileId; regiments: Regiment[] }[] = [];
  for (const side of group) {
    const alive = side.regiments.map((r) => survivors.get(r.id)!).filter((r) => r.soldiers > 0);
    if (alive.length === 0) continue;
    const home = cityAt(state, side.army.tile);
    let tile: TileId | null;
    if (home && home.owner === side.army.owner) {
      // In its own city: a stormed or besieged garrison is trapped; any other falls back inside.
      tile = side.army.tile === stormed || home.besiegedBy ? null : side.army.tile;
      const there = armyAt(next, side.army.tile);
      if (tile && there && there.regiments.length + alive.length > ARMY_RULES.maxRegiments) tile = null;
    } else {
      tile = fleeTile(ctx, next, side.army.owner, side.army.tile, alive.length, enemy, enemyFaction, stormed);
    }
    if (!tile) continue;
    next = placeRegiments(next, side.army, tile, alive);
    placed.push({ side, tile, regiments: alive });
  }

  // The rout: losses on the way, spread over everyone who got away.
  const away = placed.flatMap((p) => p.regiments);
  const fleeing = away.reduce((sum, r) => sum + r.soldiers, 0);
  const factor = leadershipOf(regiments).routFactor;
  const lost = routLosses(fleeing, winners, factor);
  const pursued = Math.min(lost, Math.round(pursuers(winners) * COMBAT.cavalryPursuit * factor));
  const spread = routSpread(away, lost).map((n, i) => scatter(away[i], n));
  // Two hit points, as in battle: a general the pursuit would cut down gets
  // away wounded with a few riders, unless that blow is his last.
  const woundedInRout: Regiment[] = [];
  away.forEach((r, i) => {
    if (!r.general || spread[i] > 0) return;
    const wounds = (r.general.wounds ?? 0) + (woundedInBattle.has(r.id) ? 1 : 0);
    if (wounds + 1 >= GENERALS.hitPoints) return;
    spread[i] = Math.min(r.soldiers, GENERALS.routEscapeRiders);
    woundedInRout.push(r);
  });
  const after = new Map(away.map((r, i) => [r.id, spread[i]]));
  const armiesAfter = { ...next.armies };
  for (const army of Object.values(next.armies)) {
    if (!army.regiments.some((r) => after.has(r.id))) continue;
    const kept = army.regiments.flatMap((r) => {
      const n = after.get(r.id);
      return n === undefined ? [r] : n > 0 ? [{ ...r, soldiers: n }] : [];
    });
    // Having fled, it can't also withdraw from a pursuer before its owner's next turn.
    if (kept.length > 0) armiesAfter[army.id] = { ...army, regiments: kept, fled: true };
    else delete armiesAfter[army.id];
  }

  const total = regiments.reduce((sum, r) => sum + r.soldiers, 0);
  const kept = spread.reduce((sum, n) => sum + n, 0);
  return { state: { ...next, armies: armiesAfter }, losses: total - kept, pursued, fled: kept > 0, woundedInRout };
}

/**
 * Each fleeing regiment's soldiers after the rout's `losses`, spread in
 * proportion to their size. A general's bodyguard takes its share like any
 * regiment: it no longer outrides the pursuit.
 */
export function routSpread(fleeing: readonly Troops[], losses: number): number[] {
  return spreadLosses(fleeing.map((r) => r.soldiers), losses);
}

/** What's left of a fleeing regiment: nothing if it's down to less than COMBAT.scatterBelow of a full one. */
function scatter(regiment: Troops, soldiers: number): number {
  return soldiers < regimentSize(regiment.unit) * COMBAT.scatterBelow ? 0 : soldiers;
}

/** Puts regiments on a tile: into the owner's army there, or as the given army if its id is free, or as a new army. */
function placeRegiments(state: GameState, army: Army, tile: TileId, regiments: Regiment[]): GameState {
  const host = Object.values(state.armies).find((a) => a.tile === tile && a.owner === army.owner);
  if (host) return { ...state, armies: { ...state.armies, [host.id]: { ...host, regiments: [...host.regiments, ...regiments] } } };
  if (!state.armies[army.id]) {
    return { ...state, armies: { ...state.armies, [army.id]: { ...army, tile, destination: null, regiments } } };
  }
  return placeNewArmy(state, army.owner, tile, regiments);
}

// ---- Withdrawing ---------------------------------------------------------

/** An attack as it will be fought: who attacks, with which regiments, at which tile, after any march. */
export interface StagedAttack {
  state: GameState;
  armyId: ArmyId;
  regimentIds: RegimentId[];
  target: TileId;
}

/**
 * An attack with any march up to the target done (`via`), as attack() does
 * before fighting. Call canAttack first.
 */
export function stageAttack(
  ctx: GameContext,
  state: GameState,
  armyId: ArmyId,
  regimentIds: readonly RegimentId[],
  target: TileId,
  via?: TileId,
): StagedAttack {
  if (via && via !== state.armies[armyId].tile) {
    const moved = moveRegiments(ctx, state, armyId, regimentIds, via);
    const holder = armyHolding(moved, regimentIds[0])!;
    return { state: moved, armyId: holder.id, regimentIds: withArmyMarchedInto(holder, regimentIds), target };
  }
  return { state, armyId, regimentIds: [...regimentIds], target };
}

/**
 * The state after every army defending against a staged attack has
 * withdrawn instead of fighting: each falls back up to COMBAT.withdrawTiles
 * the way a routed army flees (fleeTile), toward home, losing
 * nothing, and can't withdraw again until its owner's next turn, which it
 * starts with only COMBAT.withdrawMovement of its movement. Null if the
 * defence can't withdraw: there's no army to attack, or any army on its side
 * is a garrison in its own city (besieged or not), is holding a siege, has
 * already withdrawn or fled a battle, belongs to the Rebels, or has nowhere to go. A joint defence all falls back
 * or all fights.
 */
export function withdrawal(ctx: GameContext, attack: StagedAttack): GameState | null {
  const { state, target } = attack;
  const army = state.armies[attack.armyId];
  const defender = armyAt(state, target);
  if (!army || !defender || defender.owner === army.owner || isRebels(defender.owner)) return null;
  const { defenders } = battleSides(ctx, state, army, attack.regimentIds, target);
  const sides = defenders.map((s) => s.army);
  if (sides.some((a) => a.withdrew || a.fled || cityAt(state, a.tile)?.owner === a.owner || holdsSiege(ctx, state, a))) return null;

  // Off the map first, as a rout does, then each finds its tile in turn.
  const armies = { ...state.armies };
  for (const a of sides) delete armies[a.id];
  let next: GameState = { ...state, armies };
  for (const a of sides) {
    const tile = fleeTile(ctx, next, a.owner, a.tile, a.regiments.length, army.tile, army.owner, null, COMBAT.withdrawTiles);
    if (tile === null) return null;
    next = placeRegiments(next, a, tile, a.regiments);
    // Into an army of its own there, or on its own: either way it has used its withdrawal.
    const placed = armyAt(next, tile)!;
    next = { ...next, armies: { ...next.armies, [placed.id]: { ...placed, withdrew: true } } };
  }
  // A withdrawal counts as a flight for each general with it (traits from deeds).
  return noteWithdrawal(next, sides.flatMap((a) => a.regiments.map((r) => r.id)));
}

/**
 * Whether an army is holding a siege: its faction besieges a city next to it.
 * Besiegers can't withdraw. Withdrawing broke the siege and they came straight
 * back to lay it again, starting it over every round, so a siege never ended.
 * They fight, or lift the siege first.
 */
export function holdsSiege(ctx: GameContext, state: GameState, army: Army): boolean {
  return Object.values(state.cities).some((c) => c.besiegedBy === army.owner && ctx.topology.distance(c.tile, army.tile) === 1);
}

/** Whether the defence against an attack could withdraw instead of fighting (see withdrawal). */
export function canWithdraw(ctx: GameContext, attack: StagedAttack): boolean {
  return withdrawal(ctx, attack) !== null;
}

// ---- Attacking ----------------------------------------------------------

/**
 * Whether the chosen regiments can attack `target`. With `via`, they first
 * march to that tile (which must be reachable this turn) and attack from
 * there, so they need movement left after the march.
 */
export function canAttack(
  ctx: GameContext,
  state: GameState,
  factionId: FactionId,
  armyId: ArmyId,
  regimentIds: readonly RegimentId[],
  target: TileId,
  via?: TileId,
): Check {
  const army = state.armies[armyId];
  if (!army || army.owner !== factionId) return { ok: false, reason: "That army isn't yours." };
  const attackers = pickRegiments(army, regimentIds);
  if (!attackers) return { ok: false, reason: "Choose which regiments attack." };
  if (attackers.some((r) => r.movementLeft <= 0)) return { ok: false, reason: "Some chosen regiments have no movement left." };

  if (via && via !== army.tile) {
    if (besiegedCity(state, army)) {
      return { ok: false, reason: "A besieged garrison can only attack the besiegers outside its walls." };
    }
    const move = canMove(ctx, state, factionId, armyId, regimentIds, via);
    if (!move.ok) return move;
    const moved = moveRegiments(ctx, state, armyId, regimentIds, via);
    const holder = armyHolding(moved, regimentIds[0]);
    if (!holder) return { ok: false, reason: "Those regiments can't attack from there." };
    return canAttack(ctx, moved, factionId, holder.id, regimentIds, target);
  }

  if (!attackTargets(ctx, state, army, regimentIds).includes(target)) {
    if (besiegedCity(state, army)) {
      return { ok: false, reason: "A besieged garrison can only attack the besiegers outside its walls." };
    }
    const walls = stormBlocked(ctx, state, factionId, target);
    if (walls && ctx.topology.neighbors(army.tile).includes(target)) return { ok: false, reason: walls };
    return { ok: false, reason: "Armies can only attack an enemy army or undefended enemy city next to them." };
  }
  return { ok: true };
}

/** An army's part in a battle: the army, and which of its regiments fight. */
export interface BattleSide {
  army: Army;
  regiments: Regiment[];
}

/**
 * Who fights when an army attacks `target`: every army on a tile next to
 * either the attacker or the defender joins its own side, and so do allies'
 * armies: the defender's always, the attacker's only if already at war with
 * the defender. Two armies can
 * fight across a sea crossing, but no one joins them from across one. The attacker's
 * other armies bring their regiments that can still move; the defender's
 * other armies bring all of theirs, since defending takes no movement. A
 * besieged garrison only joins a battle against its besiegers. The leading
 * army comes first on the attacking side, the defender first on the other.
 */
export function battleSides(
  ctx: GameContext,
  state: GameState,
  army: Army,
  regimentIds: readonly RegimentId[],
  target: TileId,
): { attackers: BattleSide[]; defenders: BattleSide[] } {
  const lead = pickRegiments(army, regimentIds) ?? [];
  const defender = armyAt(state, target);
  const nextTo = (tile: TileId) => ctx.topology.neighbors(tile).filter((n) => ctx.topology.distance(tile, n) === 1);
  const nearby = new Set([army.tile, target, ...nextTo(army.tile), ...nextTo(target)]);
  const others = Object.values(state.armies).filter((a) => a.id !== army.id && a.id !== defender?.id && nearby.has(a.tile));

  const attackers: BattleSide[] = [{ army, regiments: lead }];
  const defenders: BattleSide[] = defender ? [{ army: defender, regiments: defender.regiments }] : [];
  for (const other of others) {
    // An ally joins the defenders always (attacking one ally is war with both), but the
    // attackers only if it's already at war with the defender: a pact stays defensive.
    const withAttackers =
      other.owner === army.owner || (defender !== undefined && allied(state, other.owner, army.owner) && atWar(state, other.owner, defender.owner));
    const withDefenders =
      defender !== undefined && other.owner !== army.owner && (other.owner === defender.owner || allied(state, other.owner, defender.owner));
    if (withAttackers && (other.owner === army.owner || !withDefenders)) {
      if (!mayFightAt(state, other, target)) continue;
      const ready = other.regiments.filter((r) => r.movementLeft > 0);
      if (ready.length > 0) attackers.push({ army: other, regiments: ready });
    } else if (withDefenders) {
      // A besieged garrison can't come out to help, except against its own besiegers.
      const shutIn = besiegedCity(state, other);
      if (shutIn && shutIn.besiegedBy !== army.owner) continue;
      defenders.push({ army: other, regiments: other.regiments });
    }
  }
  return { attackers, defenders };
}

/**
 * The regiments that fight once the chosen ones have marched up to `holder`,
 * the army now holding them. If they marched into an army of their own side,
 * its regiments that can still move fight too, as they would from the next
 * tile: merging mustn't leave them out of the battle.
 */
function withArmyMarchedInto(holder: Army, regimentIds: readonly RegimentId[]): RegimentId[] {
  const chosen = new Set(regimentIds);
  return holder.regiments.filter((r) => chosen.has(r.id) || r.movementLeft > 0).map((r) => r.id);
}

/**
 * The chosen regiments attack a tile. Call canAttack first. With `via`, they
 * march to that tile first and attack from there.
 *
 * Against an undefended city, they march in and capture it. Against an army,
 * every other army of the attacker's next to the target joins in with the
 * regiments that can still move, and one battle is fought. Losses are shared
 * across everyone who fought. If the attackers win a siege, the leading
 * army's survivors march in and capture the city; supporting armies stay put.
 * Everyone who attacked spends COMBAT.attackMovementCost of their movement, so
 * they can move or attack again with what's left. Taking a city or fleeing
 * ends their move.
 */
export function attack(
  ctx: GameContext,
  state: GameState,
  armyId: ArmyId,
  regimentIds: readonly RegimentId[],
  target: TileId,
  via?: TileId,
  stances: Stances = { attacker: "steady", defender: "steady" },
): GameState {
  // March up to the target first if asked to; the regiments may now belong to
  // a different army (if only some moved, or they joined one on the way).
  if (via && via !== state.armies[armyId].tile) {
    const moved = moveRegiments(ctx, state, armyId, regimentIds, via);
    const holder = armyHolding(moved, regimentIds[0])!;
    return attack(ctx, moved, holder.id, withArmyMarchedInto(holder, regimentIds), target, undefined, stances);
  }

  const army = state.armies[armyId];
  const lead = pickRegiments(army, regimentIds)!.map((r) => ({ ...r, movementLeft: 0 }));
  const defender = armyAt(state, target);
  const attackerName = getFaction(state, army.owner)?.shortName ?? "Unknown";

  if (!defender) return takeCity(state, army, lead, target);

  const { attackers: sides, defenders: defending } = battleSides(ctx, state, army, regimentIds, target);
  const fighting = sides.flatMap((s) => s.regiments.map((r) => ({ ...r, movementLeft: Math.max(0, r.movementLeft - COMBAT.attackMovementCost) })));
  const holding = defending.flatMap((s) => s.regiments);

  const rng = createRng(state.rngState);
  const field: Battlefield = {
    ...battlefieldFor(ctx, state, army, { attackers: sides, defenders: defending }, target),
    attackerStance: stances.attacker,
    defenderStance: stances.defender,
  };
  // The odds before the dice, so a win against them can be rewarded.
  const before = battleStrength(fighting, holding, field);
  const result = resolveBattle(fighting, holding, field, rng);

  // The winners' survivors go back to their own armies.
  const armies = { ...state.armies };
  const settle = (group: BattleSide[], regiments: Regiment[], left: number[]) => {
    const survivors = new Map(regiments.flatMap((r, i) => (left[i] > 0 ? [[r.id, { ...r, soldiers: left[i] }] as const] : [])));
    for (const side of group) {
      const fought = new Set(side.regiments.map((r) => r.id));
      const kept = side.army.regiments.flatMap((r) => {
        if (!fought.has(r.id)) return [r];
        const s = survivors.get(r.id);
        return s ? [s] : [];
      });
      if (kept.length > 0) armies[side.army.id] = { ...side.army, regiments: kept };
      else delete armies[side.army.id];
    }
  };
  const won = result.attackerWins;
  if (won) settle(sides, fighting, result.attackerSoldiers);
  else settle(defending, holding, result.defenderSoldiers);
  const winners = won
    ? fighting.map((r, i) => ({ ...r, soldiers: result.attackerSoldiers[i] }))
    : holding.map((r, i) => ({ ...r, soldiers: result.defenderSoldiers[i] }));

  // The losers are routed: they flee, or fight to the death.
  const city = cityAt(state, target);
  const woundedInBattle = [...fighting.filter((_, i) => result.attackerWounded[i]), ...holding.filter((_, i) => result.defenderWounded[i])];
  const hurt = new Set(woundedInBattle.map((r) => r.id));
  const routed = won
    ? rout(ctx, { ...state, armies }, defending, holding, result.defenderSoldiers, winners, army.tile, army.owner, city ? target : null, hurt)
    : rout(ctx, { ...state, armies }, sides, fighting, result.attackerSoldiers, winners, target, defender.owner, null, hurt);
  const attackerLosses = won ? result.attackerLosses : routed.losses;
  const defenderLosses = won ? routed.losses : result.defenderLosses;

  const defenderName = getFaction(state, defender.owner)?.shortName ?? "Unknown";
  const joined = sides.length > 1 ? ` from ${sides.length} armies` : "";
  const helped = defending.length > 1 ? ` from ${defending.length} armies` : "";
  const flight = routed.fled ? `They fled, losing ${fmt(routed.losses)}.` : "They fought to the death.";
  const report = won
    ? `${possessive(attackerName)} ${describeRegiments(fighting)}${joined} defeated ${possessive(defenderName)} ` +
      `${describeRegiments(holding)}${helped} ${placeName(state, target)}, losing ${fmt(attackerLosses)}. ${flight}`
    : `${possessive(defenderName)} ${describeRegiments(holding)}${helped} repelled ${possessive(attackerName)} ` +
      `${describeRegiments(fighting)}${joined} ${placeName(state, target)}, losing ${fmt(defenderLosses)}. ${flight}`;

  // Experience from kills: each side's in the battle, and the rout's for the winners.
  const routKills = Math.max(0, routed.losses - (won ? result.defenderLosses : result.attackerLosses));
  const kills = new Map<RegimentId, number>();
  fighting.forEach((r, i) => kills.set(r.id, result.attackerKills[i]));
  holding.forEach((r, i) => kills.set(r.id, result.defenderKills[i]));
  creditRout(kills, winners, routKills, routed.pursued);
  const seasoned = gainExperience(routed.state, state, [...fighting, ...holding], kills);
  const place = placeName(state, target);
  const everyone = [...sides, ...defending].map((s) => s.army.owner);
  let afterBattle = addLog(seasoned, report, { kind: "battle", factions: everyone });
  // Generals wounded in the battle (carried off, still alive), then those who fell (their bodyguards came out of it with no one left).
  afterBattle = woundGenerals(afterBattle, [...woundedInBattle, ...routed.woundedInRout], place, [army.owner, defender.owner]);
  afterBattle = reportFallen(afterBattle, [...fighting, ...holding], place, [army.owner, defender.owner]);
  // A win can make a general of the winners' leader, and teach their generals: likelier the stronger the beaten enemy was.
  const winning = won ? fighting : holding;
  const odds = won ? before.defender / before.attacker : before.attacker / before.defender;
  afterBattle = rewardVictors(afterBattle, rng, won ? army.id : defender.id, winning, place, odds);
  // What the battle adds to each general's record: a win, or a flight (traits from deeds).
  afterBattle = noteBattle(afterBattle, winning, won ? holding : fighting, routed.fled, odds);
  afterBattle = { ...afterBattle, rngState: rng.state };

  // Won a siege: the garrison fought to the death, so the leading army's survivors take the city.
  const leadAfter = afterBattle.armies[army.id];
  let captured: string | null = null;
  if (result.attackerWins && city && city.owner !== army.owner && leadAfter) {
    const leadIds = new Set(lead.map((r) => r.id));
    const marching = leadAfter.regiments.filter((r) => leadIds.has(r.id)).map((r) => ({ ...r, movementLeft: 0 }));
    if (marching.length > 0) {
      afterBattle = takeCity(afterBattle, leadAfter, marching, target);
      captured = city.name;
    }
  }

  // Allies who fought beside either side are thanked for it.
  for (const helper of alliesIn(sides, army.owner)) afterBattle = thankHelper(afterBattle, helper, army.owner);
  for (const helper of alliesIn(defending, defender.owner)) afterBattle = thankHelper(afterBattle, helper, defender.owner);

  return recordBattle(afterBattle, {
    turn: state.turn,
    tile: target,
    place,
    attacker: army.owner,
    defender: defender.owner,
    attackingArmies: sides.length,
    defendingArmies: defending.length,
    attackerAllies: alliesIn(sides, army.owner),
    defenderAllies: alliesIn(defending, defender.owner),
    attackerForces: forcesOf(fighting),
    defenderForces: forcesOf(holding),
    attackerLosses,
    defenderLosses,
    attackerWon: won,
    loserFled: routed.fled,
    defenseBonus: defenseBonusAt(state, target),
    rounds: result.rounds,
    cityCaptured: captured,
    attackerStance: stances.attacker,
    defenderStance: stances.defender,
    events: result.events,
  });
}

/** The factions other than `leader` with an army on a side of a battle: its allies there, in order. */
export function alliesIn(side: readonly BattleSide[], leader: FactionId): FactionId[] {
  return [...new Set(side.map((s) => s.army.owner).filter((o) => o !== leader))];
}

/**
 * Credits the rout's kills to the winners: those their horsemen rode down to
 * the mounted regiments, by their soldiers and tier; the rest by what each
 * regiment killed in the battle (or by soldiers, if none killed any).
 */
function creditRout(kills: Map<RegimentId, number>, winners: readonly Regiment[], routKills: number, pursued: number): void {
  if (routKills <= 0 || winners.length === 0) return;
  const share = (weights: number[], amount: number) => {
    const total = weights.reduce((sum, w) => sum + w, 0);
    if (total <= 0 || amount <= 0) return false;
    winners.forEach((r, i) => kills.set(r.id, (kills.get(r.id) ?? 0) + (amount * weights[i]) / total));
    return true;
  };
  const ridden = Math.min(routKills, pursued);
  const mounted = share(winners.map(horseman), ridden);
  const rest = routKills - (mounted ? ridden : 0);
  if (!share(winners.map((r) => kills.get(r.id) ?? 0), rest)) share(winners.map((r) => r.soldiers), rest);
}

/**
 * Adds experience to the regiments that fought and are still alive, from the
 * enemy soldiers each killed: a point per EXPERIENCE.killsPerPoint, won or
 * lost, capped at the top level. A general with Authority adds his points to each
 * regiment of his side that earned any. Takes the regiments as they went into
 * the battle.
 */
function gainExperience(state: GameState, before: GameState, fought: readonly Regiment[], kills: ReadonlyMap<RegimentId, number>): GameState {
  // Sides as they stood before the battle: a general who fell in it still taught his men.
  const sideOf = new Map<RegimentId, FactionId>();
  for (const army of Object.values(before.armies)) for (const r of army.regiments) sideOf.set(r.id, army.owner);
  const drill = new Map<FactionId, number>();
  for (const owner of new Set(fought.map((r) => sideOf.get(r.id)).filter((o): o is FactionId => o !== undefined))) {
    drill.set(owner, leadershipOf(fought.filter((r) => sideOf.get(r.id) === owner)).drill);
  }
  const points = new Map<RegimentId, number>();
  for (const r of fought) {
    const earned = Math.round((kills.get(r.id) ?? 0) / EXPERIENCE.killsPerPoint);
    const owner = sideOf.get(r.id);
    if (earned > 0 && owner) points.set(r.id, earned + (drill.get(owner) ?? 0));
  }
  if (points.size === 0) return state;

  const armies = { ...state.armies };
  for (const army of Object.values(state.armies)) {
    if (!army.regiments.some((r) => points.has(r.id))) continue;
    armies[army.id] = {
      ...army,
      regiments: army.regiments.map((r) => {
        const gained = points.get(r.id);
        return gained ? { ...r, experience: Math.min(MAX_EXPERIENCE, r.experience + gained) } : r;
      }),
    };
  }
  return { ...state, armies };
}

/** Soldiers in a side's regiments. */
function soldierCount(side: readonly Regiment[]): number {
  return side.reduce((sum, r) => sum + r.soldiers, 0);
}

const MAX_BATTLE_REPORTS = 30;

/** Keeps a report of the battle, dropping the oldest beyond the limit. */
function recordBattle(state: GameState, report: Omit<BattleReport, "id">): GameState {
  const battles = [...state.battles, { ...report, id: state.nextBattleNumber }].slice(-MAX_BATTLE_REPORTS);
  return { ...state, battles, nextBattleNumber: state.nextBattleNumber + 1 };
}

/** Soldiers of each unit type in a set of regiments. */
export function forcesOf(regiments: readonly Troops[]): Forces {
  const forces: Forces = {};
  for (const r of regiments) forces[r.unit] = (forces[r.unit] ?? 0) + r.soldiers;
  return forces;
}

const fmt = (n: number) => n.toLocaleString("en-US");

/** "Rome's", but "Seleucids'". */
function possessive(name: string): string {
  return name.endsWith("s") ? `${name}'` : `${name}'s`;
}

/** Moves regiments into an undefended enemy city and captures it and its land. */
function takeCity(state: GameState, from: Army, regiments: Regiment[], tile: TileId): GameState {
  const city = cityAt(state, tile)!;
  const previousOwner = city.owner;
  const name = getFaction(state, from.owner)?.shortName ?? "Unknown";
  let next = relocate(state, from, regiments, tile);
  next = captureCity(next, city.id, from.owner);
  next = addLog(next, `${name} captured ${city.name}.`, {
    kind: "city",
    factions: [from.owner, previousOwner],
    // Others' cities changing hands are world news only for the key cities.
    major: isKeyCity(next, city.id),
    chronicle: cityChangeIsKeyMoment(next, city.id, [from.owner, previousOwner]),
  });
  return eliminateIfDefeated(next, previousOwner);
}

/** "at Vostgrad", "near Vostgrad" or "in the hills". */
export function placeName(state: GameState, tile: TileId): string {
  const city = cityAt(state, tile);
  if (city) return `at ${city.name}`;
  const near = state.cities[state.territory[tile]?.cityId ?? state.regions[tile] ?? ""];
  if (near) return `near ${near.name}`;
  return `in the ${TERRAIN[state.tiles[tile].terrain].name.toLowerCase()}`;
}

// ---- Preview ------------------------------------------------------------

export interface BattleOdds {
  /** 0 to 1. */
  winChance: number;
  /** Soldiers the attackers lose, on average, in the battles they win. */
  lossesIfWin: number;
  /** Soldiers the defenders lose, on average, in the battles they hold. */
  defenderLossesIfHold: number;
  /** Soldiers the attackers lose, on average, when beaten: the battle, the rout, and any that can't flee. */
  lossesIfBeaten: number;
  /** The same for the defenders. */
  defenderLossesIfBeaten: number;
}

/** Which regiments on each side could get away if beaten (see escapes). All of them if not given. */
export interface Escapes {
  attackers: readonly boolean[];
  defenders: readonly boolean[];
}

/**
 * Estimates the odds by fighting the battle out COMBAT.previewBattles times
 * with dice seeded from `seed`, so the same situation always shows the same
 * odds. A beaten side loses its regiments that can't get away, and the rout
 * from the rest. Where one side never wins (or never loses), its losses are
 * taken as the most a winner can lose (or the least a loser can): up to the
 * break point.
 */
export function estimateBattle(
  attackers: readonly Troops[],
  defenders: readonly Troops[],
  field: Battlefield,
  seed: number,
): BattleOdds {
  const rng = createRng(seed ^ 0x5bd1e995);
  const away = {
    attackers: field.escapes?.attackers ?? attackers.map(() => true),
    defenders: field.escapes?.defenders ?? defenders.map(() => true),
  };
  /** A beaten side's losses: everyone who can't flee, and the rout from those who do. */
  const beaten = (side: readonly Troops[], left: readonly number[], free: readonly boolean[], winners: readonly Troops[]) => {
    const fleeing = side.flatMap((_, i) => (free[i] ? [i] : []));
    const survivors = fleeing.map((i) => left[i]);
    const total = survivors.reduce((sum, n) => sum + n, 0);
    const after = routSpread(fleeing.map((i) => ({ ...side[i], soldiers: left[i] })), routLosses(total, winners, leadershipOf(side).routFactor)).map((n, j) => scatter(side[fleeing[j]], n));
    const kept = after.reduce((sum, n) => sum + n, 0);
    return side.reduce((sum, t) => sum + t.soldiers, 0) - kept;
  };
  const withSoldiers = (side: readonly Troops[], left: readonly number[]) => side.map((t, i) => ({ ...t, soldiers: left[i] }));

  let wins = 0;
  const sum = { winLosses: 0, holdLosses: 0, beaten: 0, defenderBeaten: 0 };
  for (let i = 0; i < COMBAT.previewBattles; i++) {
    const r = resolveBattle(attackers, defenders, field, rng);
    if (r.attackerWins) {
      wins++;
      sum.winLosses += r.attackerLosses;
      sum.defenderBeaten += beaten(defenders, r.defenderSoldiers, away.defenders, withSoldiers(attackers, r.attackerSoldiers));
    } else {
      sum.holdLosses += r.defenderLosses;
      sum.beaten += beaten(attackers, r.attackerSoldiers, away.attackers, withSoldiers(defenders, r.defenderSoldiers));
    }
  }
  const holds = COMBAT.previewBattles - wins;
  const mostLost = (side: readonly Troops[]) => Math.round(breakingLosses(side));
  // Each regiment left with what it has once its side breaks, by its morale.
  const broken = (side: readonly Troops[]) => side.map((t) => Math.round(t.soldiers * (1 - morale(t.unit, t.tier ?? 1))));
  return {
    winChance: wins / COMBAT.previewBattles,
    lossesIfWin: wins > 0 ? Math.round(sum.winLosses / wins) : mostLost(attackers),
    defenderLossesIfHold: holds > 0 ? Math.round(sum.holdLosses / holds) : mostLost(defenders),
    lossesIfBeaten: holds > 0
      ? Math.round(sum.beaten / holds)
      : beaten(attackers, broken(attackers), away.attackers, broken(defenders).map((n, i) => ({ ...defenders[i], soldiers: n }))),
    defenderLossesIfBeaten: wins > 0
      ? Math.round(sum.defenderBeaten / wins)
      : beaten(defenders, broken(defenders), away.defenders, broken(attackers).map((n, i) => ({ ...attackers[i], soldiers: n }))),
  };
}

/**
 * The battlefield when `lead` (an army at its tile) attacks `target` with
 * these sides, with which regiments on each could flee if beaten: those that
 * can't (a stormed garrison, an army with nowhere to go) fight to the last.
 */
export function battlefieldFor(
  ctx: GameContext,
  state: GameState,
  lead: Army,
  sides: { attackers: readonly BattleSide[]; defenders: readonly BattleSide[] },
  target: TileId,
): Battlefield {
  const city = cityAt(state, target);
  return {
    ...battlefieldAt(state, target),
    escapes: {
      attackers: escapes(ctx, state, sides.attackers, target, sides.defenders[0]?.army.owner ?? lead.owner, null),
      defenders: escapes(ctx, state, sides.defenders, lead.tile, lead.owner, city ? target : null),
    },
  };
}

/**
 * Which of a side's regiments would get away if it were beaten here: the
 * battle's rout played out with every soldier alive and no pursuit, to see
 * who finds somewhere to flee.
 */
function escapes(
  ctx: GameContext,
  state: GameState,
  group: readonly BattleSide[],
  enemy: TileId,
  enemyFaction: FactionId,
  stormed: TileId | null,
): boolean[] {
  const regiments = group.flatMap((s) => s.regiments);
  const routed = rout(ctx, state, group, regiments, regiments.map((r) => r.soldiers), [], enemy, enemyFaction, stormed, new Set());
  const alive = new Set(Object.values(routed.state.armies).flatMap((a) => a.regiments.map((r) => r.id)));
  return regiments.map((r) => alive.has(r.id));
}

export interface BattlePreview {
  /** Every regiment of ours that would fight, including armies joining in. */
  attackers: Regiment[];
  /** How many of our armies would take part. */
  armies: number;
  /** The army being attacked. */
  defender: Army;
  /** Every regiment that would defend, including armies joining in. */
  defenders: Regiment[];
  /** How many of their armies would take part. */
  defendingArmies: number;
  terrainBonus: number;
  cityBonus: number;
  strength: BattleStrength;
  /** 0 to 1, estimated by fighting the battle out many times (see estimateBattle). */
  winChance: number;
  /** Soldiers we'd likely lose if we win. */
  lossesIfWin: number;
  /** Soldiers the defender would likely lose if it wins. */
  defenderLossesIfHold: number;
  /** Soldiers we'd likely lose if beaten, rout included. */
  lossesIfBeaten: number;
  /** Soldiers the defender would likely lose if beaten, rout included. */
  defenderLossesIfBeaten: number;
  /** Whether any of us could flee if beaten; otherwise we'd fight to the death. */
  attackersCanFlee: boolean;
  /** Whether any of the defenders could flee if beaten. */
  defendersCanFlee: boolean;
  /** Whether the defence could withdraw instead of fighting (see withdrawal). */
  defendersMayWithdraw: boolean;
  /** Where the defenders' first army would fall back to if it withdrew, if it could. */
  withdrawTo: TileId | null;
  /** Where the battle would be fought, e.g. "near Vostgrad". */
  place: string;
  /** The battlefield, with who could flee (both sides Steady). */
  field: Battlefield;
  /** Whether winning would take a city. */
  cityAtStake: string | null;
  /**
   * The odds for every pair of stances, if asked for: rows the attackers'
   * stance, columns the defenders', in the order of STANCES. The single odds
   * above are both sides Steady.
   */
  byStance: BattleOdds[][] | null;
}

/** The lowest and highest of a list of win chances, for showing a stance's odds as a range. */
export function oddsRange(chances: readonly number[]): { low: number; high: number } {
  return { low: Math.min(...chances), high: Math.max(...chances) };
}

/**
 * What would happen if the chosen regiments attacked `target` (marching to
 * `via` first): who would fight, each side's strength, the odds, and the
 * likely losses. Changes nothing. Returns null if there's no army to fight
 * there, or the attack isn't allowed.
 */
export function previewBattle(
  ctx: GameContext,
  state: GameState,
  armyId: ArmyId,
  regimentIds: readonly RegimentId[],
  target: TileId,
  via?: TileId,
  options: { stances?: boolean } = {},
): BattlePreview | null {
  const army = state.armies[armyId];
  if (!army) return null;
  if (!canAttack(ctx, state, army.owner, armyId, regimentIds, target, via).ok) return null;

  // Where the regiments would stand after marching up.
  let staged = state;
  let lead = army;
  let fighting = regimentIds;
  if (via && via !== army.tile) {
    staged = moveRegiments(ctx, state, armyId, regimentIds, via);
    lead = armyHolding(staged, regimentIds[0])!;
    fighting = withArmyMarchedInto(lead, regimentIds);
  }

  const defender = armyAt(staged, target);
  if (!defender) return null;

  const sides = battleSides(ctx, staged, lead, fighting, target);
  const attackers = sides.attackers.flatMap((s) => s.regiments);
  const defenders = sides.defenders.flatMap((s) => s.regiments);
  const terrainBonus = TERRAIN[staged.tiles[target].terrain].defenseBonus;
  const city = cityAt(staged, target);
  const cityBonus = city ? cityDefense(city) : 0;
  const field = battlefieldFor(ctx, staged, lead, sides, target);
  const away = field.escapes!;
  const odds = estimateBattle(attackers, defenders, field, staged.rngState);
  const byStance = options.stances
    ? STANCES.map((a) => STANCES.map((d) => estimateBattle(attackers, defenders, { ...field, attackerStance: a, defenderStance: d }, staged.rngState)))
    : null;
  const withdrawn = withdrawal(ctx, { state: staged, armyId: lead.id, regimentIds: [...fighting], target });

  return {
    attackers,
    armies: sides.attackers.length,
    defender,
    defenders,
    defendingArmies: sides.defenders.length,
    terrainBonus,
    cityBonus,
    strength: battleStrength(attackers, defenders, field),
    ...odds,
    attackersCanFlee: away.attackers.some(Boolean),
    defendersCanFlee: away.defenders.some(Boolean),
    defendersMayWithdraw: withdrawn !== null,
    withdrawTo: withdrawn ? Object.values(withdrawn.armies).find((a) => a.withdrew && a.regiments.some((r) => r.id === defenders[0].id))?.tile ?? null : null,
    place: placeName(staged, target),
    field,
    cityAtStake: city && city.owner !== army.owner ? city.name : null,
    byStance,
  };
}
