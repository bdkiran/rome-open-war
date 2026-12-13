/**
 * The event deck: small stories about generals (systems/generalEvents.ts).
 * At the end of his owner's turn, from EVENTS.startTurn, each general draws a
 * card with `chance`; it's picked by weight from the cards he qualifies for,
 * and each card comes to him at most once. Stories chain through traits: one
 * card makes him a Drunkard, another needs a Drunkard. Cards just happen:
 * nothing to answer, nothing blocks a turn. Add a card by adding a line.
 */
import type { EventTrait, GeneralStat, GeneralTrait } from "@/data/generals.js";

/** What a general must be, or where, to draw a card. Every need given must hold. */
export interface CardNeeds {
  /**
   * Where his army stands: `ownCity`, a city of his faction (`temple`: one
   * with a temple); `capital`, his faction's capital; `enemyLand`, land
   * another faction holds.
   */
  where?: "ownCity" | "capital" | "enemyLand";
  temple?: boolean;
  /** Traits he has, every one. */
  traits?: readonly GeneralTrait[];
  /** Traits he hasn't, any of them. */
  notTraits?: readonly GeneralTrait[];
  /** At least so many turns in a row idle in a city of his faction (GeneralDeeds.idle). */
  idle?: number;
  /** At least so many turns in a row outside his faction's land (GeneralDeeds.away). */
  away?: number;
  /** At least so many battles won (GeneralDeeds.wins). */
  wins?: number;
  /** His age: under `ageUnder`, at least `ageFrom`. */
  ageUnder?: number;
  ageFrom?: number;
  /** His Loyalty: at most `loyaltyAtMost`, at least `loyaltyFrom`. */
  loyaltyAtMost?: number;
  loyaltyFrom?: number;
}

/** What a card does. Order goes to the city of his faction his army stands in, fading over EVENTS.harvest.fadeTurns. */
export interface CardEffect {
  /** A trait he gains (its stat change comes with it, once). */
  trait?: EventTrait;
  /** A trait he loses (its stat change is undone). */
  loseTrait?: EventTrait;
  stats?: Partial<Record<GeneralStat, number>>;
  /** Gold to his faction (+) or from it (−): a cost is drawn only while the treasury keeps this turn's upkeep. */
  gold?: number;
  order?: number;
}

export interface EventCard {
  id: string;
  /** Its name, for the city's order tooltip. */
  name: string;
  /** What happened, with {general} and {place} (the city or land he's in) filled in. */
  text: string;
  needs: CardNeeds;
  effect: CardEffect;
  /** Its weight when a card is picked (1 unless given). */
  weight?: number;
}

export const GENERAL_EVENTS = {
  /** Chance a turn that a general draws a card (about one every 20 turns). */
  chance: 0.05,
  cards: [
    { id: "wine", name: "Wine", text: "{general} takes to wine in {place}'s taverns", needs: { where: "ownCity", idle: 4, notTraits: ["drunkard"] }, effect: { trait: "drunkard" } },
    { id: "brawl", name: "Brawl", text: "{general} brawls drunk in {place}'s forum", needs: { where: "ownCity", traits: ["drunkard"] }, effect: { stats: { authority: -1 }, order: -5 } },
    { id: "sober", name: "Sober", text: "{general} swears off wine", needs: { traits: ["drunkard"] }, effect: { loseTrait: "drunkard" } },
    { id: "temple", name: "Sacrifice", text: "{general} sacrifices at {place}'s temple", needs: { where: "ownCity", temple: true, notTraits: ["pious"] }, effect: { trait: "pious" } },
    { id: "omens", name: "Omens", text: "The omens favour {general}", needs: { traits: ["pious"] }, effect: { stats: { loyalty: 1 } } },
    { id: "looted", name: "Looted temple", text: "{general}'s men loot a temple near {place}", needs: { where: "enemyLand", notTraits: ["pious"] }, effect: { gold: 60, stats: { authority: -1 } } },
    { id: "games", name: "Games", text: "{general} gives games in {place}", needs: { where: "capital" }, effect: { gold: -100, stats: { authority: 1 }, order: 5 } },
    { id: "hailed", name: "Hailed", text: "{general}'s soldiers hail him as their own", needs: { away: 3, wins: 2, notTraits: ["popular"] }, effect: { trait: "popular" } },
    { id: "camp-talk", name: "Camp talk", text: "There is talk of power in {general}'s camp", needs: { traits: ["popular"], loyaltyAtMost: 6 }, effect: { stats: { loyalty: -1 } } },
    { id: "crowds", name: "Cheering crowds", text: "Crowds cheer {general} in {place}", needs: { where: "capital", traits: ["popular"] }, effect: { order: 5 } },
    { id: "pay-chest", name: "Pay chest", text: "{general} dips into the pay chest", needs: { away: 2, notTraits: ["corrupt", "just"] }, effect: { trait: "corrupt", gold: -30 } },
    { id: "caught", name: "Caught", text: "{general} is caught with the pay chest", needs: { traits: ["corrupt"] }, effect: { stats: { authority: -1 } } },
    { id: "study", name: "Study", text: "{general} studies the great campaigns in {place}", needs: { where: "ownCity", ageUnder: 30, notTraits: ["learned"] }, effect: { trait: "learned" } },
    { id: "fever", name: "Fever", text: "{general} falls ill with fever", needs: { ageFrom: 45 }, effect: { stats: { command: -1 } } },
    { id: "memoirs", name: "Memoirs", text: "{general} writes his memoirs in {place}", needs: { where: "ownCity", traits: ["old"] }, effect: { stats: { authority: 1 } } },
    { id: "scars", name: "Scars", text: "{general} shows his scars to the crowd in {place}", needs: { where: "capital", traits: ["scarred"] }, effect: { stats: { loyalty: 1 }, order: 5 } },
    { id: "haunted", name: "Haunted", text: "{general} is haunted by the slaughter", needs: { traits: ["butcher"] }, effect: { stats: { command: -1 } } },
    { id: "feared", name: "Feared", text: "{place} fears {general}", needs: { where: "ownCity", traits: ["butcher"] }, effect: { order: 5 } },
    { id: "mercy", name: "Mercy", text: "Envoys praise {general}'s mercy", needs: { traits: ["just"] }, effect: { stats: { authority: 1 } } },
    { id: "mocked", name: "Mocked", text: "{general}'s own men mock him", needs: { traits: ["timid"] }, effect: { stats: { authority: -1 } } },
    { id: "drills", name: "Drills", text: "{general} drills the recruits himself", needs: { traits: ["veteran"] }, effect: { stats: { authority: 1 } } },
    { id: "complaints", name: "Complaints", text: "{general} complains of his treatment", needs: { traits: ["resentful"] }, effect: { stats: { loyalty: -1 } } },
    { id: "statue", name: "Statue", text: "A statue of {general} goes up in {place}", needs: { where: "capital", traits: ["honoured"] }, effect: { stats: { loyalty: 1 }, order: 5 } },
    { id: "marriage", name: "Marriage", text: "{general} marries into a great house", needs: { traits: ["ambitious"], ageUnder: 41 }, effect: { stats: { authority: 1, loyalty: -1 } } },
    { id: "oath", name: "Oath", text: "{general} swears an oath in {place}", needs: { where: "capital", loyaltyFrom: 7 }, effect: { stats: { loyalty: 1 } } },
    { id: "family", name: "Family", text: "{general}'s family pleads with him in {place}", needs: { where: "ownCity", loyaltyAtMost: 6 }, effect: { stats: { loyalty: 1 } } },
    { id: "spoils", name: "Spoils", text: "{general} sends home spoils from {place}", needs: { where: "enemyLand", wins: 1 }, effect: { gold: 40 } },
  ] as readonly EventCard[],
};
