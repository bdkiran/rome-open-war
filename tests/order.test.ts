/** Public order: what makes it up, what Unrest costs, the riot count, riots, revolts, and a fallen capital passing on. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { armyAt, citiesOf, type City, type GameState, type Regiment } from "@/core/state.js";
import type { TaxRate } from "@/data/economy.js";
import { ORDER, orderBand } from "@/data/order.js";
import { REBELS } from "@/data/rebels.js";
import { BARE_WORLD as ROMAN_WORLD } from "./bareWorld.js";
import { regimentSize } from "@/data/units.js";
import { captureCity, cityStats, setCapital } from "@/systems/cities.js";
import { canTrain } from "@/systems/recruitment.js";
import { rebelRegiments } from "@/systems/rebels.js";
import { brokenRules } from "./invariants.js";
import {
  capitalFellMalus,
  cityOrder,
  conquestMalus,
  cowedBonus,
  distanceMalus,
  garrisonOrder,
  processOrder,
  revolt,
  riot,
  soldiersForOrder,
  squalorMalus,
  unrestThreat,
} from "@/systems/order.js";
import { aiBuildOrder } from "@/ai/ai.js";
import { BUILDING_EFFECTS, LEVEL_POPULATION, LEVEL_POPULATION_LIMIT } from "@/data/buildings.js";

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
    ...(unit === "bodyguard" ? { general: { name: `General ${i}`, traits: ["wary" as const], command: 0, authority: 0, loyalty: 6, born: 0, age: 30 } } : {}),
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
    assert.equal(t.total, Math.round(Math.min(100, t.base + t.taxes + t.capital + t.garrison + t.squalor + t.temples)));
    const high = cityOrder(ctx, state, roma, { taxRate: "high", soldiers: 0 });
    assert.equal(t.total - high.total, -ORDER.taxes.high, "high taxes lower it");
  });

  it("puts a city on high taxes with nothing else holding it in Unrest", () => {
    const { ctx, state: start } = newGame();
    const capua = byName(start, "Capua");
    const state = withCity(emptied(start, capua), capua, { taxRate: "high", buildings: { ...capua.buildings, temple: 0 } });
    const order = cityOrder(ctx, state, state.cities[capua.id]);
    assert.equal(order.squalor, 0, "no squalor in a starting city");
    assert.ok(ORDER.base + ORDER.taxes.high < ORDER.bands.unrest, "high taxes alone reach Unrest");
    assert.equal(orderBand(order.total), "unrest");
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

describe("squalor", () => {
  it("starts once a city has the people for its next level and is at its worst at the level's limit", () => {
    for (const level of [1, 2]) {
      const start = LEVEL_POPULATION[level + 1];
      const limit = LEVEL_POPULATION_LIMIT[level];
      const worst = ORDER.squalor.worst[level];
      assert.equal(squalorMalus(level, start), 0, `none at ${start} people, level ${level}`);
      assert.equal(squalorMalus(level, (start + limit) / 2), worst / 2, "half way, half the malus");
      assert.equal(squalorMalus(level, limit), worst, "its worst at the limit");
    }
    assert.equal(squalorMalus(3, ORDER.squalor.start[3]), 0);
    assert.equal(squalorMalus(3, ORDER.squalor.start[3] + 1000), -1, "−1 per 1,000 people at level 3");
    assert.equal(squalorMalus(3, 200_000), ORDER.squalor.worst[3], "and no worse than its cap");
  });

  it("is cleared by raising the government", () => {
    const full = LEVEL_POPULATION_LIMIT[1];
    assert.equal(squalorMalus(1, full), ORDER.squalor.worst[1]);
    assert.equal(squalorMalus(2, full), 0);
  });

  it("is a cause in the city's order, and a temple offsets it", () => {
    const { ctx, state: start } = newGame();
    const capua = byName(start, "Capua");
    const full = LEVEL_POPULATION_LIMIT[2];
    const state = withCity(emptied(start, capua), capua, { population: full, buildings: { ...capua.buildings, government: 2, temple: 0 } });
    const t = cityOrder(ctx, state, state.cities[capua.id]);
    assert.equal(t.squalor, ORDER.squalor.worst[2]);
    assert.equal(t.temples, 0);
    assert.equal(t.total, Math.round(Math.max(0, Math.min(100, t.sum))));
    assert.equal(t.sum, t.base + t.taxes + t.capital + t.conquered + t.cowed + t.event + t.siege + t.distance + t.garrison + t.squalor + t.temples);
    const templed = withCity(state, capua, { buildings: { ...state.cities[capua.id].buildings, temple: 2 } });
    const after = cityOrder(ctx, templed, templed.cities[capua.id]);
    assert.equal(after.temples, BUILDING_EFFECTS.templeOrder[2]);
    assert.equal(after.sum - t.sum, BUILDING_EFFECTS.templeOrder[2]);
  });

  it("puts a full level-2 city on high taxes in Unrest, unless it has a temple and a garrison", () => {
    const { ctx, state: start } = newGame();
    const capua = byName(start, "Capua");
    const buildings = { ...capua.buildings, government: 2, temple: 0 };
    const state = withCity(emptied(start, capua), capua, { population: LEVEL_POPULATION_LIMIT[2], taxRate: "high", buildings });
    assert.equal(orderBand(cityOrder(ctx, state, state.cities[capua.id]).total), "unrest");
    const templed = withCity(state, capua, { buildings: { ...buildings, temple: 3 } });
    assert.equal(orderBand(cityOrder(ctx, templed, templed.cities[capua.id]).total), "unrest", "a temple alone");
    const held = withCity(garrisoned(templed, capua, 7), capua, {});
    assert.equal(orderBand(cityOrder(ctx, held, held.cities[capua.id]).total), "uneasy", "a temple and 7 regiments");
  });
});

describe("squalor and people", () => {
  const { ctx, state: start } = newGame();
  /** The city whose land feeds the most people, so its land isn't what stops it. */
  const land = (c: City) => cityStats(ctx, start, c).landCapacity;
  const city = Object.values(start.cities).reduce((best, c) => (land(c) > land(best) ? c : best));
  const RATES = ["low", "normal", "high"] as const;
  const stats = (level: number, population: number, taxRate: TaxRate) => {
    const buildings = { ...city.buildings, government: level, temple: 3 };
    const state = withCity(start, city, { population, taxRate, conqueredOn: null, buildings });
    return cityStats(ctx, state, state.cities[city.id]);
  };

  it("costs a city that has outgrown its level people, at every level, and more the higher its taxes", () => {
    for (const level of [1, 2, 3]) {
      const from = ORDER.squalor.start[level];
      const worst = ORDER.squalor.worstAt[level];
      for (const rate of RATES) {
        assert.equal(stats(level, from, rate).squalorLoss, 0);
        assert.equal(stats(level, (from + worst) / 2, rate).squalorLoss, ORDER.squalor.peopleLost[rate] / 2);
        assert.equal(stats(level, worst * 2, rate).squalorLoss, ORDER.squalor.peopleLost[rate], "no worse than its worst");
      }
      const [low, normal, high] = RATES.map((rate) => stats(level, worst, rate).growth);
      assert.ok(low > normal && normal > high, `level ${level}`);
      assert.ok(high < 0, `a level-${level} city at its worst shrinks under high taxes`);
    }
  });

  it("never takes a city below the people its next level needs, and clears when it's raised", () => {
    for (const level of [1, 2]) {
      assert.equal(ORDER.squalor.start[level], LEVEL_POPULATION[level + 1]);
      let population: number = LEVEL_POPULATION_LIMIT[level];
      for (let i = 0; i < 200; i++) population += stats(level, population, "high").growth;
      assert.ok(population >= LEVEL_POPULATION[level + 1], `level ${level} settles at ${population}`);
      assert.equal(stats(level + 1, LEVEL_POPULATION[level + 1], "high").squalorLoss, 0);
    }
  });
});

describe("the AI and temples", () => {
  it("builds a temple where order without the garrison is under Content, and not where it's calm", () => {
    const { ctx, state: start } = newGame();
    const capua = byName(start, "Capua");
    const calm = withCity(start, capua, { taxRate: "low", population: 5000, conqueredOn: null });
    assert.ok(!aiBuildOrder(ctx, calm, capua.id, false).includes("temple"));
    const restless = withCity(start, capua, { taxRate: "high" });
    const order = aiBuildOrder(ctx, restless, capua.id, false);
    assert.ok(order.includes("temple"));
    if (order.includes("market")) assert.ok(order.indexOf("temple") < order.indexOf("market"), "ahead of the market");
  });
});

describe("what low order costs", () => {
  it("Uneasy costs nothing, and Unrest stops growth but keeps gold and training", () => {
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
    assert.equal(u.gold, c.gold, "Uneasy costs no gold");
    assert.equal(x.gold, c.gold, "nor does Unrest");
    assert.ok(Math.abs(u.growthRate - c.growthRate * ORDER.uneasy.growth) < 1e-9, "Uneasy growth as set");
    assert.equal(x.income.order, ORDER.unrest.gold);
    assert.equal(x.growthRate, 0, "no growth in unrest");

    const rich = { ...base, factions: base.factions.map((f) => (f.id === "rome" ? { ...f, gold: 10_000 } : f)) };
    assert.ok(canTrain(ctx, withCity(rich, capua, { conqueredOn: start.turn }), "rome", capua.id, "militia").ok, "an uneasy city still trains");
    const restless = withCity(rich, capua, { conqueredOn: start.turn, taxRate: "high" });
    assert.equal(orderBand(cityOrder(ctx, restless, restless.cities[capua.id]).total), "unrest");
    assert.ok(canTrain(ctx, restless, "rome", capua.id, "militia").ok, "so does a city in unrest");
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

  it("shakes every city its faction still holds, fading evenly, and says so", () => {
    const { ctx, state: start } = newGame();
    const roma = byName(start, "Roma");
    const after = captureCity(start, roma.id, "carthage");
    assert.equal(after.factions.find((f) => f.id === "rome")?.capitalFellOn, start.turn);
    for (const city of citiesOf(after, "rome")) {
      assert.equal(cityOrder(ctx, after, city).capitalFell, ORDER.capitalFell.points, city.name);
    }
    assert.equal(capitalFellMalus(after, "carthage"), 0, "not the conqueror's cities");
    const { fadeTurns, points } = ORDER.capitalFell;
    assert.equal(capitalFellMalus({ ...after, turn: start.turn + fadeTurns / 2 }, "rome"), points / 2);
    assert.equal(capitalFellMalus({ ...after, turn: start.turn + fadeTurns }, "rome"), 0);
    const line = after.log.find((e) => e.text === "Roma has fallen: Rome's cities are restless.");
    assert.ok(line?.major, "world news");
    assert.equal(after.chronicle.at(-1)?.text, line.text);
  });

  it("counts when it revolts, and restarts the clock on a second fall", () => {
    const { state: start } = newGame();
    const roma = byName(start, "Roma");
    const state = withCity(emptied(start, roma), roma, { unrestTurns: 2 });
    const after = revolt(state, state.cities[roma.id]);
    assert.equal(after.factions.find((f) => f.id === "rome")?.capitalFellOn, start.turn);
    const later = { ...after, turn: after.turn + 4 };
    const seat = citiesOf(later, "rome").find((c) => c.isCapital)!;
    const again = captureCity(later, seat.id, "samnites");
    assert.equal(again.factions.find((f) => f.id === "rome")?.capitalFellOn, later.turn);
    assert.equal(capitalFellMalus(again, "rome"), ORDER.capitalFell.points, "not stacked");
  });

  it("isn't a capital moved by choice, nor an ordinary city taken", () => {
    const { state: start } = newGame();
    const capua = byName(start, "Capua");
    const moved = setCapital(start, "rome", capua.id);
    assert.equal(moved.factions.find((f) => f.id === "rome")?.capitalFellOn, undefined);
    const taken = captureCity(start, capua.id, "samnites");
    assert.equal(taken.factions.find((f) => f.id === "rome")?.capitalFellOn, undefined);
    assert.equal(capitalFellMalus(taken, "rome"), 0);
  });
});
