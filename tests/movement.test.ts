/** Roads are faster to march on, for every army; and marching up to attack keeps your armies together. */
import { applyFighting } from "./fighting.js";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GameContext } from "@/core/context.js";
import { applyAction } from "@/core/actions.js";
import { createGame } from "@/core/setup.js";
import { armyAt, cityAt, type City, type GameState } from "@/core/state.js";
import { COMBAT } from "@/data/combat.js";
import { BARE_WORLD as ROMAN_WORLD } from "./bareWorld.js";
import { ROAD_MOVE_COST, TERRAIN, type TerrainType } from "@/data/terrain.js";
import { regimentSize } from "@/data/units.js";
import { cityTiles } from "@/systems/cities.js";
import { attackOptions, canMarch, canMove, reachableTiles, SEALED } from "@/systems/armies.js";
import { previewBattle } from "@/systems/combat.js";
import { costToTarget, enterCost, isRoadTile } from "@/systems/pathfinding.js";
import { visibleTiles } from "@/systems/vision.js";
import { everyoneAtWar } from "./war.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
/** A new game with every faction at war: zones of control, blinded towers and threats come from enemies. */
const newGame = (): GameState => everyoneAtWar(createGame(ctx, map, ROMAN_WORLD));
const withRoads = (state: GameState, city: City, roads: number): GameState => ({
  ...state,
  cities: { ...state.cities, [city.id]: { ...city, buildings: { ...city.buildings, roads } } },
});
/** A city with land of this terrain, and one such tile. */
function cityWith(state: GameState, terrain: TerrainType): { city: City; tile: string } {
  for (const city of Object.values(state.cities)) {
    const tile = cityTiles(state, city.id).find((t) => state.tiles[t].terrain === terrain);
    if (tile) return { city, tile };
  }
  throw new Error(`no city has ${terrain}`);
}

/** A road tile in a city's land with this terrain, and an off-road tile of the same terrain in the same city's land. */
function roadAndOffRoad(state: GameState, terrain: TerrainType): { city: City; road: string; off: string } | null {
  for (const city of Object.values(state.cities)) {
    const tiles = cityTiles(state, city.id).filter((t) => state.tiles[t].terrain === terrain && t !== city.tile);
    const road = tiles.find((t) => isRoadTile(state, t));
    const off = tiles.find((t) => !isRoadTile(state, t));
    if (road && off) return { city, road, off };
  }
  return null;
}

describe("enterCost", () => {
  it("is the terrain's cost without roads", () => {
    const state = newGame();
    for (const terrain of ["plains", "hills", "mountains"] as const) {
      const { tile } = cityWith(state, terrain);
      assert.equal(enterCost(state, tile), TERRAIN[terrain].moveCost, terrain);
    }
  });

  it("is the road's cost on a built road, whatever the terrain, and the terrain's off it", () => {
    const state = newGame();
    for (const terrain of ["plains", "hills", "mountains"] as const) {
      const found = roadAndOffRoad(state, terrain);
      if (!found) continue;
      for (const level of [1, 2, 3]) {
        const built = withRoads(state, found.city, level);
        assert.equal(enterCost(built, found.road), Math.min(TERRAIN[terrain].moveCost, ROAD_MOVE_COST[level]), `${terrain} road, level ${level}`);
        assert.equal(enterCost(built, found.off), TERRAIN[terrain].moveCost, `${terrain} off the road`);
      }
    }
  });

  it("paves the road through the city's outer land too, not another city's", () => {
    const state = newGame();
    const outer = state.roads.flatMap((r) => r.tiles).find((t) => !state.territory[t] && state.tiles[t].terrain === "plains")!;
    assert.ok(outer, "no road crosses outer land");
    const city = state.cities[state.regions[outer]];
    assert.equal(enterCost(withRoads(state, city, 3), outer), Math.min(TERRAIN.plains.moveCost, ROAD_MOVE_COST[3]));
    const other = Object.values(state.cities).find((c) => c.id !== city.id)!;
    assert.equal(enterCost(withRoads(state, other, 3), outer), TERRAIN.plains.moveCost);
  });
});

describe("the road network", () => {
  it("joins cities whose regions border by a path through their two regions, from one city to the other", () => {
    const state = newGame();
    assert.ok(state.roads.length > 0);
    for (const road of state.roads) {
      const [a, b] = road.cities.map((id) => state.cities[id]);
      assert.equal(road.tiles[0], a.tile);
      assert.equal(road.tiles[road.tiles.length - 1], b.tile);
      for (const t of road.tiles) assert.ok([a.id, b.id].includes(state.regions[t]), `${a.name}–${b.name} leaves their regions`);
      for (let i = 1; i < road.tiles.length; i++) assert.equal(map.topology.distance(road.tiles[i - 1], road.tiles[i]), 1);
      assert.ok(a.landNeighbours.includes(b.id) && b.landNeighbours.includes(a.id));
    }
  });
});

describe("roads on the move", () => {
  it("let an army, even an enemy's, reach further across the city's land", () => {
    const state = newGame();
    const roma = Object.values(state.cities).find((c) => c.name === "Roma")!;
    // Hand Roma's garrison to Carthage: an enemy army standing on Roman roads.
    const garrison = armyAt(state, roma.tile)!;
    const enemy = { ...garrison, owner: "carthage", regiments: garrison.regiments.map((r) => ({ ...r, movementLeft: 12 })) };
    const base = { ...state, armies: { ...state.armies, [garrison.id]: enemy } };
    const ids = enemy.regiments.map((r) => r.id);
    const without = reachableTiles(ctx, base, enemy, ids);
    const paved = withRoads(base, roma, 3);
    const withPaved = reachableTiles(ctx, paved, enemy, ids);
    assert.ok(withPaved.size > without.size, `${withPaved.size} tiles reachable with paved roads, ${without.size} without`);
  });

  it("are counted by the march planner too", () => {
    const state = newGame();
    const roma = Object.values(state.cities).find((c) => c.name === "Roma")!;
    const land = cityTiles(state, roma.id).filter((t) => t !== roma.tile);
    // Total cost to march from each tile of Roma's land back to the city.
    const total = (s: GameState) => {
      const cost = costToTarget(ctx, s, roma.tile, roma.owner);
      return land.reduce((sum, t) => sum + (cost.get(t) ?? 0), 0);
    };
    assert.ok(total(withRoads(state, roma, 3)) < total(state));
  });
});

describe("marching up to attack", () => {
  /** Ariminum besieged by a Carthaginian army, with a Roman relief army three tiles from it. */
  function reliefOfAriminum() {
    const start = newGame();
    const city = Object.values(start.cities).find((c) => c.name === "Ariminum")!;
    const reg = (id: string) => ({ id, unit: "spearmen" as const, tier: 1 as const, soldiers: regimentSize("spearmen"), experience: 0, movementLeft: 12, pinned: false });
    const besiegerTile = "24,29";
    const state: GameState = {
      ...start,
      cities: { ...start.cities, [city.id]: { ...city, besiegedBy: "carthage" } },
      armies: {
        ...start.armies,
        besiegers: { id: "besiegers", owner: "carthage", tile: besiegerTile, destination: null, regiments: [reg("b1")] },
        relief: { id: "relief", owner: "rome", tile: "24,26", destination: null, regiments: [reg("r1"), reg("r2")] },
      },
    };
    return { state, city, besiegerTile, garrison: armyAt(state, city.tile)! };
  }

  it("brings in a besieged city's garrison, when the relief army attacks from outside it", () => {
    const { state, city, besiegerTile, garrison } = reliefOfAriminum();
    const via = attackOptions(ctx, state, state.armies.relief, ["r1", "r2"]).get(besiegerTile);
    assert.ok(via, "the relief army can reach the besiegers");
    assert.notEqual(via, city.tile, "it doesn't shut itself in the city");
    const preview = previewBattle(ctx, state, "relief", ["r1", "r2"], besiegerTile, via);
    assert.equal(preview?.attackingSides.length, 2);
    assert.equal(preview?.attackers.length, 2 + garrison.regiments.length);
  });

  it("can't march into the besieged city: it's sealed, even to its own side", () => {
    const { state, city } = reliefOfAriminum();
    const relief = state.armies.relief;
    assert.ok(!reachableTiles(ctx, state, relief, ["r1", "r2"]).has(city.tile));
    const move = canMove(ctx, state, "rome", "relief", ["r1", "r2"], city.tile);
    assert.ok(!move.ok && move.reason === SEALED(city.name));
    const march = canMarch(ctx, state, "rome", "relief", ["r1", "r2"], city.tile);
    assert.ok(!march.ok && march.reason === SEALED(city.name));
    const free = { ...state, cities: { ...state.cities, [city.id]: { ...city, besiegedBy: null } } };
    assert.ok(canMove(ctx, free, "rome", "relief", ["r1", "r2"], city.tile).ok, "once the siege is lifted it can");
  });

  it("keeps the army it marches into in the battle", () => {
    // Through Ariminum's garrison with the siege lifted (a besieged city can't be marched through).
    const besieged = reliefOfAriminum();
    const { city, besiegerTile, garrison } = besieged;
    const state = { ...besieged.state, cities: { ...besieged.state.cities, [city.id]: { ...city, besiegedBy: null } } };
    const all = 2 + garrison.regiments.length;
    const preview = previewBattle(ctx, state, "relief", ["r1", "r2"], besiegerTile, city.tile);
    assert.equal(preview?.attackers.length, all, "the panel counts the garrison");

    const fought = applyFighting(ctx, state, "rome", { type: "attack", armyId: "relief", regimentIds: ["r1", "r2"], target: besiegerTile, via: city.tile });
    assert.ok(fought.ok);
    const battle = fought.state.battles[fought.state.battles.length - 1];
    const soldiers = Object.values(battle.attackerForces).reduce((sum, n) => sum + (n ?? 0), 0);
    const expected = [...state.armies.relief.regiments, ...garrison.regiments].reduce((sum, r) => sum + r.soldiers, 0);
    assert.equal(soldiers, expected, "and so does the battle");
  });
});

describe("attacking", () => {
  const reg = (id: string, unit: "militia" | "spearmen" | "cavalry", soldiers: number, tier: 1 | 3 = 1, movementLeft = 12) => ({ id, unit, tier, soldiers, experience: 0, movementLeft, pinned: false });

  /** A strong Roman army with a weak Carthaginian one next to it, and open ground for both. */
  function skirmish(regiments: ReturnType<typeof reg>[]) {
    const start = newGame();
    const land = (t: string) => start.tiles[t].terrain !== "water" && !armyAt(start, t) && !Object.values(start.cities).some((c) => c.tile === t);
    const from = Object.keys(start.tiles).find((t) => land(t) && ctx.topology.neighbors(t).filter(land).length >= 4)!;
    const [first, second] = ctx.topology.neighbors(from).filter(land);
    const state: GameState = {
      ...start,
      armies: {
        ...start.armies,
        mine: { id: "mine", owner: "rome", tile: from, destination: null, regiments },
        first: { id: "first", owner: "carthage", tile: first, destination: null, regiments: [reg("f1", "militia", 10)] },
      },
    };
    return { state, from, first, second };
  }
  const strong = () => [reg("m1", "spearmen", 180, 3), reg("m2", "spearmen", 180, 3), reg("m3", "spearmen", 180, 3)];

  it("costs some movement, and the winner can then attack again until it's spent", () => {
    const { state, first, second } = skirmish(strong());
    const ids = ["m1", "m2", "m3"];
    const one = applyFighting(ctx, state, "rome", { type: "attack", armyId: "mine", regimentIds: ids, target: first });
    assert.ok(one.ok, "the first attack is allowed");
    const left = one.state.armies.mine.regiments.map((r) => r.movementLeft);
    assert.deepEqual(left, ids.map(() => 12 - COMBAT.attackMovementCost));

    // A new enemy comes within reach: any already next to the army would have joined the first battle.
    const newcomer = { id: "second", owner: "carthage", tile: second, destination: null, regiments: [reg("s1", "militia", 10)] };
    const two = applyFighting(ctx, { ...one.state, armies: { ...one.state.armies, second: newcomer } }, "rome", { type: "attack", armyId: "mine", regimentIds: ids, target: second });
    assert.ok(two.ok, "so is the second");
    assert.deepEqual(two.state.armies.mine.regiments.map((r) => r.movementLeft), ids.map(() => 0));
  });

  it("leaves the winner free to walk away", () => {
    const { state, from, first } = skirmish(strong());
    const won = applyFighting(ctx, state, "rome", { type: "attack", armyId: "mine", regimentIds: ["m1", "m2", "m3"], target: first });
    assert.ok(won.ok);
    const away = [...reachableTiles(ctx, won.state, won.state.armies.mine, ["m1", "m2", "m3"]).keys()].filter((t) => t !== from);
    assert.ok(away.length > 0);
  });

  it("spends what's left when there's less than the cost", () => {
    const { state, first } = skirmish([reg("m1", "spearmen", 180, 3, 2), reg("m2", "spearmen", 180, 3, 2)]);
    const won = applyFighting(ctx, state, "rome", { type: "attack", armyId: "mine", regimentIds: ["m1", "m2"], target: first });
    assert.ok(won.ok);
    assert.deepEqual(won.state.armies.mine.regiments.map((r) => r.movementLeft), [0, 0]);
  });

  it("charges armies that join in too", () => {
    const { state, from, first } = skirmish(strong());
    const beside = ctx.topology.neighbors(first).find((t) => t !== from && ctx.topology.neighbors(t).includes(from) && state.tiles[t].terrain !== "water" && !armyAt(state, t) && !Object.values(state.cities).some((c) => c.tile === t))!;
    const withFriend: GameState = { ...state, armies: { ...state.armies, friend: { id: "friend", owner: "rome", tile: beside, destination: null, regiments: [reg("j1", "cavalry", 80, 1, 16)] } } };
    const won = applyFighting(ctx, withFriend, "rome", { type: "attack", armyId: "mine", regimentIds: ["m1", "m2", "m3"], target: first });
    assert.ok(won.ok);
    assert.equal(won.state.armies.friend.regiments[0].movementLeft, 16 - COMBAT.attackMovementCost);
  });

  it("ends the move of an army that takes a city", () => {
    const start = newGame();
    const city = Object.values(start.cities).find((c) => c.owner !== "rome" && armyAt(start, c.tile))!;
    const from = ctx.topology.neighbors(city.tile).find((t) => start.tiles[t].terrain !== "water" && !armyAt(start, t))!;
    const state: GameState = { ...start, armies: { ...start.armies, mine: { id: "mine", owner: "rome", tile: from, destination: null, regiments: Array.from({ length: 10 }, (_, i) => reg(`m${i}`, "spearmen", 180, 3)) } } };
    const ids = state.armies.mine.regiments.map((r) => r.id);
    const stormed = applyFighting(ctx, state, "rome", { type: "attack", armyId: "mine", regimentIds: ids, target: city.tile });
    assert.ok(stormed.ok);
    assert.equal(stormed.state.cities[city.id].owner, "rome");
    assert.ok(armyAt(stormed.state, city.tile)!.regiments.every((r) => r.movementLeft === 0));
  });

  it("ends the move of an army that loses and flees", () => {
    const { state, first } = skirmish([reg("m1", "militia", 100)]);
    const armies = { ...state.armies, first: { ...state.armies.first, regiments: [reg("f1", "spearmen", 180, 3), reg("f2", "spearmen", 180, 3), reg("f3", "spearmen", 180, 3)] } };
    const lost = applyFighting(ctx, { ...state, armies }, "rome", { type: "attack", armyId: "mine", regimentIds: ["m1"], target: first });
    assert.ok(lost.ok);
    for (const r of lost.state.armies.mine?.regiments ?? []) assert.equal(r.movementLeft, 0);
  });
});

describe("running into an army out of sight", () => {
  const spearmen = (id: string) => ({ id, unit: "spearmen" as const, tier: 1 as const, soldiers: regimentSize("spearmen"), experience: 0, movementLeft: 12, pinned: false });

  /**
   * A Roman army on open plains with a Carthaginian army three steps away,
   * out of its sight: the state, and the path from the Roman army's tile to
   * the hidden army's.
   */
  function hiddenAhead(): { state: GameState; path: string[] } {
    const start = { ...newGame(), armies: {}, scouts: {}, watchtowers: {} };
    const sight = visibleTiles(ctx, start, "rome");
    const plains = (t: string) => start.tiles[t].terrain === "plains" && !cityAt(start, t) && !sight.has(t);
    const step = (t: string, not: string[]) =>
      ctx.topology.neighbors(t).filter((n) => ctx.topology.distance(t, n) === 1 && plains(n) && !not.includes(n));
    for (const a of ctx.topology.allTiles().filter(plains)) {
      // A straight run of plains a, b, c, d: each step one further from a.
      for (const b of step(a, [a])) {
        for (const c of step(b, [a, b]).filter((t) => ctx.topology.distance(a, t) === 2)) {
          for (const d of step(c, [a, b, c]).filter((t) => ctx.topology.distance(a, t) === 3)) {
            const state: GameState = {
              ...start,
              armies: {
                mine: { id: "mine", owner: "rome", tile: a, destination: null, regiments: [spearmen("m1")] },
                hidden: { id: "hidden", owner: "carthage", tile: d, destination: null, regiments: [spearmen("h1")] },
              },
            };
            if (!visibleTiles(ctx, state, "rome").has(d)) return { state, path: [a, b, c, d] };
          }
        }
      }
    }
    throw new Error("no open plains for the test");
  }

  it("stops the move where the hidden army's zone of control begins, and reveals it", () => {
    const { state, path } = hiddenAhead();
    const [, , beside, hidden] = path;
    const moved = applyAction(ctx, state, "rome", { type: "moveArmy", armyId: "mine", regimentIds: ["m1"], to: hidden });
    assert.ok(moved.ok, moved.ok ? "" : moved.reason);
    const mine = moved.state.armies.mine;
    assert.ok(ctx.topology.neighbors(hidden).includes(mine.tile), `stopped at ${mine.tile}, next to the hidden army (planned via ${beside})`);
    assert.ok(mine.regiments[0].pinned, "pinned in its zone of control");
    assert.ok(visibleTiles(ctx, moved.state, "rome").has(hidden), "the hidden army is now in sight");
  });

  it("still refuses a move that isn't in reach even as the army sees it", () => {
    const { state } = hiddenAhead();
    const far = ctx.topology.allTiles().find((t) => ctx.topology.distance(state.armies.mine.tile, t) > 20)!;
    assert.equal(applyAction(ctx, state, "rome", { type: "moveArmy", armyId: "mine", regimentIds: ["m1"], to: far }).ok, false);
  });
});
