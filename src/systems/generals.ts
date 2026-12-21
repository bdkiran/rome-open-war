import { createRng, mix, type Rng } from "@/core/rng.js";
import { yearsBetween } from "@/core/calendar.js";
import {
  everyArmy,
  allArmiesOf,
  addLog,
  armiesOf,
  getFaction,
  type Army,
  type ArmyId,
  type FactionId,
  type GameState,
  type General,
  type GeneralDeeds,
  type Regiment,
  type RegimentId,
  cityAt,
} from "@/core/state.js";
import { GENERAL_NAMES, GENERAL_TRAITS, GENERALS, TRAIT_INFO, type DeedTrait, type GeneralStat, type GeneralTrait } from "@/data/generals.js";
import type { SettlementChoice } from "@/data/conquest.js";
import { isRebels } from "@/data/rebels.js";
import { ARMY_RULES, UNITS } from "@/data/units.js";
import { involvesPlayer } from "@/systems/chronicle.js";

// A general rides with his army in a bodyguard regiment of his own, so he
// follows it wherever its regiments go, and dies when his bodyguard does. An
// army can hold several, like any other regiment, but only its leader's
// stats and traits count: the best commander, by most Command, then most
// traits, then most experience, then whoever has been in it longest. In a
// battle fought by several armies, the side's leader is its best across them.

/** Whether a regiment is a general's bodyguard. */
export function isGeneral(r: { general?: General }): boolean {
  return r.general !== undefined;
}

/**
 * The bodyguard of the general leading these regiments, if any: the best
 * commander, by most Command, then most traits, then most experience, then
 * the first among them.
 */
export function generalOf<T extends { general?: General; experience?: number }>(regiments: readonly T[]): T | undefined {
  let lead: T | undefined;
  const rank = (r: T) => [r.general!.command, r.general!.traits.length, r.experience ?? 0];
  for (const r of regiments) {
    if (!r.general) continue;
    if (!lead) {
      lead = r;
      continue;
    }
    const [a, b] = [rank(r), rank(lead)];
    const i = a.findIndex((x, j) => x !== b[j]);
    if (i !== -1 && a[i] > b[i]) lead = r;
  }
  return lead;
}

/** The morale a general of this Command adds to every unit on his side's line. */
export function generalMorale(command: number): number {
  return GENERALS.moraleBase + GENERALS.moralePerCommand * command;
}

/** Whether an army has a general. */
export function hasGeneral(army: Army): boolean {
  return army.regiments.some(isGeneral);
}

/** Whether the general leading these regiments, if any, has a trait. */
export function hasTrait(regiments: readonly { general?: General; experience?: number }[], trait: GeneralTrait): boolean {
  return generalOf(regiments)?.general?.traits.includes(trait) ?? false;
}

/** What a side's leading general does for it in battle. With no general, every effect is neutral. */
export interface Leadership {
  /** Multiplies the side's melee blows. */
  meleeDealt: number;
  /** Multiplies the losses it takes when defending. */
  takenWhenDefending: number;
  /** Taken off the walls' share of the defense bonus when it storms a city. */
  wallsCut: number;
  /** Multiplies its losses while fleeing, if beaten. */
  routFactor: number;
  /** Extra experience points for its regiments from a battle that counts. */
  drill: number;
}

/** What the general leading a side (its most senior), if any, does for it. */
export function leadershipOf(side: readonly { general?: General; experience?: number }[]): Leadership {
  const general = generalOf(side)?.general;
  const has = (t: GeneralTrait) => general?.traits.includes(t) ?? false;
  const command = general?.command ?? 0;
  return {
    meleeDealt: 1 + GENERALS.meleePerCommand * command,
    takenWhenDefending: 1 - GENERALS.defencePerCommand * command,
    wallsCut: has("besieger") ? GENERALS.besieger : 0,
    routFactor: has("wary") ? GENERALS.wary : 1,
    drill: Math.floor((general?.authority ?? 0) / GENERALS.authorityPerDrill),
  };
}

/**
 * The order the best general's Authority adds to a city: of the generals in
 * the army standing in it, if it's the city owner's (GENERALS.orderPerAuthority a point).
 */
export function authorityOrder(state: GameState, cityTile: string, owner: FactionId): number {
  const army = Object.values(state.armies).find((a) => a.tile === cityTile);
  if (!army || army.owner !== owner) return 0;
  const best = Math.max(0, ...army.regiments.map((r) => r.general?.authority ?? 0));
  return best * GENERALS.orderPerAuthority;
}

/** A regiment's movement for a fresh turn: its unit's, plus what a Swift general in its army adds. */
export function freshMovement(r: Regiment, swift: boolean): number {
  const base = UNITS[r.unit].movement;
  return swift ? Math.max(base, Math.min(GENERALS.swiftCap, base + GENERALS.swift)) : base;
}

/** How many generals a faction has. */
export function generalCount(state: GameState, factionId: FactionId): number {
  return allArmiesOf(state, factionId).reduce((n, a) => n + a.regiments.filter(isGeneral).length, 0);
}

/** The most generals a faction can have: GENERALS.perCity for each city it holds. */
export function generalCap(state: GameState, factionId: FactionId): number {
  return Object.values(state.cities).filter((c) => c.owner === factionId).length * GENERALS.perCity;
}

/**
 * The chance a win teaches each of the winners' generals a new trait, from
 * `odds`: the beaten side's strength before the battle as a share of the
 * winners' (battleStrength). The harder the fight, the higher the bracket
 * (GENERALS.traitChances); nothing against stragglers under GENERALS.minFoe.
 */
export function traitChanceFor(odds: number): number {
  if (odds < GENERALS.minFoe) return 0;
  return GENERALS.traitChances.find((b) => odds >= b.odds)?.chance ?? 0;
}

/**
 * The chance that a win makes a general for a faction's leading army.
 * GENERALS.grantChance is scaled by the share of the faction's general slots
 * still free, so it's high while it has few generals for its cities. Beating
 * a weaker enemy earns GENERALS.grantFloor of that up to all of it at even
 * odds; winning against the odds climbs from there to a certainty at
 * GENERALS.underdogFullAt. Stragglers under GENERALS.minFoe earn nothing.
 */
export function grantChance(state: GameState, factionId: FactionId, odds: number): number {
  const cap = generalCap(state, factionId);
  const free = cap - generalCount(state, factionId);
  if (cap <= 0 || free <= 0 || odds < GENERALS.minFoe) return 0;
  const base = GENERALS.grantChance * (free / cap);
  if (odds <= 1) return base * (GENERALS.grantFloor + (1 - GENERALS.grantFloor) * odds);
  return base + (1 - base) * Math.min(1, (odds - 1) / (GENERALS.underdogFullAt - 1));
}

/**
 * After a win, the winning side may gain a general and its generals may
 * learn: its leading army, if it has none, gains one with grantChance, and
 * each surviving general of the side learns a new trait with
 * traitChanceFor(odds). `odds` is the beaten side's strength
 * before the battle as a share of the winners'. A full army can't take the
 * general: the winner is told instead. Rolled with the battle's dice.
 */
export function rewardVictors(
  state: GameState,
  rng: Rng,
  leadArmyId: ArmyId,
  winners: readonly Regiment[],
  place: string,
  odds: number,
): GameState {
  if (odds < GENERALS.minFoe) return state;
  const traitChance = traitChanceFor(odds);
  let next = state;
  const alive = new Set(Object.values(state.armies).flatMap((a) => a.regiments.map((r) => r.id)));
  for (const r of winners) {
    if (!r.general || !alive.has(r.id) || GENERAL_TRAITS.every((t) => r.general!.traits.includes(t))) continue;
    if (rng.next() >= traitChance) continue;
    next = learnTrait(next, rng, r.id);
  }

  // A side that lost a general in the battle doesn't raise a new one from it.
  if (winners.some((r) => r.general && !alive.has(r.id))) return next;
  const lead = next.armies[leadArmyId];
  // Rebel armies are leaderless bands: they never raise a general.
  if (!lead || hasGeneral(lead) || isRebels(lead.owner)) return next;
  if (rng.next() >= grantChance(next, lead.owner, odds)) return next;
  if (lead.regiments.length >= ARMY_RULES.maxRegiments) {
    return addLog(next, `A leader stood out ${place}, but the army had no room for a general.`, { kind: "general", factions: [lead.owner] });
  }
  return grantGeneral(next, rng, leadArmyId, place);
}

/** Gives an army a new general, with a full bodyguard, a name from his culture and one rolled trait. */
export function grantGeneral(state: GameState, rng: Rng, armyId: ArmyId, place: string): GameState {
  const army = state.armies[armyId];
  const faction = getFaction(state, army.owner)!;
  const bodyguard = newGeneral(state, rng, army.owner);
  const { name, traits: [trait] } = bodyguard.general!;
  const next: GameState = {
    ...state,
    armies: { ...state.armies, [armyId]: { ...army, regiments: [...army.regiments, bodyguard] } },
    nextRegimentNumber: state.nextRegimentNumber + 1,
  };
  return addLog(next, `${name} (${TRAIT_INFO[trait].name}) rose to lead ${possessive(faction.shortName)} army ${place}.`, {
    kind: "general",
    factions: [army.owner],
    // Every faction raises generals: only the player's are key moments, or they would swamp the chronicle.
    chronicle: involvesPlayer(next, [army.owner]),
  });
}

/**
 * A new general for a faction, as his bodyguard regiment: a full bodyguard,
 * a name from his culture that no living general has (if one is free) and one
 * rolled trait. Its id is the next regiment number; the caller places it and
 * counts it in `nextRegimentNumber`.
 */
export function newGeneral(
  state: GameState,
  rng: Rng,
  owner: FactionId,
  { family = [], ages = GENERALS.newAge }: { family?: readonly string[]; ages?: readonly [number, number] } = {},
): Regiment {
  const faction = getFaction(state, owner)!;
  const taken = new Set(
    everyArmy(state).flatMap((a) => a.regiments.flatMap((r) => (r.general ? [r.general.name] : []))),
  );
  // A family member takes the first family name no living general has; then his culture's.
  const kin = family.find((n) => !taken.has(n));
  const names = GENERAL_NAMES[faction.culture];
  const free = names.filter((n) => !taken.has(n));
  const pool = free.length > 0 ? free : names;
  const name = kin ?? pool[Math.floor(rng.next() * pool.length)];
  const trait = GENERAL_TRAITS[Math.floor(rng.next() * GENERAL_TRAITS.length)];
  const roll = (stat: GeneralStat) => {
    const [low, high] = GENERALS.newStats[stat];
    return low + Math.floor(rng.next() * (high - low + 1));
  };
  const stats = { command: roll("command"), authority: roll("authority"), loyalty: roll("loyalty") };
  const [young, older] = ages;
  const age = young + Math.floor(rng.next() * (older - young + 1));
  return {
    id: `reg${state.nextRegimentNumber}`,
    unit: "bodyguard",
    tier: 1,
    soldiers: GENERALS.bodyguardSize,
    experience: 0,
    movementLeft: 0,
    pinned: false,
    general: { name, traits: [trait], ...stats, born: state.turn, age },
  };
}

/**
 * A hard win teaches a general something, rolled among what he can still
 * gain: a trait he doesn't have, or a point of Command or Authority (below
 * GENERALS.statCap). Command and Authority took the place of the Fierce,
 * Stubborn and Drillmaster traits, so a win teaches as often as before.
 */
function learnTrait(state: GameState, rng: Rng, regimentId: string): GameState {
  for (const army of Object.values(state.armies)) {
    const r = army.regiments.find((x) => x.id === regimentId);
    if (!r?.general) continue;
    const g = r.general;
    const options: (GeneralTrait | "command" | "authority")[] = [
      ...GENERAL_TRAITS.filter((t) => !g.traits.includes(t)),
      ...(g.command < GENERALS.statCap ? ["command" as const] : []),
      ...(g.authority < GENERALS.statCap ? ["authority" as const] : []),
    ];
    if (options.length === 0) return state;
    const pick = options[Math.floor(rng.next() * options.length)];
    const general: General = pick === "command" || pick === "authority" ? { ...g, [pick]: g[pick] + 1 } : { ...g, traits: [...g.traits, pick] };
    const regiments = army.regiments.map((x) => (x.id === regimentId ? { ...x, general } : x));
    const next = { ...state, armies: { ...state.armies, [army.id]: { ...army, regiments } } };
    const text = pick === "command" || pick === "authority"
      ? `${g.name}'s ${pick === "command" ? "Command" : "Authority"} rises to ${general[pick]}.`
      : `${g.name} is now ${TRAIT_INFO[pick].name.toLowerCase()}.`;
    return addLog(next, text, { kind: "general", factions: [army.owner] });
  }
  return state;
}

/** A general's stats changed by `by`, each kept within 0 and GENERALS.statCap. */
export function adjusted(general: General, by: Partial<Record<GeneralStat, number>>): General {
  const clamp = (n: number) => Math.max(0, Math.min(GENERALS.statCap, n));
  return {
    ...general,
    command: clamp(general.command + (by.command ?? 0)),
    authority: clamp(general.authority + (by.authority ?? 0)),
    loyalty: clamp(general.loyalty + (by.loyalty ?? 0)),
  };
}

/**
 * Marks the generals wounded in a battle (`wounded`, the regiments as they
 * fought) whose bodyguard is still alive, and reports each to both sides.
 * Wounds never heal: at GENERALS.hitPoints − 1, the next blow kills him.
 */
export function woundGenerals(state: GameState, wounded: readonly Regiment[], place: string, factions: FactionId[]): GameState {
  let next = state;
  for (const w of wounded) {
    if (!w.general) continue;
    const army = Object.values(next.armies).find((a) => a.regiments.some((r) => r.id === w.id));
    if (!army) continue;
    // His first wound leaves him Scarred: less dash, more presence.
    const wound = (g: General): General => {
      const hurt = { ...g, wounds: (g.wounds ?? 0) + 1 };
      return g.traits.includes("scarred") ? hurt : { ...adjusted(hurt, GENERALS.scarred), traits: [...g.traits, "scarred"] };
    };
    const regiments = army.regiments.map((r) => (r.id === w.id && r.general ? { ...r, general: wound(r.general) } : r));
    next = { ...next, armies: { ...next.armies, [army.id]: { ...army, regiments } } };
    next = addLog(next, `${w.general.name} was wounded ${place}.`, { kind: "battle", factions, chronicle: involvesPlayer(next, factions) });
  }
  return next;
}

/**
 * Reports the generals among `before` (the regiments that fought) whose
 * bodyguard is gone in `after`, to both sides.
 */
export function reportFallen(after: GameState, before: readonly Regiment[], place: string, factions: FactionId[]): GameState {
  const alive = new Set(Object.values(after.armies).flatMap((a) => a.regiments.map((r) => r.id)));
  let next = after;
  for (const r of before) {
    if (!r.general || alive.has(r.id)) continue;
    next = addLog(next, `${r.general.name} fell ${place}.`, { kind: "battle", factions, chronicle: involvesPlayer(next, factions) });
  }
  return next;
}

/**
 * At the start of its owner's turn, every bodyguard standing in its own
 * territory gets GENERALS.bodyguardRefill riders back, free, up to full. One
 * abroad stays as it is, so a general hunted far from home stays worn down.
 */
export function replenishBodyguards(state: GameState, factionId: FactionId): GameState {
  const armies = { ...state.armies };
  let changed = false;
  for (const army of armiesOf(state, factionId)) {
    if (state.territory[army.tile]?.owner !== factionId) continue;
    if (!army.regiments.some((r) => isGeneral(r) && r.soldiers < GENERALS.bodyguardSize)) continue;
    changed = true;
    armies[army.id] = {
      ...army,
      regiments: army.regiments.map((r) =>
        isGeneral(r) ? { ...r, soldiers: Math.min(GENERALS.bodyguardSize, r.soldiers + GENERALS.bodyguardRefill) } : r,
      ),
    };
  }
  return changed ? { ...state, armies } : state;
}

// ---- Traits from deeds, and age ------------------------------------------

/** A general's age on a turn: his age when he rose, a year older every GAME_SETUP.turnsPerYear turns. */
export function ageOf(general: General, turn: number): number {
  return general.age + yearsBetween(general.born, turn);
}

const NO_DEEDS: GeneralDeeds = { wins: 0, flights: 0, idle: 0, away: 0, awayWins: 0, passedOver: 0 };

/** A general's record so far. */
export function deedsOf(general: General): GeneralDeeds {
  return general.deeds ?? NO_DEEDS;
}

/** Changes the general in bodyguard `regimentId` (wherever his army is), or nothing if he's gone. */
export function updateGeneral(state: GameState, regimentId: RegimentId, change: (g: General) => General): GameState {
  for (const army of Object.values(state.armies)) {
    const r = army.regiments.find((x) => x.id === regimentId);
    if (!r?.general) continue;
    const general = change(r.general);
    if (general === r.general) return state;
    const regiments = army.regiments.map((x) => (x.id === regimentId ? { ...x, general } : x));
    return { ...state, armies: { ...state.armies, [army.id]: { ...army, regiments } } };
  }
  return state;
}

/** A seeded roll in [0, 1) for one general and one deed, the same every time for that turn: no dice drawn from the battle. */
function deedRoll(state: GameState, regimentId: RegimentId, salt: number): number {
  return mix(state.seed, state.turn, Number(regimentId.replace(/\D/g, "")) || 0, salt) / 4294967296;
}

/** The general earns a trait he doesn't have (its stats change once), told to his faction. */
function earnTrait(state: GameState, regimentId: RegimentId, trait: DeedTrait | "old", by: Partial<Record<GeneralStat, number>>): GameState {
  let earned: General | null = null;
  const next = updateGeneral(state, regimentId, (g) => {
    if (g.traits.includes(trait)) return g;
    earned = { ...adjusted(g, by), traits: [...g.traits, trait] };
    return earned;
  });
  if (!earned) return next;
  const owner = Object.values(next.armies).find((a) => a.regiments.some((r) => r.id === regimentId))!.owner;
  const g: General = earned;
  return addLog(next, `${g.name} is now ${TRAIT_INFO[trait].name.toLowerCase()}: ${TRAIT_INFO[trait].effect.split(": ").pop()}`, { kind: "general", factions: [owner] });
}

/** Whether a deed's chance comes up (a chance of 1 always does). */
function deedComes(state: GameState, regimentId: RegimentId, deed: DeedTrait, chance: number): boolean {
  return chance >= 1 || deedRoll(state, regimentId, DEED_SALT[deed]) < chance;
}
const DEED_SALT: Record<DeedTrait, number> = { renowned: 1, veteran: 2, timid: 3, butcher: 4, just: 5, idle: 6, ambitious: 7, honoured: 8, resentful: 9 };

/** A deed done: its trait comes with its chance (GENERALS.deeds), and his stats change once. */
export function earnDeed(state: GameState, regimentId: RegimentId, deed: DeedTrait): GameState {
  const { chance, change } = GENERALS.deeds[deed];
  return deedComes(state, regimentId, deed, chance) ? earnTrait(state, regimentId, deed, change) : state;
}

/**
 * After a battle: every general in it is no longer idle; the winners' count a
 * win (Veteran at GENERALS.deeds.veteran.wins, Renowned after a win against
 * the odds), and the losers' a flight if their army fled (Timid at
 * GENERALS.deeds.timid.flights). `odds` is the beaten side's strength as a
 * share of the winners'.
 */
export function noteBattle(state: GameState, winners: readonly Regiment[], losers: readonly Regiment[], fled: boolean, odds: number): GameState {
  const { renowned, veteran, timid } = GENERALS.deeds;
  let next = state;
  for (const r of winners) {
    if (!r.general) continue;
    next = updateGeneral(next, r.id, (g) => {
      const d = deedsOf(g);
      return { ...g, deeds: { ...d, idle: 0, wins: d.wins + 1, awayWins: d.awayWins + 1 } };
    });
    const g = generalById(next, r.id);
    if (!g) continue;
    if (deedsOf(g).wins >= veteran.wins && deedComes(next, r.id, "veteran", veteran.chance)) next = earnTrait(next, r.id, "veteran", veteran.change);
    if (odds >= renowned.atOdds && deedComes(next, r.id, "renowned", renowned.chance)) next = earnTrait(next, r.id, "renowned", renowned.change);
  }
  for (const r of losers) {
    if (!r.general) continue;
    next = updateGeneral(next, r.id, (g) => {
      const d = deedsOf(g);
      return { ...g, deeds: { ...d, idle: 0, flights: d.flights + (fled ? 1 : 0) } };
    });
    const g = generalById(next, r.id);
    if (fled && g && deedsOf(g).flights >= timid.flights && deedComes(next, r.id, "timid", timid.chance)) next = earnTrait(next, r.id, "timid", timid.change);
  }
  return next;
}

/** Armies that withdrew from an attack: each general with them counts a flight (Timid at GENERALS.deeds.timid.flights). */
export function noteWithdrawal(state: GameState, regimentIds: readonly RegimentId[]): GameState {
  const { timid } = GENERALS.deeds;
  let next = state;
  for (const id of regimentIds) {
    if (!generalById(next, id)) continue;
    next = updateGeneral(next, id, (g) => ({ ...g, deeds: { ...deedsOf(g), idle: 0, flights: deedsOf(g).flights + 1 } }));
    const g = generalById(next, id)!;
    if (deedsOf(g).flights >= timid.flights && deedComes(next, id, "timid", timid.chance)) next = earnTrait(next, id, "timid", timid.change);
  }
  return next;
}

/** A captured city's fate, for the generals of the conqueror's army standing in it: Butcher (enslaved or exterminated) or Just (occupied). */
export function noteFate(state: GameState, cityTile: string, conqueror: FactionId, choice: SettlementChoice): GameState {
  const army = Object.values(state.armies).find((a) => a.tile === cityTile && a.owner === conqueror);
  if (!army) return state;
  const deed: DeedTrait = choice === "occupy" ? "just" : "butcher";
  const { chance, change } = GENERALS.deeds[deed];
  let next = state;
  for (const r of army.regiments) {
    if (r.general && deedComes(next, r.id, deed, chance)) next = earnTrait(next, r.id, deed, change);
  }
  return next;
}

/**
 * At the start of its owner's turn, for each of its generals: idle in a city
 * of his faction (Idle after GENERALS.deeds.idle.turns), or away outside its
 * land (Ambitious after GENERALS.deeds.ambitious.turns with its wins), and
 * under a younger leader (Resentful after GENERALS.deeds.resentful.turns); at
 * GENERALS.oldAge he's Old, and each turn from then he may die of old age,
 * his bodyguard with him. Generals at sea are left alone.
 */
export function turnDeeds(state: GameState, factionId: FactionId): GameState {
  const { idle, ambitious, resentful } = GENERALS.deeds;
  let next = state;
  for (const army of armiesOf(state, factionId)) {
    const inCity = cityAt(state, army.tile)?.owner === factionId;
    const home = state.territory[army.tile]?.owner === factionId;
    const leader = generalOf(army.regiments)?.general;
    for (const r of army.regiments) {
      if (!r.general) continue;
      // Passed over: he serves in an army a younger man leads.
      const under = leader !== undefined && leader !== r.general && ageOf(leader, state.turn) < ageOf(r.general, state.turn);
      next = updateGeneral(next, r.id, (g) => {
        const d = deedsOf(g);
        return {
          ...g,
          deeds: { ...d, idle: inCity ? d.idle + 1 : 0, away: home ? 0 : d.away + 1, awayWins: home ? 0 : d.awayWins, passedOver: under ? d.passedOver + 1 : 0 },
        };
      });
      const g = generalById(next, r.id)!;
      const d = deedsOf(g);
      if (d.idle >= idle.turns && deedComes(next, r.id, "idle", idle.chance)) next = earnTrait(next, r.id, "idle", idle.change);
      if (d.away >= ambitious.turns && d.awayWins >= ambitious.wins && deedComes(next, r.id, "ambitious", ambitious.chance)) next = earnTrait(next, r.id, "ambitious", ambitious.change);
      if (d.passedOver >= resentful.turns) next = earnDeed(next, r.id, "resentful");
      next = ageGeneral(next, r.id);
    }
  }
  return familyComesOfAge(next, factionId);
}

/**
 * At the start of a faction's turn, while it has a general's place free and a
 * capital, a young man of its family may come of age as a general
 * (GENERALS.family): he joins the army in its capital, or forms one there.
 * If that army is full, he goes to its largest city with room; with none,
 * no one comes. He takes the first free name of its family (Faction.family),
 * then one of its culture's. Rebels have no family.
 */
export function familyComesOfAge(state: GameState, factionId: FactionId): GameState {
  const index = state.factions.findIndex((f) => f.id === factionId);
  const faction = state.factions[index];
  if (!faction || isRebels(factionId)) return state;
  const capital = Object.values(state.cities).find((c) => c.owner === factionId && c.isCapital);
  if (!capital || generalCount(state, factionId) >= generalCap(state, factionId)) return state;
  const rng = createRng(mix(state.seed, state.turn, index, FAMILY_SALT));
  if (rng.next() >= GENERALS.family.chance) return state;
  const armyOn = (tile: string) => Object.values(state.armies).find((a) => a.tile === tile);
  const cities = Object.values(state.cities)
    .filter((c) => c.owner === factionId && c.id !== capital.id)
    .sort((a, b) => b.population - a.population || a.id.localeCompare(b.id));
  const city = [capital, ...cities].find((c) => {
    const army = armyOn(c.tile);
    return !army || (army.owner === factionId && army.regiments.length < ARMY_RULES.maxRegiments);
  });
  if (!city) return state;
  const bodyguard = newGeneral(state, rng, factionId, { family: faction.family?.members, ages: GENERALS.family.age });
  const army = armyOn(city.tile);
  let next: GameState = { ...state, nextRegimentNumber: state.nextRegimentNumber + 1 };
  if (army) {
    next = { ...next, armies: { ...next.armies, [army.id]: { ...army, regiments: [...army.regiments, bodyguard] } } };
  } else {
    const id = `army${next.nextArmyNumber}`;
    next = { ...next, armies: { ...next.armies, [id]: { id, owner: factionId, tile: city.tile, regiments: [bodyguard], destination: null } }, nextArmyNumber: next.nextArmyNumber + 1 };
  }
  const g = bodyguard.general!;
  const kin = faction.family?.members.includes(g.name) ? `, ${faction.family.kin},` : "";
  return addLog(next, `${g.name}${kin} comes of age at ${g.age} and joins ${possessive(faction.shortName)} army at ${city.name} (${TRAIT_INFO[g.traits[0]].name}).`, {
    kind: "general",
    factions: [factionId],
    chronicle: involvesPlayer(next, [factionId]),
  });
}
const FAMILY_SALT = 77;

/** The chance a general of this age dies of old age this turn (0 under GENERALS.oldAge). */
export function oldAgeDeathChance(age: number): number {
  if (age < GENERALS.oldAge) return 0;
  return Math.min(1, GENERALS.oldAgeDeath.base + GENERALS.oldAgeDeath.perYear * (age - GENERALS.oldAge));
}

/** Old at GENERALS.oldAge; from then, his yearly roll against dying of old age. His bodyguard goes with him. */
function ageGeneral(state: GameState, regimentId: RegimentId): GameState {
  const g = generalById(state, regimentId);
  if (!g) return state;
  const age = ageOf(g, state.turn);
  if (age < GENERALS.oldAge) return state;
  let next = earnTrait(state, regimentId, "old", GENERALS.old);
  if (deedRoll(next, regimentId, 99) >= oldAgeDeathChance(age)) return next;
  const army = Object.values(next.armies).find((a) => a.regiments.some((r) => r.id === regimentId))!;
  const regiments = army.regiments.filter((r) => r.id !== regimentId);
  const armies = { ...next.armies };
  if (regiments.length > 0) armies[army.id] = { ...army, regiments };
  else delete armies[army.id];
  next = { ...next, armies };
  const faction = getFaction(next, army.owner)!;
  return addLog(next, `${g.name}, ${possessive(faction.shortName)} general, died of old age at ${age}.`, {
    kind: "general",
    factions: [army.owner],
    chronicle: involvesPlayer(next, [army.owner]),
  });
}

/** The general in bodyguard `regimentId`, if he's alive and with an army. */
function generalById(state: GameState, regimentId: RegimentId): General | undefined {
  for (const army of Object.values(state.armies)) {
    const r = army.regiments.find((x) => x.id === regimentId);
    if (r?.general) return r.general;
  }
  return undefined;
}

/** "Rome's", but "Seleucids'". */
function possessive(name: string): string {
  return name.endsWith("s") ? `${name}'` : `${name}'s`;
}
