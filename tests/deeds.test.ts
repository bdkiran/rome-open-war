/** Generals' traits from deeds, their age, and the historical generals a game starts with. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import type { Army, GameState, General, Regiment } from "@/core/state.js";
import { GAME_SETUP } from "@/data/gameSetup.js";
import { GENERALS } from "@/data/generals.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { regimentSize, UNITS, type UnitType } from "@/data/units.js";
import { ageOf, deedsOf, familyComesOfAge, generalCap, generalCount, noteBattle, noteFate, noteWithdrawal, oldAgeDeathChance, turnDeeds } from "@/systems/generals.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const base = createGame(ctx, map, ROMAN_WORLD);

const regiment = (id: string, unit: UnitType): Regiment => ({ id, unit, tier: 1, soldiers: regimentSize(unit), experience: 0, movementLeft: UNITS[unit].movement, pinned: false });
const guard = (general: Partial<General> = {}): Regiment => ({
  ...regiment("reg9001", "bodyguard"),
  general: { name: "Testus", traits: ["wary"], command: 3, authority: 3, loyalty: 6, born: base.turn, age: 30, ...general },
});
/** Rome's general Testus in an army on `tile` (default: Rome's capital), alone on the map. */
function withGeneral(general: Partial<General> = {}, tile?: string): GameState {
  const capital = Object.values(base.cities).find((c) => c.owner === "rome" && c.isCapital)!;
  const army: Army = { id: "g", owner: "rome", tile: tile ?? capital.tile, destination: null, regiments: [guard(general), regiment("reg9002", "spearmen")] };
  return { ...base, armies: { g: army } };
}
// By name: a family member coming of age may join the same army.
const testus = (state: GameState) => state.armies.g?.regiments.find((r) => r.general?.name === "Testus")?.general;
const deeds = (d: Partial<General["deeds"] & object>) => ({ wins: 0, flights: 0, idle: 0, away: 0, awayWins: 0, passedOver: 0, ...d });

describe("traits from deeds", () => {
  it("make a Veteran at his set number of wins, and not before", () => {
    const { wins, change } = GENERALS.deeds.veteran;
    let state = withGeneral({ deeds: deeds({ wins: wins - 2 }) });
    state = noteBattle(state, state.armies.g.regiments, [], false, 0.5);
    assert.ok(!testus(state)!.traits.includes("veteran"));
    state = noteBattle(state, state.armies.g.regiments, [], false, 0.5);
    assert.ok(testus(state)!.traits.includes("veteran"));
    assert.equal(testus(state)!.command, 3 + (change.command ?? 0));
    assert.equal(deedsOf(testus(state)!).wins, wins);
  });

  it("make him Timid at his set number of flights, counting withdrawals", () => {
    const { flights, change } = GENERALS.deeds.timid;
    let state = withGeneral({ deeds: deeds({ flights: flights - 2 }) });
    state = noteBattle(state, [], state.armies.g.regiments, true, 1);
    assert.ok(!testus(state)!.traits.includes("timid"));
    state = noteWithdrawal(state, state.armies.g.regiments.map((r) => r.id));
    assert.ok(testus(state)!.traits.includes("timid"));
    assert.equal(testus(state)!.command, Math.max(0, 3 + (change.command ?? 0)));
  });

  it("don't count a lost battle his army didn't flee as a flight", () => {
    const state = withGeneral();
    assert.equal(deedsOf(testus(noteBattle(state, [], state.armies.g.regiments, false, 1))!).flights, 0);
  });

  it("can make him Renowned only from a win against the odds", () => {
    const { atOdds } = GENERALS.deeds.renowned;
    // The roll is seeded: over many generals (ids), about the chance of them, never below atOdds.
    let earned = 0, below = 0;
    for (let i = 0; i < 200; i++) {
      const s = withGeneral();
      const g = { ...s.armies.g, regiments: s.armies.g.regiments.map((r) => (r.general ? { ...r, id: `reg${10000 + i}` } : r)) };
      const state = { ...s, armies: { g } };
      if (testus(noteBattle(state, g.regiments, [], false, atOdds))!.traits.includes("renowned")) earned++;
      if (testus(noteBattle(state, g.regiments, [], false, atOdds - 0.01))!.traits.includes("renowned")) below++;
    }
    assert.equal(below, 0);
    assert.ok(Math.abs(earned / 200 - GENERALS.deeds.renowned.chance) < 0.12, `${earned} of 200`);
  });

  it("can make him a Butcher or Just by the fate of a city his army took", () => {
    let butchers = 0, just = 0;
    for (let i = 0; i < 200; i++) {
      const s = withGeneral();
      const g = { ...s.armies.g, regiments: s.armies.g.regiments.map((r) => (r.general ? { ...r, id: `reg${10000 + i}` } : r)) };
      const state = { ...s, armies: { g } };
      if (testus(noteFate(state, g.tile, "rome", "enslave"))!.traits.includes("butcher")) butchers++;
      if (testus(noteFate(state, g.tile, "rome", "occupy"))!.traits.includes("just")) just++;
      assert.ok(!testus(noteFate(state, g.tile, "carthage", "exterminate"))!.traits.includes("butcher"), "another faction's fate isn't his");
    }
    assert.ok(Math.abs(butchers / 200 - GENERALS.deeds.butcher.chance) < 0.12, `${butchers} butchers`);
    assert.ok(Math.abs(just / 200 - GENERALS.deeds.just.chance) < 0.12, `${just} just`);
  });

  it("make him Idle after his set turns in a city, and a battle resets the count", () => {
    const { turns } = GENERALS.deeds.idle;
    let state = withGeneral({ deeds: deeds({ idle: turns - 2 }) });
    state = turnDeeds(state, "rome");
    assert.ok(!testus(state)!.traits.includes("idle"));
    assert.equal(deedsOf(testus(noteBattle(state, [], state.armies.g.regiments, false, 1))!).idle, 0);
    state = turnDeeds(state, "rome");
    assert.ok(testus(state)!.traits.includes("idle"));
  });

  it("make him Ambitious after long away with wins, not without them", () => {
    const { turns, wins } = GENERALS.deeds.ambitious;
    const abroad = Object.keys(map.tiles).find((t) => map.tiles[t].terrain !== "water" && base.territory[t]?.owner === "carthage" && !Object.values(base.cities).some((c) => c.tile === t))!;
    const idle = turnDeeds(withGeneral({ deeds: deeds({ away: turns - 1, awayWins: wins - 1 }) }, abroad), "rome");
    assert.ok(!testus(idle)!.traits.includes("ambitious"));
    const winning = turnDeeds(withGeneral({ deeds: deeds({ away: turns - 1, awayWins: wins }) }, abroad), "rome");
    assert.ok(testus(winning)!.traits.includes("ambitious"));
    assert.equal(testus(winning)!.loyalty, 6 + (GENERALS.deeds.ambitious.change.loyalty ?? 0));
  });

  it("keep stats within 0 and the cap", () => {
    let state = withGeneral({ command: 1, deeds: deeds({ flights: GENERALS.deeds.timid.flights - 1 }) });
    state = noteWithdrawal(state, state.armies.g.regiments.map((r) => r.id));
    assert.equal(testus(state)!.command, 0);
  });
});

describe("age", () => {
  it("adds a year every GAME_SETUP.turnsPerYear turns", () => {
    const g = guard({ age: 30, born: 5 }).general!;
    const perYear = GAME_SETUP.turnsPerYear;
    assert.equal(ageOf(g, 5), 30);
    assert.equal(ageOf(g, 5 + perYear - 1), 30);
    assert.equal(ageOf(g, 5 + perYear), 31);
    assert.equal(ageOf(g, 5 + 7 * perYear), 37);
  });

  it("makes him Old at GENERALS.oldAge, and from then old age may kill him (by GENERALS.oldAgeDeath), his bodyguard with him", () => {
    assert.equal(oldAgeDeathChance(GENERALS.oldAge - 1), 0);
    assert.ok(oldAgeDeathChance(GENERALS.oldAge + 10) >= oldAgeDeathChance(GENERALS.oldAge));
    const chance = oldAgeDeathChance(GENERALS.oldAge + 15);
    let died = 0;
    for (let turn = 1; turn <= 60; turn++) {
      const state = { ...withGeneral({ age: GENERALS.oldAge + 15, born: turn }), turn };
      const after = turnDeeds(state, "rome");
      const g = testus(after);
      if (!g) {
        died++;
        const ids = after.armies.g.regiments.map((r) => r.id);
        assert.ok(!ids.includes("reg9001") && ids.includes("reg9002"), "his bodyguard goes, his army stays");
        assert.ok(after.log.some((e) => e.text.includes("Testus") && e.text.includes("died of old age")));
      } else assert.ok(g.traits.includes("old"));
    }
    // About his chance of the 60 (none while old-age death is off).
    assert.ok(Math.abs(died - 60 * chance) <= 12 && (chance > 0) === (died > 0), `${died} of 60 died at ${chance}`);
    const young = turnDeeds(withGeneral({ age: GENERALS.oldAge - 1 }), "rome");
    assert.ok(!testus(young)!.traits.includes("old"));
  });
});

describe("historical generals", () => {
  it("lead the first army of every faction the scenario gives one, with their stats and age", () => {
    for (const f of ROMAN_WORLD.factions) {
      const generals = Object.values(base.armies).filter((a) => a.owner === f.id).flatMap((a) => a.regiments.flatMap((r) => (r.general ? [r.general] : [])));
      if (!f.general) {
        assert.ok(generals.every((g) => g.age >= GENERALS.newAge[0] && g.age <= GENERALS.newAge[1]), `${f.id} rolls its general`);
        continue;
      }
      const g = generals.find((x) => x.name === f.general!.name);
      assert.ok(g, `${f.id} starts with ${f.general.name}`);
      assert.deepEqual([g.age, g.command, g.authority, g.loyalty, g.traits], [f.general.age, f.general.command, f.general.authority, f.general.loyalty, [f.general.trait]]);
    }
    assert.ok(!base.factions.some((f) => "general" in f), "the scenario's general isn't copied into the faction");
  });
});

describe("family members", () => {
  /** familyComesOfAge on each of `turns` turns, from `state`: the states after each arrival. */
  const arrivals = (state: GameState, turns: number) => {
    const came: GameState[] = [];
    for (let turn = 1; turn <= turns; turn++) {
      const before = { ...state, turn };
      const after = familyComesOfAge(before, "carthage");
      if (after !== before) came.push(after);
    }
    return came;
  };
  const carthage = Object.values(base.cities).find((c) => c.owner === "carthage" && c.isCapital)!;
  const capitalArmy = Object.values(base.armies).find((a) => a.tile === carthage.tile)!;
  const family = base.factions.find((f) => f.id === "carthage")!.family!;

  it("come of age at about GENERALS.family.chance a turn while a place is free, into the capital's army, with the family's names first", () => {
    const came = arrivals(base, 200);
    assert.ok(Math.abs(came.length / 200 - GENERALS.family.chance) < 0.06, `${came.length} of 200 turns`);
    for (const after of came) {
      const g = after.armies[capitalArmy.id].regiments.at(-1)!.general!;
      assert.equal(generalCount(after, "carthage"), generalCount(base, "carthage") + 1);
      assert.ok(family.members.includes(g.name), `${g.name} is of the family (none taken yet)`);
      assert.ok(g.age >= GENERALS.family.age[0] && g.age <= GENERALS.family.age[1]);
      assert.equal(g.born, after.turn);
      assert.ok(after.log.at(-1)!.text.includes(`${g.name}, ${family.kin}, comes of age`));
    }
  });

  it("take his culture's names once the family's are taken", () => {
    const kin = family.members.map((name, i) => ({ ...regiment(`reg${8000 + i}`, "bodyguard"), general: { ...guard().general!, name } }));
    const regiments = [...capitalArmy.regiments.filter((r) => !r.general).slice(0, 9 - kin.length), ...kin];
    const [after] = arrivals({ ...base, armies: { ...base.armies, [capitalArmy.id]: { ...capitalArmy, regiments } } }, 100);
    assert.ok(after, "someone comes");
    const g = after.armies[capitalArmy.id].regiments.at(-1)!.general!;
    assert.ok(!family.members.includes(g.name));
    assert.ok(!after.log.at(-1)!.text.includes(family.kin));
  });

  it("form an army in an empty capital, skip a full one for another city, and don't come with no place free", () => {
    const { [capitalArmy.id]: _gone, ...rest } = base.armies;
    const [formed] = arrivals({ ...base, armies: rest }, 100);
    const newArmy = Object.values(formed.armies).find((a) => a.tile === carthage.tile)!;
    assert.deepEqual([newArmy.owner, newArmy.regiments.length], ["carthage", 1]);

    const full = { ...capitalArmy, regiments: Array.from({ length: 10 }, (_, i) => regiment(`reg${7000 + i}`, "spearmen")) };
    const [moved] = arrivals({ ...base, armies: { ...base.armies, [capitalArmy.id]: full } }, 100);
    assert.equal(moved.armies[capitalArmy.id].regiments.length, 10, "the full capital army is left alone");
    assert.equal(generalCount(moved, "carthage"), 1);

    const places = generalCap(base, "carthage");
    const generals = Array.from({ length: places }, (_, i) => ({ ...regiment(`reg${6000 + i}`, "bodyguard"), general: { ...guard().general!, name: `Kin ${i}` } }));
    const crowded = { ...base, armies: { ...base.armies, [capitalArmy.id]: { ...capitalArmy, regiments: generals } } };
    assert.equal(generalCount(crowded, "carthage"), places);
    assert.equal(arrivals(crowded, 100).length, 0);
  });
});
