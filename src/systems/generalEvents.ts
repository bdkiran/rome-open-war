/**
 * The event deck (cards in data/generalEvents.ts): at the end of his owner's
 * turn each general may draw a card, a small story that changes his traits or
 * stats, his faction's gold, or the order of the city he stands in. Rolls come
 * from the game's seed, the turn and his regiment, never from a running
 * sequence, as other events do (systems/events.ts).
 */
import type { GameContext } from "@/core/context.js";
import { mix } from "@/core/rng.js";
import { addLog, armiesOf, cityAt, getFaction, updateFaction, type Army, type FactionId, type GameState, type General, type Regiment } from "@/core/state.js";
import { EVENTS } from "@/data/events.js";
import { GENERAL_EVENTS, type EventCard } from "@/data/generalEvents.js";
import { change, GENERALS, TRAIT_INFO, type GeneralStat } from "@/data/generals.js";
import { isRebels } from "@/data/rebels.js";
import { factionUpkeep } from "@/systems/armies.js";
import { adjusted, ageOf, deedsOf, updateGeneral } from "@/systems/generals.js";

/** Salts for a general's two rolls: whether he draws, and which card. */
const DRAW_SALT = 41;
const PICK_SALT = 42;

/** A seeded roll in [0, 1) for one general this turn. */
function cardRoll(state: GameState, regiment: Regiment, salt: number): number {
  return mix(state.seed, state.turn, Number(regiment.id.replace(/\D/g, "")) || 0, salt) / 4294967296;
}

/** The cards the general in `regiment` (of `army`) can draw now: every need met, not drawn before, and any gold it costs to spare. */
export function cardsFor(state: GameState, army: Army, regiment: Regiment): EventCard[] {
  const general = regiment.general;
  if (!general) return [];
  const city = cityAt(state, army.tile);
  const ownCity = city?.owner === army.owner ? city : undefined;
  const landOwner = state.territory[army.tile]?.owner;
  const deeds = deedsOf(general);
  const age = ageOf(general, state.turn);
  const gold = getFaction(state, army.owner)?.gold ?? 0;
  const upkeep = factionUpkeep(state, army.owner);
  return GENERAL_EVENTS.cards.filter((card) => {
    const n = card.needs;
    if (general.cards?.includes(card.id)) return false;
    if (n.where === "ownCity" && !ownCity) return false;
    if (n.where === "capital" && !ownCity?.isCapital) return false;
    if (n.where === "enemyLand" && (landOwner === undefined || landOwner === army.owner)) return false;
    if (n.temple && !(ownCity && ownCity.buildings.temple > 0)) return false;
    if (n.traits && !n.traits.every((t) => general.traits.includes(t))) return false;
    if (n.notTraits?.some((t) => general.traits.includes(t))) return false;
    if (n.idle !== undefined && deeds.idle < n.idle) return false;
    if (n.away !== undefined && deeds.away < n.away) return false;
    if (n.wins !== undefined && deeds.wins < n.wins) return false;
    if (n.ageUnder !== undefined && age >= n.ageUnder) return false;
    if (n.ageFrom !== undefined && age < n.ageFrom) return false;
    if (n.loyaltyAtMost !== undefined && general.loyalty > n.loyaltyAtMost) return false;
    if (n.loyaltyFrom !== undefined && general.loyalty < n.loyaltyFrom) return false;
    // A cost is paid only while the treasury keeps this turn's upkeep: no card puts a faction in debt.
    if ((card.effect.gold ?? 0) < 0 && gold + card.effect.gold! < upkeep) return false;
    return true;
  });
}

/** Picks one card by weight with a roll in [0, 1). */
export function pickCard(cards: readonly EventCard[], roll: number): EventCard {
  const total = cards.reduce((sum, c) => sum + (c.weight ?? 1), 0);
  let left = roll * total;
  for (const card of cards) {
    left -= card.weight ?? 1;
    if (left < 0) return card;
  }
  return cards[cards.length - 1];
}

/** Runs as a faction ends its turn, from EVENTS.startTurn: each of its generals may draw a card (GENERAL_EVENTS.chance). */
export function drawCards(_ctx: GameContext, state: GameState, factionId: FactionId): GameState {
  if (state.turn < EVENTS.startTurn || isRebels(factionId)) return state;
  let next = state;
  for (const { id, regiments } of armiesOf(state, factionId)) {
    for (const { id: regimentId } of regiments) {
      const army = next.armies[id];
      const regiment = army?.regiments.find((r) => r.id === regimentId);
      if (!regiment?.general || cardRoll(next, regiment, DRAW_SALT) >= GENERAL_EVENTS.chance) continue;
      const cards = cardsFor(next, army, regiment);
      if (cards.length > 0) next = playCard(next, army, regiment, pickCard(cards, cardRoll(next, regiment, PICK_SALT)));
    }
  }
  return next;
}

/** A card's effect on the general in `regiment`, his faction and the city he stands in, told to his faction in one line. */
export function playCard(state: GameState, army: Army, regiment: Regiment, card: EventCard): GameState {
  const general = regiment.general!;
  const { trait, loseTrait, stats, gold, order } = card.effect;
  // His stats move by the card's own change plus whatever a trait gained or lost brings.
  const by: Partial<Record<GeneralStat, number>> = { ...stats };
  const add = (more: Partial<Record<GeneralStat, number>>, sign: number) => {
    for (const [stat, n] of Object.entries(more) as [GeneralStat, number][]) by[stat] = (by[stat] ?? 0) + sign * n;
  };
  if (trait) add(GENERALS.eventTraits[trait], 1);
  if (loseTrait && general.traits.includes(loseTrait)) add(GENERALS.eventTraits[loseTrait], -1);
  let next = updateGeneral(state, regiment.id, (g) => {
    let traits = g.traits;
    if (trait && !traits.includes(trait)) traits = [...traits, trait];
    if (loseTrait) traits = traits.filter((t) => t !== loseTrait);
    const changed: General = { ...adjusted(g, by), traits, cards: [...(g.cards ?? []), card.id] };
    return changed;
  });

  const city = cityAt(next, army.tile);
  const claim = next.territory[army.tile];
  const place = city?.name ?? (claim ? next.cities[claim.cityId]?.name : undefined) ?? "the field";
  const parts: string[] = [];
  if (trait) parts.push(`now ${TRAIT_INFO[trait].name.toLowerCase()}`);
  if (loseTrait) parts.push(`no longer ${TRAIT_INFO[loseTrait].name.toLowerCase()}`);
  const stated = change(by);
  if (stated) parts.push(stated);
  if (gold) {
    next = updateFaction(next, army.owner, (f) => ({ ...f, gold: f.gold + gold }));
    parts.push(`${gold > 0 ? "+" : "−"}${Math.abs(gold)} gold`);
  }
  if (order && city && city.owner === army.owner) {
    next = { ...next, cities: { ...next.cities, [city.id]: { ...city, eventOrder: { points: order, turn: next.turn, label: card.name } } } };
    parts.push(`${order > 0 ? "+" : "−"}${Math.abs(order)} order in ${city.name}`);
  }
  const text = card.text.replace("{general}", general.name).replace("{place}", place);
  return addLog(next, parts.length > 0 ? `${text}: ${parts.join(", ")}.` : `${text}.`, { kind: "general", factions: [army.owner] });
}
