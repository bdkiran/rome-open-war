/** The event deck: generals drawing cards that change their traits, stats, gold and order. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { getFaction, type Army, type GameState, type General, type Regiment } from "@/core/state.js";
import { EVENTS } from "@/data/events.js";
import { GENERAL_EVENTS, type EventCard } from "@/data/generalEvents.js";
import { GENERALS } from "@/data/generals.js";
import { REBELS } from "@/data/rebels.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { regimentSize, UNITS, type UnitType } from "@/data/units.js";
import { factionUpkeep } from "@/systems/armies.js";
import { cardsFor, drawCards, playCard } from "@/systems/generalEvents.js";
import { cityOrder } from "@/systems/order.js";
import { brokenRules } from "./invariants.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const base: GameState = { ...createGame(ctx, map, ROMAN_WORLD), turn: EVENTS.startTurn + 10 };

const regiment = (id: string, unit: UnitType): Regiment => ({ id, unit, tier: 1, soldiers: regimentSize(unit), experience: 0, movementLeft: UNITS[unit].movement, pinned: false });
const deeds = { wins: 0, flights: 0, idle: 0, away: 0, awayWins: 0, passedOver: 0 };
const guard = (id: string, general: Partial<General> = {}): Regiment => ({
  ...regiment(id, "bodyguard"),
  general: { name: "Testus", traits: ["wary"], command: 3, authority: 3, loyalty: 6, born: base.turn, age: 30, deeds, ...general },
});
const romeCities = Object.values(base.cities).filter((c) => c.owner === "rome");
const capital = romeCities.find((c) => c.isCapital)!;
const other = romeCities.find((c) => !c.isCapital)!;
const field = Object.keys(map.tiles).find((t) => map.tiles[t].terrain === "plains" && base.territory[t]?.owner === "rome" && !Object.values(base.cities).some((c) => c.tile === t))!;
const enemyLand = Object.keys(map.tiles).find((t) => base.territory[t] && base.territory[t].owner !== "rome" && !Object.values(base.cities).some((c) => c.tile === t))!;

/** Rome's army "g" on `tile` with one general, alone on the map, and Rome's gold. */
function withGeneral(tile: string, general: Partial<General> = {}, gold = 1000, owner = "rome"): GameState {
  const army: Army = { id: "g", owner, tile, destination: null, regiments: [guard("reg1", general), regiment("reg2", "spearmen")] };
  return { ...base, armies: { g: army }, factions: base.factions.map((f) => (f.id === "rome" ? { ...f, gold } : f)) };
}
const ids = (state: GameState) => cardsFor(state, state.armies.g, state.armies.g.regiments[0]).map((c) => c.id);
const card = (id: string): EventCard => GENERAL_EVENTS.cards.find((c) => c.id === id)!;
const play = (state: GameState, id: string) => playCard(state, state.armies.g, state.armies.g.regiments[0], card(id));
const generalIn = (state: GameState) => state.armies.g.regiments[0].general!;

describe("drawing a card", () => {
  it("comes at about GENERAL_EVENTS.chance a turn, from EVENTS.startTurn, and never to the Rebels", () => {
    const state = withGeneral(field, { traits: ["wary", "veteran", "just", "timid"] });
    let drawn = 0;
    const turns = 600;
    for (let turn = EVENTS.startTurn; turn < EVENTS.startTurn + turns; turn++) {
      const after = drawCards(ctx, { ...state, turn }, "rome");
      if ((generalIn(after).cards ?? []).length > 0) drawn++;
    }
    const rate = drawn / turns;
    assert.ok(Math.abs(rate - GENERAL_EVENTS.chance) < 0.025, `drew on ${(rate * 100).toFixed(1)}% of turns`);
    for (let turn = 1; turn < EVENTS.startTurn; turn++) {
      const early = { ...state, turn };
      assert.equal(drawCards(ctx, early, "rome"), early);
    }
    const rebel = withGeneral(field, {}, 1000, REBELS.id);
    assert.equal(drawCards(ctx, rebel, REBELS.id), rebel);
  });

  it("deals each card to a general at most once", () => {
    const state = withGeneral(field, { traits: ["wary", "veteran"], cards: ["drills"] });
    assert.ok(!ids(state).includes("drills"));
    const after = play(withGeneral(field, { traits: ["wary", "veteran"] }), "drills");
    assert.deepEqual(generalIn(after).cards, ["drills"]);
    assert.ok(!ids(after).includes("drills"));
  });

  it("meets each card's needs: where he is, his traits, his record, his age and Loyalty", () => {
    assert.ok(!ids(withGeneral(field)).includes("sober"), "Sober needs a Drunkard");
    assert.ok(ids(withGeneral(field, { traits: ["wary", "drunkard"] })).includes("sober"));
    assert.ok(!ids(withGeneral(field, { traits: ["wary", "drunkard"] })).includes("brawl"), "a brawl needs his own city");
    assert.ok(ids(withGeneral(other.tile, { traits: ["wary", "drunkard"] })).includes("brawl"));
    assert.ok(!ids(withGeneral(other.tile)).includes("wine"), "wine needs idle turns");
    assert.ok(ids(withGeneral(other.tile, { deeds: { ...deeds, idle: 4 } })).includes("wine"));
    assert.ok(ids(withGeneral(capital.tile)).includes("games"));
    assert.ok(!ids(withGeneral(other.tile)).includes("games"), "games need the capital");
    assert.ok(ids(withGeneral(enemyLand)).includes("looted"));
    assert.ok(!ids(withGeneral(field)).includes("looted"), "looting needs enemy land");
    assert.ok(!ids(withGeneral(enemyLand, { traits: ["wary", "pious"] })).includes("looted"), "the pious don't loot temples");
    assert.ok(ids(withGeneral(field, { age: 50 })).includes("fever"));
    assert.ok(!ids(withGeneral(field, { age: 30 })).includes("fever"));
    assert.ok(ids(withGeneral(other.tile, { loyalty: 5 })).includes("family"));
    assert.ok(!ids(withGeneral(other.tile, { loyalty: 7 })).includes("family"));
  });

  it("takes gold only while the treasury keeps this turn's upkeep", () => {
    const upkeep = factionUpkeep(withGeneral(capital.tile), "rome");
    assert.ok(!ids(withGeneral(capital.tile, {}, upkeep + 99)).includes("games"));
    assert.ok(ids(withGeneral(capital.tile, {}, upkeep + 100)).includes("games"));
  });
});

describe("a card's effect", () => {
  it("gives a trait with its stats once, and taking it away gives them back", () => {
    const state = withGeneral(other.tile, { deeds: { ...deeds, idle: 4 } });
    const drunk = play(state, "wine");
    assert.ok(generalIn(drunk).traits.includes("drunkard"));
    assert.equal(generalIn(drunk).command, 3 + GENERALS.eventTraits.drunkard.command!);
    assert.match(drunk.log.at(-1)!.text, /^Testus takes to wine in .*'s taverns: now drunkard, −1 Command\.$/);
    const sober = play(drunk, "sober");
    assert.ok(!generalIn(sober).traits.includes("drunkard"));
    assert.equal(generalIn(sober).command, 3);
    assert.deepEqual(generalIn(sober).cards, ["wine", "sober"]);
  });

  it("keeps stats within 0 and the cap", () => {
    const low = play(withGeneral(field, { traits: ["wary", "timid"], authority: 0 }), "mocked");
    assert.equal(generalIn(low).authority, 0);
    const high = play(withGeneral(capital.tile, { loyalty: GENERALS.statCap }), "oath");
    assert.equal(generalIn(high).loyalty, GENERALS.statCap);
  });

  it("moves gold, and marks the order of the city he stands in with the card's name, fading", () => {
    const state = withGeneral(capital.tile);
    const after = play(state, "games");
    assert.equal(getFaction(after, "rome")!.gold, 1000 - 100);
    assert.deepEqual(after.cities[capital.id].eventOrder, { points: 5, turn: after.turn, label: "Games" });
    assert.equal(cityOrder(ctx, after, after.cities[capital.id]).event, 5);
    assert.equal(cityOrder(ctx, { ...after, turn: after.turn + EVENTS.harvest.fadeTurns }, after.cities[capital.id]).event, 0);
    assert.match(after.log.at(-1)!.text, /: \+1 Authority, −100 gold, \+5 order in /);
    const spoils = play(withGeneral(enemyLand, { deeds: { ...deeds, wins: 1 } }), "spoils");
    assert.equal(getFaction(spoils, "rome")!.gold, 1000 + 40);
  });
});

describe("the deck", () => {
  it("has unique ids and names, and every card can be drawn by some general", () => {
    assert.equal(new Set(GENERAL_EVENTS.cards.map((c) => c.id)).size, GENERAL_EVENTS.cards.length);
    assert.equal(new Set(GENERAL_EVENTS.cards.map((c) => c.name)).size, GENERAL_EVENTS.cards.length);
    const templeCapital = (s: GameState) => ({ ...s, cities: { ...s.cities, [capital.id]: { ...s.cities[capital.id], buildings: { ...s.cities[capital.id].buildings, temple: 1 } } } });
    for (const c of GENERAL_EVENTS.cards) {
      const n = c.needs;
      const tile = n.where === "enemyLand" ? enemyLand : n.where ? capital.tile : field;
      const loyalty = n.loyaltyFrom ?? n.loyaltyAtMost ?? 6;
      const age = n.ageFrom ?? (n.ageUnder !== undefined ? n.ageUnder - 1 : n.traits?.includes("old") ? GENERALS.oldAge : 30);
      const traits = ["wary", ...(n.traits ?? [])] as General["traits"];
      const wounds = traits.includes("scarred") ? 1 : 0;
      const state = templeCapital(withGeneral(tile, { traits, loyalty, age, wounds, deeds: { ...deeds, idle: n.idle ?? 0, away: n.away ?? 0, wins: n.wins ?? 0 } }));
      assert.ok(ids(state).includes(c.id), `${c.id} can't be drawn`);
      assert.deepEqual(brokenRules(play(state, c.id)), [], c.id);
    }
  });
});
