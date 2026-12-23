/** The starting map: where cities stand, the land they claim, and the islands and crossings. */
import assert from "node:assert/strict";
import { it } from "node:test";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { BUILDING_ORDER, BUILDINGS, LEVEL_POPULATION, MAX_CITY_LEVEL } from "@/data/buildings.js";
import { GAME_SETUP } from "@/data/gameSetup.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { TERRAIN } from "@/data/terrain.js";
import { SEA_CROSSINGS } from "@/map/europe/europeMapEngine.js";
import { buildingAvailable } from "@/systems/buildings.js";
import { cityStats } from "@/systems/cities.js";
import { trainableUnits } from "@/systems/recruitment.js";

/**
 * Growth slows to nothing near a city's capacity, so a city whose land holds
 * barely the people a Senate needs would take forever to get there. Ask for
 * this much room above it.
 */
const HEADROOM = 1.1;

it("gives every starting city enough land to reach the top level", () => {
  const map = ROMAN_WORLD.mapEngine.createMap();
  const ctx: GameContext = { topology: map.topology };
  const state = createGame(ctx, map, ROMAN_WORLD);
  const needed = LEVEL_POPULATION[MAX_CITY_LEVEL] * HEADROOM;
  const tooPoor = Object.values(state.cities)
    .map((city) => ({ city: city.name, land: cityStats(ctx, state, city).landCapacity }))
    .filter(({ land }) => land < needed);
  assert.deepEqual(tooPoor, [], `a city's land holds fewer than ${needed} people`);
});

it("never puts two cities next to each other, not even across a sea crossing", () => {
  const map = ROMAN_WORLD.mapEngine.createMap();
  const ctx: GameContext = { topology: map.topology };
  const state = createGame(ctx, map, ROMAN_WORLD);
  const cityTiles = new Map(Object.values(state.cities).map((c) => [c.tile, c.name]));
  const touching = Object.values(state.cities).flatMap((city) =>
    ctx.topology.neighbors(city.tile).filter((t) => cityTiles.has(t)).map((t) => `${city.name} and ${cityTiles.get(t)}`),
  );
  assert.deepEqual(touching, []);
});

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const state = createGame(ctx, map, ROMAN_WORLD);
const cityNamed = (name: string) => Object.values(state.cities).find((c) => c.name === name)!;

it("places every faction's listed cities, however many each has", () => {
  for (const faction of ROMAN_WORLD.factions) {
    const placed = Object.values(state.cities).filter((c) => c.owner === faction.id).map((c) => c.name).sort();
    assert.deepEqual(placed, faction.cities.map((c) => c.name).sort(), faction.id);
  }
  const counts = new Set(ROMAN_WORLD.factions.map((f) => f.cities.length));
  assert.ok(counts.size > 1, "factions start with different numbers of cities");
});

it("moves a city no more than a few tiles from where it really stood", () => {
  for (const faction of ROMAN_WORLD.factions) {
    for (const listed of faction.cities) {
      const real = map.locate!(listed.lon, listed.lat)!;
      const city = cityNamed(listed.name);
      // The real spot may be sea: allow the step to the nearest land as well.
      assert.ok(ctx.topology.distance(real, city.tile) <= GAME_SETUP.maxCityShift + 2, `${listed.name} moved ${ctx.topology.distance(real, city.tile)} tiles`);
    }
  }
});

it("gives each claimed tile to the nearest city within the territory radius", () => {
  const cities = Object.values(state.cities);
  for (const [tile, claim] of Object.entries(state.territory)) {
    const own = state.cities[claim.cityId];
    assert.equal(claim.owner, own.owner);
    const d = ctx.topology.distance(own.tile, tile);
    assert.ok(d <= GAME_SETUP.territoryRadius, `${tile} is ${d} from ${own.name}`);
    const nearer = cities.find((other) => ctx.topology.distance(other.tile, tile) < d);
    assert.equal(nearer, undefined, `${tile} belongs to ${own.name} but ${nearer?.name} is nearer`);
  }
  // Uncrowded cities hold far more land than before: the median city has 20+ tiles.
  const sizes = cities.map((c) => Object.values(state.territory).filter((t) => t.cityId === c.id).length).sort((a, b) => a - b);
  assert.ok(sizes[sizes.length >> 1] >= 20, `median ${sizes[sizes.length >> 1]} tiles`);
});

it("draws regions that fill the land between territories without changing them", () => {
  for (const [tile, claim] of Object.entries(state.territory)) {
    assert.equal(state.regions[tile], claim.cityId, `${tile} is drawn in another city's region`);
  }
  const land = ctx.topology.allTiles().filter((t) => TERRAIN[state.tiles[t].terrain].passable);
  const gaps = land.filter((t) => !state.regions[t]);
  // Only land no city can walk to (islands without a city) is left out.
  assert.ok(gaps.length < land.length * 0.02, `${gaps.length} of ${land.length} land tiles in no region`);
  assert.ok(Object.keys(state.regions).every((t) => TERRAIN[state.tiles[t].terrain].passable), "a region covers the sea");
});

it("draws Sicily round, cut off from Italy", () => {
  const center = map.locate!(14.1, 37.6)!;
  const disc = ctx.topology.allTiles().filter((t) => ctx.topology.distance(t, center) <= 3);
  assert.ok(disc.every((t) => map.tiles[t].terrain !== "water"), "the whole disc is land");
  const ring = ctx.topology.allTiles().filter((t) => ctx.topology.distance(t, center) === 4);
  assert.ok(ring.every((t) => map.tiles[t].terrain === "water"), "sea all round it");
});

it("puts Sicily's cities where they really stand: Lilybaeum west, Messana north-east, Syracusae south-east", () => {
  const at = (name: string) => ctx.topology.tileCenter(Object.values(state.cities).find((c) => c.name === name)!.tile);
  const [lilybaeum, messana, syracusae] = [at("Lilybaeum"), at("Messana"), at("Syracusae")];
  assert.ok(lilybaeum.x < messana.x && lilybaeum.x < syracusae.x, "Lilybaeum is the westernmost");
  assert.ok(messana.y < syracusae.y, "Messana is north of Syracusae");
});

it("lets every city be reached from every other, over land and sea crossings", () => {
  const roma = cityNamed("Roma");
  const seen = new Set([roma.tile]);
  const queue = [roma.tile];
  while (queue.length > 0) {
    const t = queue.shift()!;
    for (const n of ctx.topology.neighbors(t)) {
      if (seen.has(n) || map.tiles[n].terrain === "water") continue;
      seen.add(n);
      queue.push(n);
    }
  }
  // Otherwise a faction could survive out of reach, and the game could never end.
  const cut = Object.values(state.cities).filter((c) => !seen.has(c.tile)).map((c) => c.name);
  assert.deepEqual(cut, []);
});

it("links Sardinia to Africa by a sea crossing", () => {
  assert.ok(SEA_CROSSINGS.some((c) => c.name === "Sardinia to Africa"));
  const carales = cityNamed("Carales");
  const cirta = cityNamed("Cirta");
  // A path over land and crossings exists from Sardinia to Numidia.
  const seen = new Set([carales.tile]);
  const queue = [carales.tile];
  while (queue.length > 0) {
    const t = queue.shift()!;
    for (const n of ctx.topology.neighbors(t)) {
      if (seen.has(n) || map.tiles[n].terrain === "water") continue;
      seen.add(n);
      queue.push(n);
    }
  }
  assert.ok(seen.has(cirta.tile), "Carales can reach Cirta");
});

/** Gold's worth of what's built in a faction's starting cities, beyond a capital's free Forum. */
const startingWorth = (factionId: string) =>
  Object.values(state.cities)
    .filter((c) => c.owner === factionId)
    .flatMap((c) => BUILDING_ORDER.map((b) => BUILDINGS[b].levels.slice(b === "government" && c.isCapital ? 2 : 0, c.buildings[b]).reduce((sum, l) => sum + l.cost, 0)))
    .reduce((sum, cost) => sum + cost, 0);

it("starts cities only with buildings they could have built", () => {
  for (const city of Object.values(state.cities)) {
    for (const building of BUILDING_ORDER) {
      if (building === "government" || city.buildings[building] === 0) continue;
      const before = { ...city, buildings: { ...city.buildings, [building]: city.buildings[building] - 1 } };
      assert.ok(buildingAvailable({ ...state, cities: { ...state.cities, [city.id]: before } }, city.id, building), `${city.name}: ${building}`);
    }
  }
});

it("starts some cities developed and some bare, but every faction with about as much built", () => {
  const worth = ROMAN_WORLD.factions.map((f) => startingWorth(f.id));
  assert.ok(Math.max(...worth) <= Math.min(...worth) * 1.2, `from ${Math.min(...worth)} to ${Math.max(...worth)} gold`);
  for (const f of ROMAN_WORLD.factions) {
    const cities = Object.values(state.cities).filter((c) => c.owner === f.id);
    assert.ok(cities.some((c) => c.isCapital && trainableUnits(f.culture, c).length > 1), `${f.id}'s capital trains more than militia`);
  }
});
