/** Public order: what makes it up, what Unrest costs, the riot count, riots, revolts, and a fallen capital passing on. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { armyAt, citiesOf, type City, type GameState, type Regiment } from "@/core/state.js";
import { ORDER, orderBand } from "@/data/order.js";
import { REBELS } from "@/data/rebels.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { regimentSize } from "@/data/units.js";
import { captureCity, cityStats } from "@/systems/cities.js";
import { canTrain } from "@/systems/recruitment.js";
import { rebelRegiments } from "@/systems/rebels.js";
import { brokenRules } from "./invariants.js";
import {
  cityOrder,
  conquestMalus,
  cowedBonus,
  distanceMalus,
  garrisonOrder,
  processOrder,
  revolt,
  riot,
  soldiersForOrder,
  unrestThreat,
} from "@/systems/order.js";

function newGame(): { ctx: GameContext; state: GameState } {
  const map = ROMAN_WORLD.mapEngine.createMap();
  const ctx: GameContext = { topology: map.topology };
  return { ctx, state: createGame(ctx, map, ROMAN_WORLD) };
}

const byName = (state: GameState, name: string): City => Object.values(state.cities).find((c) => c.name === name)!;

function withCity(state: GameState, city: City, change: Partial<City>): GameState {
  return { ...state, cities: { ...state.cities, [city.id]: { ...state.cities[city.id], ...change } } };
}

/** The state with no army in a city. */
function emptied(state: GameState, city: City): GameState {
  const army = armyAt(state, city.tile);
  if (!army) return state;
  const armies = { ...state.armies };
  delete armies[army.id];
  return { ...state, armies };
}

/** The state with a garrison of so many militia regiments in a city, for its owner, and any generals' bodyguards. */
function garrisoned(state: GameState, city: City, regiments: number, generals = 0): GameState {
  const cleared = emptied(state, city);
  const regiment = (i: number, unit: "militia" | "bodyguard"): Regiment => ({
    id: `test-${city.id}-${i}`,
    unit,
    tier: 1,
    soldiers: unit === "militia" ? regimentSize("militia") : 60,
    experience: 0,
    movementLeft: 0,
    pinned: false,
    ...(unit === "bodyguard" ? { general: { name: `General ${i}`, traits: ["fierce"] } } : {}),
  });
  const regs = [
    ...Array.from({ length: regiments }, (_, i) => regiment(i, "militia")),
    ...Array.from({ length: generals }, (_, i) => regiment(regiments + i, "bodyguard")),
  ];
  const army = { id: `test-${city.id}`, owner: city.owner, tile: city.tile, destination: null, regiments: regs };
  return { ...cleared, armies: { ...cleared.armies, [army.id]: army } };
}

/** Capua just conquered, on high taxes, with no garrison: in Unrest. */
function unrestCapua(): { ctx: GameContext; state: GameState; capua: City } {
  const { ctx, state: start } = newGame();
  const capua = byName(start, "Capua");
  const state = withCity(emptied(start, capua), capua, { taxRate: "high", conqueredOn: start.turn, formerOwner: "samnites" });
  return { ctx, state, capua: state.cities[capua.id] };
}

const soldiersIn = (state: GameState, city: City) => armyAt(state, city.tile)?.regiments.reduce((n, r) => n + r.soldiers, 0) ?? 0;

describe("a city's order", () => {
  it("is the sum of its causes, and every city starts with no unrest", () => {
    const { ctx, state } = newGame();
    for (const city of Object.values(state.cities)) {
      assert.equal(city.unrestTurns, 0);
      assert.equal(city.cowedOn, null);
    }
    const roma = byName(state, "Roma");
    const t = cityOrder(ctx, state, roma, { soldiers: 0 });
    assert.equal(t.capital, ORDER.capital);
    assert.equal(t.distance, 0, "the capital pays no distance");
    assert.equal(t.conquered, 0);
    assert.equal(t.cowed, 0);
    assert.equal(t.total, Math.round(Math.min(100, t.base + t.taxes + t.capital + t.garrison)));
    const high = cityOrder(ctx, state, roma, { taxRate: "high", soldiers: 0 });
    assert.equal(t.total - high.total, -ORDER.taxes.high, "high taxes lower it");
  });

  it("changes the moment its causes do", () => {
    const { ctx, state: start } = newGame();
    const capua = byName(start, "Capua");
    const state = emptied(start, capua);
    const before = cityOrder(ctx, state, capua).total;
    const taxed = withCity(state, capua, { taxRate: "high" });
    assert.equal(cityOrder(ctx, taxed, taxed.cities[capua.id]).total, Math.max(0, before + ORDER.taxes.high));
  });

  it("counts a garrison against the city's size, and shows its share", () => {
    assert.equal(garrisonOrder(100, 10_000), ORDER.garrisonPerPercent, "1% under arms");
    assert.equal(garrisonOrder(100, 20_000), ORDER.garrisonPerPercent / 2, "the same soldiers count half in a city twice the size");
    assert.equal(garrisonOrder(0, 10_000), 0);
    const { ctx, state: start } = newGame();
    const capua = byName(start, "Capua");
    const state = withCity(garrisoned(start, capua, 2), capua, { population: 10_000 });
    const t = cityOrder(ctx, state, state.cities[capua.id]);
    assert.equal(t.soldiers, 2 * regimentSize("militia"));
    assert.equal(t.soldierShare, t.soldiers / 10_000);
  });

  it("works out the soldiers a city needs for an order", () => {
    const { ctx, state: start } = newGame();
    const capua = byName(start, "Capua");
    const state = withCity(start, capua, { population: 10_000, conqueredOn: start.turn, formerOwner: "samnites" });
    const city = state.cities[capua.id];
    const soldiers = soldiersForOrder(ctx, state, city, ORDER.bands.content);
    assert.ok(soldiers > 0);
    assert.ok(cityOrder(ctx, state, city, { soldiers }).total >= ORDER.bands.content);
    assert.ok(cityOrder(ctx, state, city, { soldiers: soldiers - 40 }).total < ORDER.bands.content);
  });

  it("charges for distance from the capital beyond the free radius", () => {
    const { free, tilesPerPoint, max } = ORDER.distance;
    assert.equal(distanceMalus(free), 0);
    assert.equal(distanceMalus(free + tilesPerPoint), -1);
    assert.equal(distanceMalus(free + 100 * tilesPerPoint), max);
  });

  it("fades a conquest's malus and a put-down revolt's bonus evenly", () => {
    const { state } = newGame();
    const city = { ...byName(state, "Capua"), conqueredOn: 10, formerOwner: "samnites", cowedOn: 10 };
    const fade = ORDER.conquestFadeTurns;
    assert.equal(conquestMalus({ ...state, turn: 10 }, city), ORDER.conquered);
    assert.equal(conquestMalus({ ...state, turn: 10 + fade / 2 }, city), ORDER.conquered / 2);
    assert.equal(conquestMalus({ ...state, turn: 10 + fade }, city), 0);
    assert.equal(conquestMalus({ ...state, turn: 10 + 3 * fade }, city), 0);
    const cowed = ORDER.cowed;
    assert.equal(cowedBonus({ ...state, turn: 10 }, city), cowed.points);
    assert.equal(cowedBonus({ ...state, turn: 10 + cowed.fadeTurns / 2 }, city), cowed.points / 2);
    assert.equal(cowedBonus({ ...state, turn: 10 + cowed.fadeTurns }, city), 0);
  });

  it("puts a city with no trouble in the Content band", () => {
    assert.equal(orderBand(ORDER.base), "content");
    assert.equal(orderBand(ORDER.bands.content - 1), "uneasy");
    assert.equal(orderBand(ORDER.bands.unrest), "uneasy");
    assert.equal(orderBand(ORDER.bands.unrest - 1), "unrest");
  });
});

describe("what low order costs", () => {
  it("Uneasy costs no more than its multipliers say, and Unrest halves gold, stops growth and stops training in Unrest", () => {
    const { ctx, state: start } = newGame();
    const capua = byName(start, "Capua");
    const base = withCity(emptied(start, capua), capua, { formerOwner: "samnites" });
    const content = base.cities[capua.id];
    const uneasy = { ...content, conqueredOn: start.turn };
    const unrest = { ...content, conqueredOn: start.turn, besiegedBy: "samnites" };
    assert.equal(orderBand(cityOrder(ctx, base, content).total), "content");
    assert.equal(orderBand(cityOrder(ctx, base, uneasy).total), "uneasy");
    assert.equal(orderBand(cityOrder(ctx, base, unrest).total), "unrest");

    const c = cityStats(ctx, base, content);
    const u = cityStats(ctx, base, uneasy);
    const x = cityStats(ctx, base, unrest);
    assert.equal(u.income.order, ORDER.uneasy.gold);
    assert.ok(u.gold <= c.gold && u.gold > x.gold, "Uneasy costs no more gold than Content, less than Unrest");
    assert.ok(Math.abs(u.growthRate - c.growthRate * ORDER.uneasy.growth) < 1e-9, "Uneasy growth as set");
    assert.equal(x.income.order, ORDER.unrest.gold);
    assert.ok(x.gold < c.gold);
    assert.equal(x.growthRate, 0, "no growth in unrest");

    const rich = { ...base, factions: base.factions.map((f) => (f.id === "rome" ? { ...f, gold: 10_000 } : f)) };
    assert.ok(canTrain(ctx, withCity(rich, capua, { conqueredOn: start.turn }), "rome", capua.id, "militia").ok, "an uneasy city still trains");
    assert.ok(!canTrain(ctx, withCity(rich, capua, { conqueredOn: start.turn, taxRate: "high" }), "rome", capua.id, "militia").ok, "a city in unrest doesn't");
  });
});

describe("the riot count", () => {
  it("warns at the first end of turn in Unrest, riots at the second and revolts at the third", () => {
    const { ctx, state, capua } = unrestCapua();
    assert.ok(cityOrder(ctx, state, capua).total < ORDER.bands.unrest);
    assert.equal(unrestThreat(ctx, state, capua), null, "not warned yet");

    const first = processOrder(ctx, state, "rome");
    assert.equal(first.cities[capua.id].unrestTurns, 1);
    assert.ok(first.log.some((e) => e.text === "Capua will riot next turn."));
    assert.equal(unrestThreat(ctx, first, first.cities[capua.id]), "riot");

    const second = processOrder(ctx, first, "rome");
    const rioted = second.cities[capua.id];
    assert.equal(rioted.unrestTurns, 2);
    assert.equal(rioted.owner, "rome", "a riot doesn't take the city");
    assert.equal(rioted.population, capua.population - Math.round(capua.population * ORDER.riot.people));
    assert.ok(second.log.some((e) => e.text.startsWith("Capua is rioting: it revolts next turn.")));
    assert.equal(unrestThreat(ctx, second, rioted), "revolt");
    assert.deepEqual(brokenRules(second), []);

    const third = processOrder(ctx, second, "rome");
    assert.equal(third.cities[capua.id].owner, REBELS.id, "with no garrison the rebels take it");
    assert.ok(third.log.some((e) => e.text.includes("revolted against")));
    assert.deepEqual(brokenRules(third), []);
  });

  it("starts over when a city ends its turn at or above the line", () => {
    const { ctx, state, capua } = unrestCapua();
    const warned = processOrder(ctx, state, "rome");
    const calmed = withCity(warned, capua, { taxRate: "low" });
    assert.ok(cityOrder(ctx, calmed, calmed.cities[capua.id]).total >= ORDER.bands.unrest);
    assert.equal(unrestThreat(ctx, calmed, calmed.cities[capua.id]), null, "no warning once it's out of Unrest");
    assert.equal(processOrder(ctx, calmed, "rome").cities[capua.id].unrestTurns, 0);
  });
});

describe("a riot", () => {
  it("kills people and garrison soldiers, and can kill a general", () => {
    const { state: start } = newGame();
    const capua = byName(start, "Capua");
    const state = withCity(garrisoned(start, capua, 2, 1), capua, { population: 40_000 });
    let fell = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const before = { ...state, rngState: seed };
      const after = riot(before, before.cities[capua.id]);
      assert.equal(after.cities[capua.id].population, 40_000 - 40_000 * ORDER.riot.people);
      const army = armyAt(after, capua.tile)!;
      for (const r of army.regiments.filter((r) => !r.general)) {
        assert.equal(r.soldiers, regimentSize("militia") - Math.round(regimentSize("militia") * ORDER.riot.soldiers));
      }
      if (!army.regiments.some((r) => r.general)) {
        fell++;
        assert.ok(after.log.some((e) => e.text === "General 2 fell in the riot at Capua."));
      }
      assert.ok(soldiersIn(after, capua) < soldiersIn(state, capua));
      assert.deepEqual(brokenRules(after), []);
    }
    assert.ok(fell > 0 && fell < 40, `the general fell in ${fell} of 40 riots`);
  });
});

describe("a revolt", () => {
  it("in an empty city hands it to the rebels, even with a former owner standing", () => {
    const { state: start } = newGame();
    const capua = byName(start, "Capua");
    const state = withCity(emptied(start, capua), capua, { unrestTurns: 2, population: 9_000, conqueredOn: start.turn, formerOwner: "samnites" });
    const after = revolt(state, state.cities[capua.id]);
    const city = after.cities[capua.id];
    assert.equal(city.owner, REBELS.id);
    assert.equal(city.unsettled, false, "no fate to choose");
    assert.equal(city.unrestTurns, 0);
    assert.equal(city.formerOwner, "rome", "it remembers whom it revolted from");
    assert.equal(city.conqueredOn, start.turn, "the revolt turn, for raising militia");
    const garrison = armyAt(after, capua.tile);
    assert.equal(garrison?.owner, REBELS.id);
    assert.equal(garrison?.regiments.length, rebelRegiments(9_000), "every rebel holds the city");
    assert.deepEqual(brokenRules(after), []);
  });

  it("put down by a strong garrison cows the city, and the rebels who fell are gone", () => {
    const { ctx, state: start } = newGame();
    const capua = byName(start, "Capua");
    const state = withCity(garrisoned(start, capua, 8), capua, { unrestTurns: 2, population: 20_000, conqueredOn: start.turn, formerOwner: "samnites" });
    const after = revolt(state, state.cities[capua.id]);
    const city = after.cities[capua.id];
    assert.equal(city.owner, "rome");
    assert.equal(city.unrestTurns, 0, "the count starts over");
    assert.equal(city.cowedOn, start.turn);
    assert.equal(cityOrder(ctx, after, city).cowed, ORDER.cowed.points);
    assert.ok(city.population < 20_000, "the fallen rebels came out of the people");
    assert.equal(armyAt(after, capua.tile)?.owner, "rome");
    assert.deepEqual(brokenRules(after), []);
  });

  it("by a garrison that loses destroys it, and the surviving rebels hold the city", () => {
    const { state: start } = newGame();
    const capua = byName(start, "Capua");
    const state = withCity(garrisoned(start, capua, 1), capua, { unrestTurns: 2, population: 20_000, conqueredOn: start.turn, formerOwner: "samnites" });
    const after = revolt(state, state.cities[capua.id]);
    assert.equal(after.cities[capua.id].owner, REBELS.id);
    const garrison = armyAt(after, capua.tile);
    assert.equal(garrison?.owner, REBELS.id, "one regiment can't hold against five");
    const soldiers = garrison!.regiments.reduce((n, r) => n + r.soldiers, 0);
    assert.ok(soldiers < 5 * regimentSize("militia"), "the rebels' losses stay lost");
    assert.deepEqual(brokenRules(after), []);
  });
});

describe("a captured city", () => {
  it("has its causes from the turn it's taken, the conquest malus among them", () => {
    const { ctx, state: start } = newGame();
    const capua = byName(start, "Capua");
    const state = withCity(start, capua, { unrestTurns: 1, cowedOn: start.turn });
    const after = captureCity(state, capua.id, "samnites");
    const city = after.cities[capua.id];
    assert.equal(city.unrestTurns, 0);
    assert.equal(city.cowedOn, null);
    assert.equal(cityOrder(ctx, after, city).conquered, ORDER.conquered);
  });
});

describe("a fallen capital", () => {
  it("passes to the faction's largest remaining city", () => {
    const { state: start } = newGame();
    const roma = byName(start, "Roma");
    const others = citiesOf(start, "rome").filter((c) => c.id !== roma.id);
    const biggest = others[others.length - 1];
    const state = withCity(start, biggest, { population: 9_000 });
    const after = captureCity(state, roma.id, "carthage");
    assert.equal(after.cities[roma.id].isCapital, false);
    assert.equal(after.cities[roma.id].formerOwner, "rome");
    assert.deepEqual(
      citiesOf(after, "rome").filter((c) => c.isCapital).map((c) => c.id),
      [biggest.id],
    );
  });
});
