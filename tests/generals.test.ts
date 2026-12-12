/** Generals: their bodyguard, their traits, how they're gained and lost, and one per army. */
import { applyFighting } from "./fighting.js";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyAction } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import type { Rng } from "@/core/rng.js";
import { createGame } from "@/core/setup.js";
import { type Army, type GameState, type Regiment } from "@/core/state.js";
import { EXPERIENCE } from "@/data/experience.js";
import { STARTING_GENERALS } from "@/data/gameSetup.js";
import { GENERALS, type GeneralTrait } from "@/data/generals.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { regimentSize, UNITS, type UnitType } from "@/data/units.js";
import { canMove, refreshMovement, regimentUpkeep } from "@/systems/armies.js";
import { resolveBattle, routLosses, routSpread, type Battlefield } from "@/systems/combat.js";
import {
  generalCap,
  generalCount,
  generalMorale,
  grantChance,
  leadershipOf,
  replenishBodyguards,
  traitChanceFor,
  rewardVictors,
  woundGenerals,
} from "@/systems/generals.js";
import { canRetrain } from "@/systems/recruitment.js";
import { cityOrder } from "@/systems/order.js";
import { brokenRules } from "./invariants.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const newGame = (): GameState => createGame(ctx, map, ROMAN_WORLD);
let next = 0;
const regiment = (unit: UnitType, soldiers = regimentSize(unit), experience = 0): Regiment => ({
  id: `x${next++}`, unit, tier: 1, soldiers, experience, movementLeft: UNITS[unit].movement, pinned: false,
});
/** A general with these traits, and no Command or Authority unless given. */
const general = (traits: GeneralTrait[], soldiers: number = GENERALS.bodyguardSize, stats: { command?: number; authority?: number } = {}): Regiment => ({
  ...regiment("bodyguard", soldiers), general: { name: "Testus", traits, command: stats.command ?? 0, authority: stats.authority ?? 0, loyalty: 6, born: 0, age: 30 },
});
/** Dice that always roll the same. */
const dice = (value: number): Rng => ({ next: () => value, state: 0 });
const open: Battlefield = { defenseBonus: 0, openGround: true };
const line = () => [regiment("spearmen"), regiment("spearmen"), regiment("militia")];

/** Two armies on neighbouring empty plains, Rome's to attack. */
function standoff(mine: Regiment[], theirs: Regiment[]): { state: GameState; attacker: Army; target: string } {
  const state = newGame();
  const occupied = new Set([...Object.values(state.cities).map((c) => c.tile), ...Object.values(state.armies).map((a) => a.tile)]);
  const free = (t: string) => map.tiles[t].terrain === "plains" && !occupied.has(t);
  const from = ctx.topology.allTiles().find((t) => free(t) && ctx.topology.neighbors(t).some((n) => free(n) && ctx.topology.distance(t, n) === 1
    && ctx.topology.neighbors(n).every((m) => m === t || !occupied.has(m))))!;
  const target = ctx.topology.neighbors(from).find((n) => free(n) && ctx.topology.distance(from, n) === 1)!;
  const attacker: Army = { id: "a", owner: "rome", tile: from, regiments: mine, destination: null };
  const defender: Army = { id: "d", owner: "carthage", tile: target, regiments: theirs, destination: null };
  return { state: { ...state, armies: { a: attacker, d: defender } }, attacker, target };
}

describe("a general's traits", () => {
  it("Command: his side deals more in melee, and takes less when it defends", () => {
    const plain = resolveBattle([general(["wary"]), ...line()], line(), open, null);
    const bold = resolveBattle([general(["wary"], undefined, { command: 10 }), ...line()], line(), open, null);
    assert.ok(bold.attackerWins);
    assert.ok(bold.attackerLosses < plain.attackerLosses, `${bold.attackerLosses} vs ${plain.attackerLosses}`);
    const held = resolveBattle(line(), [general(["wary"]), ...line()], open, null);
    const stubborn = resolveBattle(line(), [general(["wary"], undefined, { command: 10 }), ...line()], open, null);
    assert.ok(!stubborn.attackerWins);
    assert.ok(stubborn.defenderLosses < held.defenderLosses);
    const lead = leadershipOf([general(["wary"], undefined, { command: 10 })]);
    assert.equal(lead.meleeDealt, 1 + 10 * GENERALS.meleePerCommand);
    assert.equal(lead.takenWhenDefending, 1 - 10 * GENERALS.defencePerCommand);
  });

  it("Besieger: walls count less when he storms, but never below none", () => {
    const walled: Battlefield = { defenseBonus: 0.4, openGround: false, walls: 0.3 };
    const plain = resolveBattle([general(["wary"]), ...line()], line(), walled, null);
    const besieger = resolveBattle([general(["besieger"]), ...line()], line(), walled, null);
    assert.ok(besieger.defenderLosses > plain.defenderLosses);
    const noWalls: Battlefield = { defenseBonus: 0.4, openGround: false, walls: 0 };
    assert.deepEqual(
      resolveBattle([general(["besieger"]), ...line()], line(), noWalls, null),
      resolveBattle([general(["wary"]), ...line()], line(), noWalls, null),
    );
  });

  it("his bodyguard takes its share of the rout like any regiment: no outriding the pursuit", () => {
    const guard = general(["wary"]);
    const foot = regiment("militia");
    const losses = Math.round((guard.soldiers + foot.soldiers) / 2);
    assert.deepEqual(routSpread([guard, foot], losses), routSpread([{ ...guard, general: undefined }, foot], losses));
    const [guardLeft] = routSpread([guard, foot], losses);
    assert.ok(guardLeft < guard.soldiers);
  });

  it("Wary: his beaten army loses fewer while it flees", () => {
    assert.equal(leadershipOf([general(["wary"])]).routFactor, GENERALS.wary);
    assert.equal(routLosses(1000, [], GENERALS.wary), Math.round(routLosses(1000, []) * GENERALS.wary));
  });

  it("Swift: his army moves further, never past the cap", () => {
    const state = newGame();
    const capital = Object.values(state.cities).find((c) => c.owner === "rome" && c.isCapital)!;
    const army: Army = { id: "s", owner: "rome", tile: capital.tile, regiments: [general(["swift"]), regiment("spearmen"), regiment("cavalry")], destination: null };
    const refreshed = refreshMovement({ ...state, armies: { s: army } }, "rome").armies.s.regiments;
    assert.equal(refreshed[1].movementLeft, Math.min(GENERALS.swiftCap, UNITS.spearmen.movement + GENERALS.swift));
    assert.equal(refreshed[2].movementLeft, UNITS.cavalry.movement);
    assert.equal(refreshed[0].movementLeft, GENERALS.swiftCap);
  });

  it("Authority: his regiments that earn experience earn more, a point for every few of it", () => {
    const earned = (authority: number) => {
      const spear = regiment("spearmen");
      const { state, attacker, target } = standoff([general(["swift"], undefined, { authority }), spear, regiment("spearmen")], [regiment("spearmen"), regiment("militia")]);
      const result = applyFighting(ctx, state, "rome", { type: "attack", armyId: attacker.id, regimentIds: attacker.regiments.map((r) => r.id), target });
      assert.ok(result.ok);
      return Object.values(result.state.armies).flatMap((a) => a.regiments).find((r) => r.id === spear.id)!.experience;
    };
    // Authority changes nothing in the fight itself, so the same fight is fought each time.
    assert.ok(earned(0) > 0);
    assert.equal(earned(GENERALS.authorityPerDrill - 1), earned(0));
    assert.equal(earned(GENERALS.authorityPerDrill), earned(0) + 1);
  });
});

describe("the starting generals", () => {
  it("gives every faction one general in its capital's army, with a full bodyguard and one trait", () => {
    const state = newGame();
    for (const faction of state.factions.filter((f) => f.alive)) {
      const capital = Object.values(state.cities).find((c) => c.owner === faction.id && c.isCapital)!;
      const led = Object.values(state.armies).filter((a) => a.owner === faction.id && a.regiments.some((r) => r.general));
      assert.equal(led.length, 1, faction.id);
      assert.equal(led[0].tile, capital.tile, `${faction.id}: in the capital`);
      const general = led[0].regiments.filter((r) => r.general);
      assert.equal(general.length, STARTING_GENERALS);
      assert.equal(general[0].soldiers, GENERALS.bodyguardSize);
      assert.equal(general[0].general!.traits.length, 1);
    }
    assert.deepEqual(brokenRules(state), []);
  });

  it("rolls the same generals from the same seed", () => {
    const names = (s: GameState) => Object.values(s.armies).flatMap((a) => a.regiments.flatMap((r) => (r.general ? [r.general] : [])));
    assert.deepEqual(names(newGame()), names(newGame()));
  });
});

describe("gaining and losing generals", () => {
  it("a winning army without one may gain one, with a full bodyguard and a trait", () => {
    const { state } = standoff(line(), line());
    const won = rewardVictors(state, dice(0), "a", state.armies.a.regiments, "near here", 1);
    const guard = won.armies.a.regiments.find((r) => r.general)!;
    assert.equal(guard.unit, "bodyguard");
    assert.equal(guard.soldiers, GENERALS.bodyguardSize);
    assert.equal(guard.general!.traits.length, 1);
    assert.equal(won.nextRegimentNumber, state.nextRegimentNumber + 1);
    assert.equal(won.log.at(-1)!.major, false, "only his own side hears of a new general");
    assert.deepEqual(brokenRules(won), []);
    // Without the luck, no general.
    assert.equal(rewardVictors(state, dice(0.99), "a", state.armies.a.regiments, "", 1).armies.a.regiments.length, 3);
  });

  it("not past the cap, not into a full army, and not a second one", () => {
    const { state } = standoff(line(), line());
    const cap = generalCap(state, "rome");
    const crowded: GameState = { ...state, armies: { ...state.armies, a: { ...state.armies.a, regiments: Array.from({ length: 10 }, () => regiment("militia")) } } };
    const full = rewardVictors(crowded, dice(0), "a", [], "", 1);
    assert.equal(full.armies.a.regiments.length, 10);
    assert.match(full.log.at(-1)!.text, /no room for a general/);
    const led = { ...state, armies: { ...state.armies, a: { ...state.armies.a, regiments: [general(["wary"], 60), ...line()] } } };
    assert.equal(generalCount(rewardVictors(led, dice(0.99), "a", [], "", 1), "rome"), 1);
    const many: Army[] = Array.from({ length: cap }, (_, i) => ({ id: `g${i}`, owner: "rome", tile: `far${i}`, regiments: [general(["wary"])], destination: null }));
    const capped: GameState = { ...state, armies: { ...state.armies, ...Object.fromEntries(many.map((a) => [a.id, a])) } };
    assert.equal(generalCount(rewardVictors(capped, dice(0), "a", [], "", 1), "rome"), cap);
  });

  it("the weaker the beaten enemy, the smaller the chance, with a floor, and nothing for stragglers", () => {
    // Traits come in brackets by how hard the win was.
    assert.equal(traitChanceFor(2), 0.5);
    assert.equal(traitChanceFor(0.8), 0.5);
    assert.equal(traitChanceFor(0.6), 0.25);
    assert.equal(traitChanceFor(0.4), 0.1);
    assert.equal(traitChanceFor(0.2), 0.05);
    assert.equal(traitChanceFor(GENERALS.minFoe / 2), 0);
    const { state } = standoff(line(), line());
    const full = GENERALS.grantChance; // no generals yet: every slot free
    assert.equal(grantChance(state, "rome", 1), full);
    assert.ok(Math.abs(grantChance(state, "rome", 0.5) - full * (GENERALS.grantFloor + (1 - GENERALS.grantFloor) * 0.5)) < 1e-9);
    assert.ok(grantChance(state, "rome", GENERALS.minFoe) >= full * GENERALS.grantFloor, "even a small real force has the floor");
    assert.equal(grantChance(state, "rome", GENERALS.minFoe / 2), 0);
    // A weak enemy: a roll that wins at even odds misses here, and a lower one still lands.
    const weak = grantChance(state, "rome", 0.2);
    assert.equal(generalCount(rewardVictors(state, dice(weak + 0.01), "a", [], "", 0.2), "rome"), 0);
    assert.equal(generalCount(rewardVictors(state, dice(weak - 0.01), "a", [], "", 0.2), "rome"), 1);
    assert.equal(rewardVictors(state, dice(0), "a", [], "", GENERALS.minFoe / 2), state);
  });

  it("a win against the odds makes a general, for certain at the worst odds", () => {
    const { state } = standoff(line(), line());
    assert.ok(grantChance(state, "rome", 1.2) > grantChance(state, "rome", 1));
    assert.equal(grantChance(state, "rome", GENERALS.underdogFullAt), 1);
    assert.equal(grantChance(state, "rome", 3), 1);
    assert.equal(generalCount(rewardVictors(state, dice(0.999), "a", [], "", GENERALS.underdogFullAt), "rome"), 1);
  });

  it("is likelier the more of the faction's general slots are free", () => {
    const { state } = standoff(line(), line());
    const cap = generalCap(state, "rome");
    const withGenerals = (n: number): GameState => ({
      ...state,
      armies: {
        ...state.armies,
        ...Object.fromEntries(Array.from({ length: n }, (_, i) => [`g${i}`, { id: `g${i}`, owner: "rome", tile: `far${i}`, regiments: [general(["wary"])], destination: null }])),
      },
    });
    const half = Math.floor(cap / 2);
    assert.ok(Math.abs(grantChance(withGenerals(half), "rome", 1) - GENERALS.grantChance * ((cap - half) / cap)) < 1e-9);
    assert.equal(grantChance(withGenerals(cap), "rome", 1), 0);
    assert.equal(grantChance(withGenerals(cap), "rome", 3), 0, "not even against the odds, at the cap");
  });

  it("a winning general may learn a trait he doesn't have", () => {
    const { state } = standoff([general(["wary"]), ...line()], line());
    const taught = rewardVictors(state, dice(0), "a", state.armies.a.regiments, "", 1);
    const traits = taught.armies.a.regiments[0].general!.traits;
    assert.equal(traits.length, 2);
    assert.equal(new Set(traits).size, 2);
  });

  it("he dies with his bodyguard, and both sides hear of it", () => {
    const wounded = { ...general(["wary"], 10), general: { name: "Testus", traits: ["wary" as GeneralTrait], command: 0, authority: 0, loyalty: 6, born: 0, age: 30, wounds: GENERALS.hitPoints - 1 } };
    const { state, attacker, target } = standoff([wounded, regiment("militia", 10)], [regiment("spearmen"), regiment("spearmen"), regiment("spearmen")]);
    const result = applyFighting(ctx, state, "rome", { type: "attack", armyId: attacker.id, regimentIds: attacker.regiments.map((r) => r.id), target });
    assert.ok(result.ok);
    assert.equal(generalCount(result.state, "rome"), 0);
    const entry = result.state.log.find((e) => e.text.startsWith("Testus fell"))!;
    assert.equal(entry.major, false, "only the two sides hear of it");
    assert.deepEqual(entry.factions, ["rome", "carthage"]);
  });

  it("the rout wounds him rather than cutting him down, unless he's wounded already", () => {
    const beaten = (wounds: number) => {
      const guard = { ...general(["wary"], 6), general: { name: "Testus", traits: ["wary" as GeneralTrait], command: 0, authority: 0, loyalty: 6, born: 0, age: 30, wounds } };
      const mine = [guard, regiment("spearmen"), regiment("spearmen"), regiment("spearmen")];
      const theirs = Array.from({ length: 8 }, () => regiment("cavalry"));
      const { state, attacker, target } = standoff(theirs, mine);
      const result = applyFighting(ctx, state, "rome", { type: "attack", armyId: attacker.id, regimentIds: attacker.regiments.map((r) => r.id), target });
      assert.ok(result.ok);
      const after = Object.values(result.state.armies).flatMap((a) => a.regiments).find((r) => r.id === guard.id);
      return { after, log: result.state.log.map((e) => e.text) };
    };
    const fresh = beaten(0);
    assert.ok(fresh.after, "he got away");
    assert.equal(fresh.after!.general!.wounds, 1);
    assert.ok(fresh.after!.soldiers <= GENERALS.routEscapeRiders);
    assert.ok(fresh.log.some((t) => t.startsWith("Testus was wounded")));
    const scarred = beaten(GENERALS.hitPoints - 1);
    assert.equal(scarred.after, undefined, "a wounded general caught in the rout dies");
    assert.ok(scarred.log.some((t) => t.startsWith("Testus fell")));
  });

  it("a side that lost a general in the battle doesn't raise a new one from it", () => {
    const { state } = standoff([general(["wary"]), ...line()], line());
    const fallen = state.armies.a.regiments;
    const without = { ...state, armies: { ...state.armies, a: { ...state.armies.a, regiments: line() } } };
    assert.equal(generalCount(rewardVictors(without, dice(0), "a", fallen, "", 1), "rome"), 0);
  });

  it("his bodyguard refills a little each turn in his own territory, free, and costs his flat wages", () => {
    const { state: anywhere } = standoff([general(["wary"], 50)], line());
    const tile = anywhere.armies.a.tile;
    const claimed = (owner: string): GameState => ({ ...anywhere, territory: { ...anywhere.territory, [tile]: { owner, cityId: Object.keys(anywhere.cities)[0] } } });
    const state = claimed("rome");
    const once = replenishBodyguards(state, "rome");
    assert.equal(once.armies.a.regiments[0].soldiers, 50 + GENERALS.bodyguardRefill);
    assert.equal(replenishBodyguards(replenishBodyguards(once, "rome"), "rome").armies.a.regiments[0].soldiers, GENERALS.bodyguardSize);
    assert.equal(regimentUpkeep(state.armies.a.regiments[0]), GENERALS.wages);
    // Abroad, or on land no one holds, he stays worn down.
    assert.equal(replenishBodyguards(claimed("carthage"), "rome").armies.a.regiments[0].soldiers, 50);
    const { [tile]: _gone, ...unclaimed } = anywhere.territory;
    assert.equal(replenishBodyguards({ ...anywhere, territory: unclaimed }, "rome").armies.a.regiments[0].soldiers, 50);
  });
});

describe("several generals", () => {
  it("can share an army, moving onto one another, but only the leader's stats and traits count", () => {
    const { state } = standoff([general(["wary"])], line());
    const tile = ctx.topology.neighbors(state.armies.a.tile).find((n) => n !== state.armies.d.tile && map.tiles[n].terrain === "plains")!;
    const other: Army = { id: "b", owner: "rome", tile, regiments: [general(["besieger", "wary"], undefined, { command: 3 })], destination: null };
    const both: GameState = { ...state, armies: { ...state.armies, b: other } };
    const ids = both.armies.a.regiments.map((r) => r.id);
    assert.ok(canMove(ctx, both, "rome", "a", ids, tile).ok);
    // The one with more Command leads, wherever he stands.
    const lead = leadershipOf([...both.armies.a.regiments, ...other.regiments]);
    assert.equal(lead.meleeDealt, 1 + 3 * GENERALS.meleePerCommand);
    assert.equal(lead.wallsCut, GENERALS.besieger);
    // With as much Command, more traits; then more experience; then the first.
    assert.equal(leadershipOf([general(["wary"]), general(["besieger", "swift"])]).wallsCut, GENERALS.besieger);
    const veteran = { ...general(["besieger"]), experience: 3 };
    assert.equal(leadershipOf([general(["wary"]), veteran]).wallsCut, GENERALS.besieger);
    assert.equal(leadershipOf([general(["wary"]), general(["besieger"])]).wallsCut, 0);
  });

  it("his bodyguard can't be retrained in a city", () => {
    const state = newGame();
    const capital = Object.values(state.cities).find((c) => c.owner === "rome" && c.isCapital)!;
    const garrison = Object.values(state.armies).find((a) => a.tile === capital.tile)!;
    const guard = general(["wary"], 30);
    const led: GameState = { ...state, armies: { ...state.armies, [garrison.id]: { ...garrison, regiments: [...garrison.regiments, guard] } } };
    assert.ok(!canRetrain(led, "rome", capital.id, [guard.id]).ok);
  });
});

describe("a general's stats", () => {
  it("are rolled within their ranges when he rises, with the turn he rose", () => {
    const s = newGame();
    const historical = new Set(ROMAN_WORLD.factions.filter((f) => f.general).map((f) => f.id));
    for (const army of Object.values(s.armies)) {
      if (historical.has(army.owner)) continue;
      for (const r of army.regiments) {
        if (!r.general) continue;
        assert.ok(r.general.age >= GENERALS.newAge[0] && r.general.age <= GENERALS.newAge[1], `${r.general.name} is ${r.general.age}`);
        for (const stat of ["command", "authority", "loyalty"] as const) {
          const [low, high] = GENERALS.newStats[stat];
          assert.ok(r.general[stat] >= low && r.general[stat] <= high, `${r.general.name}'s ${stat} is ${r.general[stat]}`);
        }
        assert.equal(r.general.born, s.turn);
      }
    }
  });

  it("Command steadies his side more, the higher it is", () => {
    assert.ok(generalMorale(10) > generalMorale(2));
    assert.equal(generalMorale(2), GENERALS.moraleBase + 2 * GENERALS.moralePerCommand);
  });

  it("Authority raises order in his own city where his army stands", () => {
    const s = newGame();
    const roma = Object.values(s.cities).find((c) => c.name === "Roma")!;
    const garrison = Object.values(s.armies).find((a) => a.tile === roma.tile)!;
    const withAuthority = (authority: number): GameState => ({
      ...s,
      armies: { ...s.armies, [garrison.id]: { ...garrison, regiments: [...garrison.regiments.filter((r) => !r.general), general(["wary"], undefined, { authority })] } },
    });
    const order = (state: GameState) => cityOrder(ctx, state, state.cities[roma.id]);
    assert.equal(order(withAuthority(4)).general, 4 * GENERALS.orderPerAuthority);
    assert.equal(order(withAuthority(0)).general, 0);
  });

  it("a first wound leaves him Scarred: less Command, more Authority", () => {
    const { state } = standoff([general(["wary"], undefined, { command: 3, authority: 2 }), ...line()], line());
    const guard = state.armies.a.regiments[0];
    const hurt = woundGenerals(state, [guard], "here", ["rome"]);
    const g = hurt.armies.a.regiments[0].general!;
    assert.deepEqual([g.command, g.authority, g.wounds, g.traits.includes("scarred")], [2, 3, 1, true]);
  });
});
