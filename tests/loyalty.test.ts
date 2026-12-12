/** Generals' loyalty: rebellion, triumphs (Honoured) and being passed over (Resentful). */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import type { Army, GameState, General, Regiment } from "@/core/state.js";
import { GENERALS } from "@/data/generals.js";
import { REBELS } from "@/data/rebels.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { regimentSize, UNITS, type UnitType } from "@/data/units.js";
import { turnDeeds } from "@/systems/generals.js";
import { holdTriumphs, rebellionChance, rebellions, triumphOrder } from "@/systems/loyalty.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const base = createGame(ctx, map, ROMAN_WORLD);
const { disloyalAt } = GENERALS.rebellion;

const regiment = (id: string, unit: UnitType): Regiment => ({ id, unit, tier: 1, soldiers: regimentSize(unit), experience: 0, movementLeft: UNITS[unit].movement, pinned: false });
const deeds = { wins: 0, flights: 0, idle: 0, away: 0, awayWins: 0, passedOver: 0 };
const guard = (id: string, general: Partial<General> = {}): Regiment => ({
  ...regiment(id, "bodyguard"),
  general: { name: `Testus ${id}`, traits: ["wary"], command: 3, authority: 3, loyalty: 6, born: base.turn, age: 30, deeds, ...general },
});
const romeCities = Object.values(base.cities).filter((c) => c.owner === "rome");
const capital = romeCities.find((c) => c.isCapital)!;
const other = romeCities.find((c) => !c.isCapital)!;
/** Rome's army "g" on `tile`, with these regiments, alone on the map. */
function withArmy(tile: string, regiments: Regiment[]): GameState {
  const army: Army = { id: "g", owner: "rome", tile, destination: null, regiments };
  return { ...base, armies: { g: army } };
}
const field = Object.keys(map.tiles).find((t) => map.tiles[t].terrain === "plains" && base.territory[t]?.owner === "rome" && !Object.values(base.cities).some((c) => c.tile === t))!;

describe("rebellion", () => {
  it("is a risk only under disloyalAt, rising with Authority and distance, and never for a loyal king", () => {
    const g = guard("reg1").general!;
    assert.equal(rebellionChance({ ...g, loyalty: disloyalAt }, 10), 0);
    assert.equal(rebellionChance({ ...g, loyalty: 10 }, 30), 0);
    const low = rebellionChance({ ...g, loyalty: disloyalAt - 1 }, 0);
    assert.ok(low > 0);
    assert.ok(rebellionChance({ ...g, loyalty: disloyalAt - 2 }, 0) > low);
    assert.ok(rebellionChance({ ...g, loyalty: disloyalAt - 1, authority: 6 }, 0) > low);
    assert.ok(rebellionChance({ ...g, loyalty: disloyalAt - 1 }, 20) > low);
  });

  it("comes at about its chance, and takes the army over to the Rebels, general and all", () => {
    const general = { loyalty: disloyalAt - 3 };
    const state0 = withArmy(field, [guard("reg9001", general), regiment("reg9002", "spearmen")]);
    const chance = rebellionChance(state0.armies.g.regiments[0].general!, ctx.topology.distance(field, capital.tile));
    let rebelled = 0;
    for (let turn = 1; turn <= 300; turn++) {
      const after = rebellions(ctx, { ...state0, turn }, "rome");
      const army = after.armies.g;
      if (army.owner === "rome") continue;
      rebelled++;
      assert.equal(army.owner, REBELS.id);
      assert.equal(army.rebelled, true);
      assert.deepEqual(army.regiments.map((r) => r.id), ["reg9001", "reg9002"]);
      assert.ok(after.log.at(-1)!.text.includes("rebels against Rome"));
    }
    assert.ok(Math.abs(rebelled / 300 - chance) < 0.06, `${rebelled} of 300 at ${chance}`);
  });

  it("takes the city he stands in with him, and never touches a loyal general", () => {
    const loyal = withArmy(other.tile, [guard("reg9001", { loyalty: disloyalAt })]);
    for (let turn = 1; turn <= 50; turn++) assert.equal(rebellions(ctx, { ...loyal, turn }, "rome").armies.g.owner, "rome");
    const state0 = withArmy(other.tile, [guard("reg9001", { loyalty: 0, authority: 10 })]);
    const after = Array.from({ length: 100 }, (_, i) => rebellions(ctx, { ...state0, turn: i + 1 }, "rome")).find((s) => s.armies.g.owner !== "rome")!;
    assert.ok(after, "he rebels at some point");
    assert.equal(after.cities[other.id].owner, REBELS.id);
    assert.ok(after.log.at(-1)!.text.includes(`and ${other.name} declare for no one`));
  });

  it("only the army's leader decides", () => {
    // The disloyal one has less Command, so the loyal one leads.
    const state0 = withArmy(field, [guard("reg9001", { loyalty: 0, command: 1 }), guard("reg9003", { loyalty: 9, command: 5 })]);
    for (let turn = 1; turn <= 50; turn++) assert.equal(rebellions(ctx, { ...state0, turn }, "rome").armies.g.owner, "rome");
  });
});

describe("triumphs", () => {
  const winner = (traits: General["traits"], wins: number) => guard("reg9001", { traits, deeds: { ...deeds, wins }, loyalty: 4 });

  it("honour a winning general with enough traits in the capital, once, and lift order in every city, fading", () => {
    const state0 = withArmy(capital.tile, [winner(["wary", "swift"], 1)]);
    const after = holdTriumphs(state0, "rome");
    const g = after.armies.g.regiments[0].general!;
    assert.ok(g.traits.includes("honoured"));
    assert.equal(g.loyalty, 4 + (GENERALS.deeds.honoured.change.loyalty ?? 0));
    assert.equal(after.factions.find((f) => f.id === "rome")!.triumphOn, after.turn);
    assert.equal(triumphOrder(after, "rome"), GENERALS.triumph.order);
    assert.equal(triumphOrder({ ...after, turn: after.turn + GENERALS.triumph.fadeTurns / 2 }, "rome"), GENERALS.triumph.order / 2);
    assert.equal(triumphOrder({ ...after, turn: after.turn + GENERALS.triumph.fadeTurns }, "rome"), 0);
    assert.equal(triumphOrder(after, "carthage"), 0);
    const again = holdTriumphs({ ...after, turn: after.turn + 1 }, "rome");
    assert.equal(again.factions.find((f) => f.id === "rome")!.triumphOn, after.turn, "once in his life");
  });

  it("need a win, enough traits and the capital", () => {
    for (const state of [
      withArmy(capital.tile, [winner(["wary", "swift"], 0)]),
      withArmy(capital.tile, [winner(["wary"], 3)]),
      withArmy(other.tile, [winner(["wary", "swift"], 3)]),
    ]) assert.equal(holdTriumphs(state, "rome"), state);
  });
});

describe("resentful", () => {
  const { turns, change } = GENERALS.deeds.resentful;
  // The younger leads: more Command.
  const leader = (age: number) => guard("reg9003", { age, command: 6 });
  const elder = (passedOver: number) => guard("reg9001", { age: 50, command: 2, loyalty: 6, deeds: { ...deeds, passedOver } });

  it("comes after his set turns under a younger leader", () => {
    const after = turnDeeds(withArmy(field, [elder(turns - 1), leader(30)]), "rome");
    const g = after.armies.g.regiments.find((r) => r.id === "reg9001")!.general!;
    assert.ok(g.traits.includes("resentful"));
    assert.equal(g.loyalty, 6 + (change.loyalty ?? 0));
    const early = turnDeeds(withArmy(field, [elder(turns - 2), leader(30)]), "rome");
    assert.ok(!early.armies.g.regiments.find((r) => r.id === "reg9001")!.general!.traits.includes("resentful"));
  });

  it("isn't counted under an older leader, or alone", () => {
    for (const regiments of [[elder(turns - 1), leader(60)], [elder(turns - 1)]]) {
      const g = turnDeeds(withArmy(field, regiments), "rome").armies.g.regiments.find((r) => r.id === "reg9001")!.general!;
      assert.ok(!g.traits.includes("resentful"));
      assert.equal(g.deeds!.passedOver, 0);
    }
  });
});
