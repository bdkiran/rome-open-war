/** Culture rosters: which tiers of each unit a culture trains, in whose cities, and under what names. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { armyAt, type City, type GameState } from "@/core/state.js";
import { BUILDINGS } from "@/data/buildings.js";
import { CULTURES, ROSTERS, inRoster, regimentName, unitName, type RosterUnit } from "@/data/cultures.js";
import { LANDS, LAND_IDS, troopsOf } from "@/data/lands.js";
import { UNIT_TYPES, UNITS } from "@/data/units.js";
import { buildingAvailable, canBuild } from "@/systems/buildings.js";
import { captureCity } from "@/systems/cities.js";
import { canRetrain, canTrain, cityCulture, trainableOptions } from "@/systems/recruitment.js";
import { BARE_WORLD } from "./bareWorld.js";

const map = BARE_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const TIERS = [1, 2, 3] as const;

/** A new game with one city's buildings set, its faction rich, and people to spare. */
function gameWith(name: string, buildings: Partial<City["buildings"]>): { state: GameState; city: City } {
  const start = createGame(ctx, map, BARE_WORLD);
  const found = Object.values(start.cities).find((c) => c.name === name)!;
  const city = { ...found, population: 15000, buildings: { ...found.buildings, ...buildings } };
  const factions = start.factions.map((f) => ({ ...f, gold: 100000 }));
  return { state: { ...start, factions, cities: { ...start.cities, [city.id]: city } }, city };
}

describe("the lands' mercenaries", () => {
  it("are three different units in every land, one at each tier", () => {
    for (const land of LAND_IDS) {
      const troops = troopsOf(land);
      assert.deepEqual(troops.map((t) => t.tier), [1, 2, 3], LANDS[land].name);
      assert.equal(new Set(troops.map((t) => t.unit)).size, 3, LANDS[land].name);
    }
  });

  it("have a name each: the same name is always the same unit and tier", () => {
    const seen = new Map<string, string>();
    for (const { name, unit, tier } of LAND_IDS.flatMap(troopsOf)) {
      assert.equal(seen.get(name) ?? `${unit}/${tier}`, `${unit}/${tier}`, name);
      seen.set(name, `${unit}/${tier}`);
    }
  });

  it("have cities in every land", () => {
    const { state } = gameWith("Roma", {});
    assert.deepEqual(new Set(Object.values(state.cities).map((c) => c.land)), new Set(LAND_IDS));
  });
});

describe("culture rosters", () => {
  it("give every culture all six units, and militia in one tier", () => {
    for (const culture of CULTURES) {
      for (const unit of UNIT_TYPES as RosterUnit[]) assert.ok(TIERS.some((t) => inRoster(culture, unit, t)), `${culture} ${unit}`);
      assert.deepEqual(TIERS.filter((t) => inRoster(culture, "militia", t)), [1]);
    }
  });

  it("have no level of a unit building that trains nothing new, below the last worth having", () => {
    for (const culture of CULTURES) {
      for (const building of ["barracks", "archeryRange", "stables"] as const) {
        const useful = TIERS.map((t) => UNIT_TYPES.some((u) => UNITS[u].building === building && inRoster(culture, u, t)));
        assert.deepEqual(useful, [...useful].sort((a, b) => Number(b) - Number(a)), `${culture} ${building}`);
        assert.ok(useful[0], `${culture}: a first ${BUILDINGS[building].name} trains something`);
      }
    }
  });

  it("name every tier differently within a culture", () => {
    for (const culture of CULTURES) {
      const names = Object.values(ROSTERS[culture]).flatMap((entry) => Object.values(entry));
      assert.equal(new Set(names).size, names.length, culture);
    }
  });

  it("leave mercenaries their own names, whoever hires them, shared with no culture", () => {
    const hired = { unit: "cavalry" as const, tier: 3 as const, mercenary: "italy" as const };
    for (const culture of CULTURES) {
      assert.equal(regimentName(culture, hired), "Tarentine horse");
      const names = Object.values(ROSTERS[culture]).flatMap((entry) => Object.values(entry));
      for (const { name } of LAND_IDS.flatMap(troopsOf)) assert.ok(!names.includes(name), `${culture}: ${name}`);
    }
  });

  it("refuse a tier the culture never trains, whatever is built", () => {
    const { state, city } = gameWith("Ariminum", { government: 3, barracks: 3 });
    const basic = canTrain(ctx, state, "rome", city.id, "spearmen", 1);
    assert.equal(basic.ok ? "" : basic.reason, "Roman cities train no basic spearmen.");
    assert.ok(canTrain(ctx, state, "rome", city.id, "spearmen", 2).ok);
  });

  it("offer no unit building level that would train nothing", () => {
    const { state, city } = gameWith("Ariminum", { government: 3, stables: 1, barracks: 2 });
    assert.equal(buildingAvailable(state, city.id, "stables"), false);
    const check = canBuild(state, "rome", city.id, "stables");
    assert.match(check.ok ? "" : check.reason, /Roman cities have nothing to train/);
    assert.ok(buildingAvailable(state, city.id, "barracks"));
  });

  it("follow the city's owner, not its founder", () => {
    const { state, city } = gameWith("Ariminum", { government: 3, stables: 3 });
    const cavalry = (s: GameState) => trainableOptions(cityCulture(s, s.cities[city.id]), s.cities[city.id]).filter((o) => o.unit === "cavalry").map((o) => o.tier);
    assert.deepEqual(cavalry(state), [1]);
    assert.deepEqual(cavalry(captureCity(state, city.id, "carthage")), [1, 2, 3]);
  });

  it("never retrain a regiment outside the roster, which keeps its plain name", () => {
    const { state, city } = gameWith("Ariminum", { government: 3, barracks: 3 });
    const garrison = armyAt(state, city.tile)!;
    const spears = { ...garrison.regiments[0], unit: "spearmen" as const, tier: 1 as const, soldiers: 50 };
    const next = { ...state, armies: { ...state.armies, [garrison.id]: { ...garrison, regiments: [spears] } } };
    const check = canRetrain(next, "rome", city.id, [spears.id]);
    assert.equal(check.ok ? "" : check.reason, "Roman cities train no basic spearmen.");
    assert.equal(unitName("roman", "spearmen", 1), "Spearmen");
    assert.equal(unitName("roman", "spearmen", 2), "Triarii");
  });
});
