/**
 * Generals' loyalty: triumphs that honour them, and rebellions when it runs
 * low. Both happen at the end of a faction's turn (systems/turn.ts). Being
 * passed over (Resentful) is counted with the other deeds at the start of a
 * turn (systems/generals.ts, turnDeeds).
 */
import type { GameContext } from "@/core/context.js";
import { mix } from "@/core/rng.js";
import { addLog, cityAt, getFaction, updateFaction, type Army, type FactionId, type GameState, type General, type Regiment } from "@/core/state.js";
import { GENERALS } from "@/data/generals.js";
import { REBELS, isRebels } from "@/data/rebels.js";
import { involvesPlayer } from "@/systems/chronicle.js";
import { captureCity, eliminateIfDefeated } from "@/systems/cities.js";
import { earnDeed, generalOf } from "@/systems/generals.js";

/** Whether a general may rebel: his Loyalty is under GENERALS.rebellion.disloyalAt. */
export function isDisloyal(general: General): boolean {
  return general.loyalty < GENERALS.rebellion.disloyalAt;
}

/**
 * A disloyal general's chance a turn of taking his army over to the Rebels:
 * GENERALS.rebellion.perPoint for each point of Loyalty under disloyalAt,
 * raised by perAuthority for each point of his Authority and by 1/farTiles
 * for each tile between his army and his capital. 0 when he's loyal.
 */
export function rebellionChance(general: General, tilesFromCapital: number): number {
  const { disloyalAt, perPoint, perAuthority, farTiles } = GENERALS.rebellion;
  if (!isDisloyal(general)) return 0;
  const chance = perPoint * (disloyalAt - general.loyalty) * (1 + perAuthority * general.authority) * (1 + tilesFromCapital / farTiles);
  return Math.min(1, chance);
}

/** The order every city of a faction gains from its last triumph: GENERALS.triumph.order, fading over fadeTurns. */
export function triumphOrder(state: GameState, factionId: FactionId): number {
  const since = getFaction(state, factionId)?.triumphOn;
  if (since === undefined) return 0;
  const { order, fadeTurns } = GENERALS.triumph;
  const left = Math.max(0, 1 - (state.turn - since) / fadeTurns);
  return order * left;
}

/** Whether a general has earned a triumph: a win, GENERALS.triumph.minTraits traits, and none held yet. */
export function earnedTriumph(general: General): boolean {
  return (general.deeds?.wins ?? 0) > 0 && general.traits.length >= GENERALS.triumph.minTraits && !general.traits.includes("honoured");
}

/**
 * At the end of a faction's turn, every general of it in an army in its
 * capital who has earned a triumph holds one: he's Honoured (more Loyalty),
 * and every city of the faction gains order, fading (triumphOrder).
 */
export function holdTriumphs(state: GameState, factionId: FactionId): GameState {
  const capital = Object.values(state.cities).find((c) => c.owner === factionId && c.isCapital);
  if (!capital || isRebels(factionId)) return state;
  const army = Object.values(state.armies).find((a) => a.tile === capital.tile && a.owner === factionId);
  if (!army) return state;
  let next = state;
  for (const r of army.regiments) {
    if (!r.general || !earnedTriumph(r.general)) continue;
    next = updateFaction(next, factionId, (f) => ({ ...f, triumphOn: next.turn }));
    next = addLog(next, `${r.general.name} holds a triumph in ${capital.name}: every city's order +${GENERALS.triumph.order}, fading over ${GENERALS.triumph.fadeTurns} turns.`, {
      kind: "city",
      factions: [factionId],
      chronicle: involvesPlayer(next, [factionId]),
    });
    next = earnDeed(next, r.id, "honoured");
  }
  return next;
}

/**
 * At the end of a faction's turn, each disloyal general leading one of its
 * armies (aboard a fleet, he can't) may rebel, at rebellionChance: his army
 * goes over to the Rebels where it stands, and the city it's in with it if
 * it's the faction's. The faction may fall if that was its last city.
 */
export function rebellions(ctx: GameContext, state: GameState, factionId: FactionId): GameState {
  if (isRebels(factionId)) return state;
  const capital = Object.values(state.cities).find((c) => c.owner === factionId && c.isCapital);
  let next = state;
  for (const army of Object.values(state.armies).filter((a) => a.owner === factionId)) {
    const leader = generalOf(army.regiments);
    if (!leader?.general || !isDisloyal(leader.general)) continue;
    const tiles = capital ? ctx.topology.distance(army.tile, capital.tile) : 0;
    const roll = mix(next.seed, next.turn, Number(leader.id.replace(/\D/g, "")) || 0, REBELLION_SALT) / 4294967296;
    if (roll >= rebellionChance(leader.general, tiles)) continue;
    next = rebel(next, army, leader as Regiment & { general: General });
  }
  return eliminateIfDefeated(next, factionId);
}
const REBELLION_SALT = 31;

/** The army goes over to the Rebels, and the city it stands in if it's its owner's. */
function rebel(state: GameState, army: Army, leader: Regiment & { general: General }): GameState {
  const owner = getFaction(state, army.owner)!;
  const city = cityAt(state, army.tile);
  const turned: Army = { ...army, owner: REBELS.id, destination: null, rebelled: true, regiments: army.regiments.map((r) => ({ ...r, movementLeft: 0 })) };
  let next: GameState = { ...state, armies: { ...state.armies, [army.id]: turned } };
  const takesCity = city?.owner === army.owner;
  if (takesCity) next = captureCity(next, city.id, REBELS.id);
  const regiments = army.regiments.length;
  return addLog(
    next,
    `${leader.general.name} rebels against ${owner.shortName}: his army of ${regiments} regiment${regiments === 1 ? "" : "s"}${takesCity ? ` and ${city.name}` : ""} declare for no one.`,
    { kind: "war", factions: [army.owner], major: true, chronicle: true },
  );
}
