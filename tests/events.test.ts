/** Events: harvests and rebel armies, their stateless rolls, and what each does. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyAction } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { mix } from "@/core/rng.js";
import { createGame } from "@/core/setup.js";
import { armiesOf, armyAt, currentFaction, getFaction, type Army, type City, type GameState, type Regiment } from "@/core/state.js";
import { enemyRegimentsNear } from "@/ai/assess.js";
import { EVENTS } from "@/data/events.js";
import { REBELS } from "@/data/rebels.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { TERRAIN } from "@/data/terrain.js";
import { UNITS, regimentSize, type UnitType } from "@/data/units.js";
import type { TileId } from "@/map/topology.js";
import { cityStats } from "@/systems/cities.js";
import {
  applyHarvest,
  harvestRoll,
  marchCosts,
  processEvents,
  rebelArmySize,
  rebelArmyUnits,
  rebelTarget,
  rebelTurn,
  risingTiles,
  rollRebelRising,
} from "@/systems/events.js";
import { cityOrder } from "@/systems/order.js";
import { brokenRules } from "./invariants.js";
import { createRng } from "@/core/rng.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const newGame = (): GameState => ({ ...createGame(ctx, map, ROMAN_WORLD), turn: 20 });
const named = (s: GameState, name: string): City => Object.values(s.cities).find((c) => c.name === name)!;
const withCity = (s: GameState, city: City, change: Partial<City>): GameState => ({
  ...s,
  cities: { ...s.cities, [city.id]: { ...s.cities[city.id], ...change } },
});

/** Runs `body` with some event numbers changed, putting them back afterwards. */
function withEvents<T>(change: () => void, body: () => T): T {
  const saved = structuredClone(EVENTS);
  change();
  try {
    return body();
  } finally {
    Object.assign(EVENTS.harvest, saved.harvest);
    Object.assign(EVENTS.rebelArmy, saved.rebelArmy);
  }
}

/** Full regiments of these units, with full movement. */
function regiments(units: UnitType[], prefix: string): Regiment[] {
  return units.map((unit, i) => ({
    id: `${prefix}${i}`,
    unit,
    tier: 1,
    soldiers: regimentSize(unit),
    experience: 0,
    movementLeft: UNITS[unit].movement,
    pinned: false,
  }));
}

/** The state with every army within `radius` of a tile removed (the city's own garrison too, unless kept). */
function clearedAround(s: GameState, tile: TileId, radius: number, keep?: TileId): GameState {
  const armies = Object.fromEntries(
    Object.entries(s.armies).filter(([, a]) => a.tile === keep || ctx.topology.distance(a.tile, tile) > radius),
  );
  return { ...s, armies };
}

/** Puts an army on a tile. */
function placed(s: GameState, id: string, owner: string, tile: TileId, units: UnitType[], destination: TileId | null = null): GameState {
  const army: Army = { id, owner, tile, regiments: regiments(units, `${id}r`), destination };
  return { ...s, armies: { ...s.armies, [id]: army } };
}

/** A passable land tile next to a city with no city on it. */
function besideCity(s: GameState, city: City): TileId {
  const cities = new Set(Object.values(s.cities).map((c) => c.tile));
  return ctx.topology
    .neighbors(city.tile)
    .filter((t) => ctx.topology.distance(city.tile, t) === 1 && TERRAIN[s.tiles[t].terrain].passable && !cities.has(t))
    .sort()[0];
}

/** Every harvest a seed would roll, city by city, from turn 1 to 60. */
function schedule(seed: number): string[] {
  const start = { ...createGame(ctx, map, ROMAN_WORLD), seed };
  const out: string[] = [];
  for (let turn = 1; turn <= 60; turn++) {
    const s = { ...start, turn };
    for (const city of Object.values(s.cities)) {
      const h = harvestRoll(s, city);
      if (h) out.push(`${turn} ${city.id} ${h}`);
    }
  }
  return out;
}

describe("event rolls", () => {
  it("mix gives the same seed for the same numbers, and another for others", () => {
    assert.equal(mix(218, 7, 3), mix(218, 7, 3));
    assert.notEqual(mix(218, 7, 3), mix(218, 7, 4));
    assert.notEqual(mix(218, 7, 3), mix(219, 7, 3));
  });

  it("are stable for a seed, differ between seeds, and leave battle luck alone", () => {
    const once = schedule(218);
    assert.deepEqual(schedule(218), once);
    assert.notDeepEqual(schedule(219), once);
    // About 2% of city-turns from turn 5 (1% good, 1% poor).
    const cityTurns = 56 * Object.keys(newGame().cities).length;
    assert.ok(once.length > cityTurns * 0.01 && once.length < cityTurns * 0.035, `${once.length} harvests in ${cityTurns} city-turns`);
    const s = newGame();
    const after = processEvents(ctx, s, "rome");
    assert.equal(after.rngState, s.rngState);
  });

  it("roll nothing before turn 5", () => {
    const s = createGame(ctx, map, ROMAN_WORLD);
    withEvents(
      () => {
        EVENTS.harvest.chance = 1;
        EVENTS.rebelArmy.chance = 1;
      },
      () => {
        for (let turn = 1; turn < EVENTS.startTurn; turn++) {
          const early = { ...s, turn };
          for (const city of Object.values(early.cities)) assert.equal(harvestRoll(early, city), null);
          assert.equal(processEvents(ctx, early, "rome"), early);
          assert.equal(rollRebelRising(ctx, early), early);
        }
        const due = { ...s, turn: EVENTS.startTurn };
        assert.ok(harvestRoll(due, named(due, "Roma")));
        assert.equal(armiesOf(rollRebelRising(ctx, due), REBELS.id).length, 1);
      },
    );
  });

  it("make a poor harvest twice as likely while besieged, and no good harvest then", () => {
    let poorFree = 0;
    let poorBesieged = 0;
    let goodBesieged = 0;
    const s = newGame();
    for (let turn = 5; turn < 400; turn++) {
      for (const city of Object.values(s.cities)) {
        const t = { ...s, turn };
        if (harvestRoll(t, city) === "poor") poorFree++;
        const besieged = harvestRoll(t, { ...city, besiegedBy: "carthage" });
        if (besieged === "poor") poorBesieged++;
        if (besieged === "good") goodBesieged++;
      }
    }
    assert.equal(goodBesieged, 0);
    assert.ok(poorBesieged > poorFree * 1.6 && poorBesieged < poorFree * 2.4, `${poorBesieged} against ${poorFree}`);
  });
});

describe("harvests", () => {
  it("a good harvest adds people up to capacity, gold, and order at once", () => {
    const s = newGame();
    const capua = named(s, "Capua");
    const gold = getFaction(s, capua.owner)!.gold;
    const after = applyHarvest(ctx, s, capua, "good");
    const city = after.cities[capua.id];
    const room = cityStats(ctx, s, capua).capacity - capua.population;
    assert.equal(city.population, capua.population + Math.min(Math.round(capua.population * 0.05), Math.max(0, room)));
    assert.equal(getFaction(after, capua.owner)!.gold, gold + 20 * capua.buildings.government);
    const order = cityOrder(ctx, after, city);
    assert.equal(order.harvest, EVENTS.harvest.order);
    // More people thin the garrison's share, so compare with the order at the new size.
    const grown = cityOrder(ctx, s, { ...capua, population: city.population });
    assert.equal(order.total, Math.min(100, grown.total + EVENTS.harvest.order));
    assert.match(after.log[after.log.length - 1].text, /^Good harvest at Capua/);
    assert.deepEqual(after.log[after.log.length - 1].factions, [capua.owner]);
    assert.deepEqual(brokenRules(after), []);

    // Full: no more people, but the gold and order still come.
    const full = withCity(s, capua, { population: cityStats(ctx, s, capua).capacity + 500 });
    const fuller = applyHarvest(ctx, full, full.cities[capua.id], "good");
    assert.equal(fuller.cities[capua.id].population, full.cities[capua.id].population);
  });

  it("a poor harvest takes people (never below 1,000), gold (into debt), and order, fading over 4 turns", () => {
    const s = newGame();
    const capua = named(s, "Capua");
    const broke = { ...s, factions: s.factions.map((f) => (f.id === capua.owner ? { ...f, gold: 5 } : f)) };
    const after = applyHarvest(ctx, broke, capua, "poor");
    assert.equal(after.cities[capua.id].population, capua.population - Math.round(capua.population * 0.05));
    assert.equal(getFaction(after, capua.owner)!.gold, 5 - 20 * capua.buildings.government);
    assert.ok(getFaction(after, capua.owner)!.gold < 0, "a poor harvest can put a faction in debt");
    const fades = [0, 1, 2, 3, 4].map((t) => cityOrder(ctx, { ...after, turn: after.turn + t }, after.cities[capua.id]).harvest);
    assert.deepEqual(fades, [-10, -7.5, -5, -2.5, 0]);
    assert.match(after.log[after.log.length - 1].text, /^Poor harvest at Capua/);

    const small = withCity(s, capua, { population: 1020 });
    assert.equal(applyHarvest(ctx, small, small.cities[capua.id], "poor").cities[capua.id].population, 1000);
    const tiny = withCity(s, capua, { population: 800 });
    assert.equal(applyHarvest(ctx, tiny, tiny.cities[capua.id], "poor").cities[capua.id].population, 800);
  });

  it("are rolled for a faction's cities as its turn ends, and a new one replaces the last", () => {
    const s = newGame();
    // A turn on which some Roman city has a poor harvest.
    let turn = 5;
    let city: City | undefined;
    for (; turn < 500 && !city; turn++) {
      city = Object.values(s.cities).find((c) => c.owner === "rome" && harvestRoll({ ...s, turn }, c) === "poor");
    }
    assert.ok(city);
    const at = { ...s, turn: turn - 1 };
    const marked = withCity(at, city, { eventOrder: { points: 10, turn: at.turn - 1 } });
    const after = processEvents(ctx, marked, "rome");
    assert.deepEqual(after.cities[city.id].eventOrder, { points: -10, turn: at.turn });
    assert.ok(after.log.some((e) => e.text.startsWith(`Poor harvest at ${city.name}`)));
  });
});

describe("rebel armies", () => {
  it("grow with the turn they rise on, and are basic units led by militia", () => {
    assert.deepEqual([5, 14, 15, 24, 25, 45, 54, 55, 100].map(rebelArmySize), [1, 1, 2, 2, 3, 5, 5, 6, 6]);
    const rng = createRng(1);
    for (let i = 0; i < 50; i++) {
      const units = rebelArmyUnits(6, rng);
      assert.equal(units.length, 6);
      assert.equal(units[0], "militia");
      for (const u of units) assert.ok(u in EVENTS.rebelArmy.units, u);
    }
    const s = withEvents(() => (EVENTS.rebelArmy.chance = 1), () => rollRebelRising(ctx, { ...newGame(), turn: 55 }));
    const [army] = armiesOf(s, REBELS.id);
    assert.equal(army.regiments.length, 6);
    assert.equal(army.regiments[0].unit, "militia");
    assert.ok(army.regiments.every((r) => r.tier === 1 && r.experience === 0 && !r.general && r.soldiers === regimentSize(r.unit)));
    assert.match(s.log[s.log.length - 1].text, /^Rebels have risen near /);
    assert.equal(s.log[s.log.length - 1].major, false, "only the nearest city's owner hears of it");
  });

  it("rise on a legal tile, wait a round, then march on the nearest city", () => {
    let s = withEvents(() => (EVENTS.rebelArmy.chance = 1), () => {
      // The last faction ends its turn, so the round turns over and the Rebels turn is played.
      let state = newGame();
      const last = state.factions.map((f, i) => (f.alive ? i : -1)).filter((i) => i >= 0).pop()!;
      state = { ...state, currentFactionIndex: last };
      const legal = new Set(risingTiles(ctx, state));
      const r = applyAction(ctx, state, currentFaction(state).id, { type: "endTurn" });
      assert.ok(r.ok);
      const [army] = armiesOf(r.state, REBELS.id);
      assert.ok(army, "a rebel army rose");
      assert.ok(legal.has(army.tile), "on a legal tile");
      assert.ok(army.regiments.every((r) => r.movementLeft === 0));
      const cities = new Set(Object.values(r.state.cities).map((c) => c.tile));
      assert.ok(!cities.has(army.tile));
      const near = ctx.topology.neighbors(army.tile);
      assert.ok(!Object.values(r.state.armies).some((a) => a.id !== army.id && (a.tile === army.tile || near.includes(a.tile))));
      return r.state;
    });
    const [risen] = armiesOf(s, REBELS.id);
    const before = Math.min(...marchCosts(ctx, s, risen).values());
    // Every faction ends its turn without doing anything: the army waits all round.
    const battles = s.nextBattleNumber;
    const turn = s.turn;
    while (s.turn === turn) {
      assert.equal(armyAt(s, risen.tile)?.id, risen.id, "it waits the round it rose in");
      const r = applyAction(ctx, s, currentFaction(s).id, { type: "endTurn" });
      assert.ok(r.ok);
      s = r.state;
    }
    // The next Rebels turn: it marches (or attacks).
    const moved = s.armies[risen.id];
    const marched = !moved || moved.tile !== risen.tile || s.nextBattleNumber > battles;
    assert.ok(marched, "it moves the round after");
    if (moved && moved.tile !== risen.tile && s.nextBattleNumber === battles) {
      assert.ok(Math.min(...marchCosts(ctx, s, moved).values()) < before, "toward the nearest city");
      assert.ok(moved.destination && Object.values(s.cities).some((c) => c.tile === moved.destination), "it remembers its target");
    }
    assert.deepEqual(brokenRules(s), []);
  });

  it("attack an unwalled city's garrison, and occupy a city they take as a rebel city", () => {
    const s0 = newGame();
    const city = named(s0, "Capua");
    const beside = besideCity(s0, city);
    let s = clearedAround(s0, city.tile, 3, city.tile);
    s = withCity(s, city, { buildings: { ...city.buildings, walls: 0 } });
    const garrison = armyAt(s, city.tile)!;
    s = { ...s, armies: { ...s.armies, [garrison.id]: { ...garrison, regiments: garrison.regiments.slice(0, 1) } } };
    s = placed(s, "rebelArmy", REBELS.id, beside, ["spearmen", "spearmen", "spearmen", "spearmen", "cavalry", "cavalry"]);
    const after = rebelTurn(ctx, s);
    assert.equal(after.nextBattleNumber, s.nextBattleNumber + 1, "a battle was fought");
    const battle = after.battles[after.battles.length - 1];
    assert.equal(battle.attacker, REBELS.id);
    assert.ok(battle.attackerWon);
    const taken = after.cities[city.id];
    assert.equal(taken.owner, REBELS.id);
    assert.equal(taken.unsettled, false, "no fate to choose");
    const holder = armyAt(after, city.tile)!;
    assert.equal(holder.owner, REBELS.id);
    assert.equal(holder.destination, null, "it holds the city now");
    assert.deepEqual(brokenRules(after), []);
  });

  it("take an empty city without a battle", () => {
    const s0 = newGame();
    const city = named(s0, "Capua");
    let s = clearedAround(s0, city.tile, 3);
    s = placed(s, "rebelArmy", REBELS.id, besideCity(s0, city), ["militia"]);
    const after = rebelTurn(ctx, s);
    assert.equal(after.nextBattleNumber, s.nextBattleNumber);
    assert.equal(after.cities[city.id].owner, REBELS.id);
    assert.equal(after.cities[city.id].unsettled, false);
  });

  it("besiege a walled, garrisoned city", () => {
    const s0 = newGame();
    const city = named(s0, "Capua");
    let s = clearedAround(s0, city.tile, 3, city.tile);
    s = withCity(s, city, { buildings: { ...city.buildings, walls: 1 } });
    s = placed(s, "rebelArmy", REBELS.id, besideCity(s0, city), ["militia", "militia"]);
    const after = rebelTurn(ctx, s);
    assert.equal(after.cities[city.id].besiegedBy, REBELS.id);
    assert.equal(after.nextBattleNumber, s.nextBattleNumber);
    assert.deepEqual(brokenRules(after), []);
    // The next round the siege works go up.
    const later = rebelTurn(ctx, { ...after, turn: after.turn + 1 });
    assert.ok(later.cities[city.id].siegeWorks > 0);
  });

  it("whose target fell to someone else march on a city they can beat within 3 turns, or hold", () => {
    const s0 = newGame();
    const capua = named(s0, "Capua");
    const beside = besideCity(s0, capua);
    let s = clearedAround(s0, capua.tile, 8, capua.tile);
    // Capua fell last round, and now holds a garrison far too strong for one militia regiment.
    s = withCity(s, capua, { conqueredOn: s.turn - 1, formerOwner: "samnites" });
    const garrison = armyAt(s, capua.tile)!;
    s = { ...s, armies: { ...s.armies, [garrison.id]: { ...garrison, regiments: regiments(Array(8).fill("spearmen"), "g") } } };
    s = placed(s, "rebelArmy", REBELS.id, beside, ["militia"], capua.tile);
    const army = s.armies.rebelArmy;
    const reach = UNITS.militia.movement * EVENTS.rebelArmy.retargetTurns;
    const costs = marchCosts(ctx, s, army);
    const inReach = [...costs].filter(([, c]) => c <= reach).map(([id]) => s.cities[id]).filter((c) => c.id !== capua.id);

    // Every other city in reach is empty: it goes for one of them.
    let open = s;
    for (const c of inReach) {
      const a = armyAt(open, c.tile);
      if (a) open = { ...open, armies: Object.fromEntries(Object.entries(open.armies).filter(([id]) => id !== a.id)) };
    }
    if (inReach.length > 0) {
      const target = rebelTarget(ctx, open, army);
      assert.ok(target && target.id !== capua.id && (costs.get(target.id) ?? Infinity) <= reach, `went for ${target?.name}`);
    }

    // Every city in reach strongly held: it holds where it stands.
    let held = s;
    for (const c of [capua, ...inReach]) {
      const a = armyAt(held, c.tile);
      const strong = { id: `strong-${c.id}`, owner: c.owner, tile: c.tile, regiments: regiments(Array(8).fill("spearmen"), `s${c.id}`), destination: null };
      const armies = Object.fromEntries(Object.entries(held.armies).filter(([id]) => id !== a?.id));
      held = { ...held, armies: { ...armies, [strong.id]: strong } };
    }
    assert.equal(rebelTarget(ctx, held, army), null);
    const after = rebelTurn(ctx, held);
    assert.equal(after.armies.rebelArmy.tile, beside, "it stays put");
    assert.equal(after.armies.rebelArmy.destination, beside);
    assert.equal(after.nextBattleNumber, held.nextBattleNumber);

    // Had Capua not just fallen, it would keep it as its target, whatever the garrison.
    const kept = withCity(held, capua, { conqueredOn: null, formerOwner: null });
    assert.equal(rebelTarget(ctx, kept, army)?.id, capua.id);
  });

  it("count as a threat to the AI's cities nearby", () => {
    const s0 = newGame();
    const capua = named(s0, "Capua");
    const s = clearedAround(s0, capua.tile, 7, capua.tile);
    const before = enemyRegimentsNear(ctx, s, capua.owner, capua.tile);
    const after = enemyRegimentsNear(ctx, placed(s, "rebelArmy", REBELS.id, besideCity(s0, capua), ["spearmen", "spearmen"]), capua.owner, capua.tile);
    assert.ok(after > before);
  });
});
