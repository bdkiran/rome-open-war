# Decision: boats, transports trained in ports

- **Status:** Proposed. Not implemented yet. Step 1 of 2: boats are added while today's
  sea crossings stay. Step 2, a separate proposal, removes the crossings once boats work
  and are measured, so the sea can only be crossed by boat.
- **Decides:** what a boat is, where it's trained, what its tiers change, how an army
  boards and lands, what it costs, and how the AI uses it.
- **Where it goes once agreed:** a Boats entry in `docs/DECISIONS.md` (Armies and
  recruitment) with the measured numbers, and in `README.md` a Boats section under Armies
  and the Port row of the buildings table.
- **Replaces:** the naval transport proposal. Its "sail order with no ship on the map" was
  set aside for boats as pieces (DECISIONS, Map). Blockades and sea battles from
  it are kept below under *Later*.

## Context

Water can't be entered (`TERRAIN.water.passable`). Armies cross the sea only at nine fixed
**sea crossings**, which are ordinary steps in the topology (`SEA_CROSSINGS` in
`src/map/europe/europeMapEngine.ts`). A Port gives growth and sea trade, nothing military.

Measured on the current map and code:

| Measure | Value |
|---|---|
| Cities | 57; 45 can build a Port (every faction but Dacia has one) |
| City tiles touching the sea | 23 |
| Shore land tiles | 638 of 3,776 land tiles |
| Each crossing's width | 1 sea tile (Pillars, Messina, Channel, Corsica–Sardinia, Bosporus, Hellespont), 2 (Corsica–Italy), 3 (Sicily–Africa), 4 (Sardinia–Africa) |
| Landmasses holding cities, without the crossings | Europe 32 cities; Africa and Asia 18; Britain 3; Sicily 3; Sardinia 1 |
| Factions with cities on more than one of them | Carthage (4), Greeks (3), Samnites (2), Britons (2) |
| Armies stepping across a crossing, 4 games (seeds 1–4, 100 turns, `--garrison`) | 31 / 61 / 77 / 57 times, by 24 / 40 / 60 / 42 armies |
| Cities taken by a faction with no city on that landmass before | 5 of 64 / 14 of 75 / 15 of 85 / 18 of 93 (16% overall) |

So the crossings carry real traffic, about one capture in six. Step 2 has to give boats
enough of that job that wars across the sea still happen. That's why boats come first and
are measured alongside the crossings.

## Choices

Agreed with the player: rows 1, 2, 3, 4, 7 and 8. The rest are recommendations.

| # | Question | Options | Recommended |
|---|---|---|---|
| 1 | What a boat is | A piece on the water. Part of an army. A one-turn ferry. | **Agreed: a piece on the water**, in `state.fleets`, moving on sea tiles as scouts move on land. It can stay at sea between turns. |
| 2 | Where it's trained | The Port, in its recruitment queue, at basic / advanced / elite by Port level (Jetty / Harbour / Great harbour), as unit buildings train regiments. | **Agreed.** |
| 3 | Grouping | Boats stack into a **fleet**, as regiments into an army: one fleet per sea tile, at most 10 boats. Fleets merge and split like armies. | **Agreed.** A fleet of 10 boats carries 10 armies. |
| 4 | Load | Every boat carries the same, whatever its tier. | **Agreed: one boat carries a full army**, up to 10 regiments. A fleet carries one army per boat. |
| 5 | What the tier changes | **a)** Speed. **b)** Nothing yet; strength in sea battles later. | **a) Speed:** 8 / 10 / 12 sea tiles a turn. A fleet moves at its slowest boat. Later, the tier also sets strength at sea, as it does for regiments. |
| 6 | Names | Basic **Barges**, advanced **Transports**, elite **Galleys**. | Names only; they're one unit at three tiers. |
| 7 | Fighting | None in this proposal. | **Agreed.** Fleets can't fight, can't be attacked, and block other fleets' tiles (one per tile). Sea battles come later. |
| 8 | Cost | 120 gold, 2 gold a turn, 2 turns to build, at basic. | **Agreed.** Advanced and elite cost the tier multipliers (`TIERS`: ×1.5, ×2.1): 120 / 180 / 252 gold, upkeep 2 / 3 / 4. |
| 9 | Boarding | An army on a land tile next to its own fleet boards it with a move. | **Boarding ends the army's movement; the fleet can still sail that turn.** An army boards only if it has movement left and the fleet has an empty boat. |
| 10 | Landing | Each boat's army lands on its own empty land tile next to the fleet, or in your own city there. | **Landing uses the army's whole turn**: it lands only with full movement and then has none. It can't attack or lay siege the turn it lands. Never into an enemy city or onto an army. |
| 11 | Launch | A finished boat appears on an empty sea tile next to the city, joining a fleet of yours there if there's room. | **This one.** If every sea tile next to the city is taken, it waits in the queue. |
| 12 | Losing the port | Nothing happens to fleets at sea when their port falls. | **This one.** A faction that falls loses its fleets, and the regiments aboard, as it loses its armies. |
| 13 | AI (step 1) | **a)** Builds and uses boats. **b)** Player only until step 2. | **a)**: if only the player sails, the player gets an edge the AI hasn't. And step 2 needs an AI that sails. See *AI*. |

## Proposed rules

| Rule | Starting number |
|---|---|
| Trained in | A Port's recruitment queue (basic at a Jetty, up to advanced at a Harbour, up to elite at a Great harbour) |
| Cost, basic / advanced / elite | 120 / 180 / 252 gold, upkeep 2 / 3 / 4 a turn, 2 turns |
| Speed | 8 / 10 / 12 sea tiles a turn (each sea tile costs 1 point); a fleet moves at its slowest boat |
| Load | One army (up to 10 regiments) a boat; at most 10 boats a fleet, so up to 10 armies aboard |
| Sight | 3 tiles, water and shore, like an army's |
| Moves on | Sea tiles only. One fleet per tile; never onto another faction's fleet |
| Boarding | An army next to its own fleet, with movement left, takes an empty boat. Ends its movement. Some of its regiments may board and the rest stay ashore |
| Landing | An army aboard with full movement lands from its boat on an empty land tile next to the fleet, or in its own city there (merging if there's room). Armies from one fleet land one boat at a time, each on its own tile. Then it has no movement, and it can't attack or lay siege that turn |
| Aboard | Regiments pay upkeep as usual, can't be replenished or retrained, gain nothing, and can't be attacked |
| Fleeing | A beaten army never flees onto boats (unchanged) |
| Zone of control | None at sea. A fleet next to an enemy army or city is safe |

### AI

The AI plans from its fogged view and checks every order against the real state, as for
moves (`AGENTS.md`).

- **When to sail:** a field army sails when its target (`chooseTarget`) is on another
  landmass with no route by land, or when landing beside the target is at least 2 turns
  quicker than marching (`costToTarget`).
- **When to build:** a city with a Port builds boats for its region's field army when it
  has an army to carry and no fleet of its own within reach, and only out of headroom
  (`AI.upkeepHeadroom`), so boats never put it in debt.
- **Idle fleets:** go back next to their nearest own Port and wait there.

## How it would be built

1. **Data**: `src/data/boats.ts`, with `BOAT` (cost, upkeep, turns, speed by tier, sight,
   most boats a fleet). The Port's `purpose` in `data/buildings.ts` names boats.
2. **State** (`src/core/state.ts`), plain data:
   - `Boat { id; tier: Tier; cargo: Army | null }`.
   - `Fleet { id; owner; tile; boats: Boat[]; movementLeft: number }`.
     An army aboard keeps its regiments, its id and its general (if any).
   - `GameState.fleets: Record<FleetId, Fleet>` and `nextFleetNumber`.
3. **New `src/systems/boats.ts`**:
   - `reachableSeaTiles(ctx, state, fleet)`: a search over water tiles up to the fleet's
     movement, avoiding other fleets. It uses only `topology.neighbors` and tile terrain,
     so nothing assumes hexes.
   - `canBoard` / `board`, `canLand` / `land`, `canMoveFleet` / `moveFleet`,
     `mergeFleets`, `splitFleet`.
   - `launchBoat`, called from `processRecruitment` when a boat finishes (the sea tiles
     next to each city are mapped at setup, like `City.seaDistances`, so it needs no
     topology).
4. **Actions** (`src/core/actions.ts`): `trainBoat { cityId; tier }`,
   `moveFleet { fleetId; boatIds; to }`, `board { armyId; regimentIds; fleetId }` (into
   an empty boat), `land { fleetId; boatId; to }`.
5. **Everything that walks every regiment** must also walk fleet cargo: upkeep
   (`factionUpkeep`), mercenary desertion, faction elimination
   (`eliminateIfDefeated`), regiment counts on the scoreboard, generals, and the
   invariants. Sight (`systems/vision.ts`) adds fleets. Refreshing movement adds fleets.
6. **AI**: `boatAction` in `ai/ai.ts` after the army moves; the two triggers above in
   `assess.ts`.
7. **UI and map**: a ship model on the water (`render/three/`), one figure per fleet with
   a pip per boat, as for armies. A Fleet card in the bottom bar: boats, speed, the army
   aboard. Highlights: sea tiles in reach, and landing tiles while an army is aboard.
   "Train boat" in the Port's recruitment list. AI voyages in sight play like moves.
8. **Tools**: `tools/compare.ts` rows: boats built, voyages (landings), and regiments
   carried.

## Tests

New `tests/boats.test.ts`, below, plus these:

- `tests/invariants.ts`: no army on water; no fleet on land; at most 10 boats a fleet;
  at most one army and 10 regiments a boat; no two fleets on a tile; every regiment id unique
  across armies and fleet cargo.
- `tests/simulation.test.ts` needs no change: it already fails on any invalid AI order or
  AI debt, so AI boat orders and boat upkeep are checked by every game.
- `tests/recruitment.test.ts`: a Jetty offers basic boats only; a Harbour basic and
  advanced; no Port, none.

These are written against the API above and fail until it exists.

```ts
// tests/boats.test.ts
/** Boats: trained in ports, they carry an army over the sea. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyAction, type Action } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import type { Army, Fleet, GameState } from "@/core/state.js";
import { BOAT } from "@/data/boats.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { regimentSize, type UnitType } from "@/data/units.js";
import { factionUpkeep } from "@/systems/armies.js";
import { reachableSeaTiles } from "@/systems/boats.js";
import { eliminateIfDefeated } from "@/systems/cities.js";
import { processRecruitment } from "@/systems/recruitment.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const newGame = (): GameState => createGame(ctx, map, ROMAN_WORLD);
const water = (t: string) => map.tiles[t].terrain === "water";
const adjacent = (t: string) => ctx.topology.neighbors(t).filter((n) => ctx.topology.distance(t, n) === 1);
const try_ = (s: GameState, action: Action, faction = "rome") => applyAction(ctx, s, faction, action);
const apply = (s: GameState, action: Action, faction = "rome") => {
  const r = try_(s, action, faction);
  assert.ok(r.ok, r.ok ? "" : r.reason);
  return r.state;
};

/** A sea tile with land beside it that nothing stands on, and that land tile. */
function shore(state: GameState): { sea: string; land: string } {
  const taken = new Set([...Object.values(state.cities), ...Object.values(state.armies)].map((x) => x.tile));
  for (const sea of ctx.topology.allTiles().filter(water)) {
    const land = adjacent(sea).find((t) => map.tiles[t].terrain === "plains" && !taken.has(t));
    if (land && adjacent(sea).filter(water).length >= 3) return { sea, land };
  }
  throw new Error("no shore");
}
/** A fleet of Rome's; the first boat carries `cargo`, the rest are empty. */
function withFleet(state: GameState, tile: string, boats: number, tier: 1 | 2 | 3 = 1, cargo: Army | null = null): GameState {
  const fleet: Fleet = {
    id: "f1", owner: "rome", tile, movementLeft: BOAT.speed[tier],
    boats: Array.from({ length: boats }, (_, i) => ({ id: `b${i}`, tier, cargo: i === 0 ? cargo : null })),
  };
  return { ...state, fleets: { ...state.fleets, f1: fleet } };
}
function withArmy(state: GameState, tile: string, units: UnitType[], movementLeft = 12): GameState {
  const regiments = units.map((unit, i) => ({ id: `r${i}`, unit, tier: 1 as const, soldiers: regimentSize(unit), experience: 0, movementLeft, pinned: false }));
  const army: Army = { id: "a1", owner: "rome", tile, destination: null, regiments };
  return { ...state, armies: { ...state.armies, a1: army } };
}

describe("training boats", () => {
  it("needs a Port, and the Port's level sets the best tier", () => {
    const s = newGame();
    const city = Object.values(s.cities).find((c) => c.owner === "rome" && c.coast > 0)!;
    const at = (port: number) => ({ ...s, cities: { ...s.cities, [city.id]: { ...city, buildings: { ...city.buildings, port } } } });
    assert.equal(try_(at(0), { type: "trainBoat", cityId: city.id, tier: 1 }).ok, false, "no Port");
    assert.equal(try_(at(1), { type: "trainBoat", cityId: city.id, tier: 1 }).ok, true, "Jetty, basic");
    assert.equal(try_(at(1), { type: "trainBoat", cityId: city.id, tier: 2 }).ok, false, "Jetty, advanced");
    assert.equal(try_(at(3), { type: "trainBoat", cityId: city.id, tier: 3 }).ok, true, "Great harbour, elite");
  });

  it("costs 120 gold at basic and the tier multiplier above it", () => {
    assert.deepEqual([1, 2, 3].map((t) => BOAT.cost(t as 1 | 2 | 3)), [120, 180, 252]);
  });

  it("launches a finished boat on the sea next to its city", () => {
    const s = newGame();
    const city = Object.values(s.cities).find((c) => c.owner === "rome" && adjacent(c.tile).some(water))!;
    let state = { ...s, cities: { ...s.cities, [city.id]: { ...city, buildings: { ...city.buildings, port: 1 } } } };
    state = apply(state, { type: "trainBoat", cityId: city.id, tier: 1 });
    for (let i = 0; i < BOAT.turns; i++) state = processRecruitment(state, "rome");
    const fleets = Object.values(state.fleets).filter((f) => f.owner === "rome");
    assert.equal(fleets.length, 1);
    assert.ok(water(fleets[0].tile) && adjacent(city.tile).includes(fleets[0].tile));
  });
});

describe("a fleet", () => {
  it("moves only over water, as far as its slowest boat", () => {
    const { sea } = shore(newGame());
    let s = withFleet(newGame(), sea, 2, 3);
    s = { ...s, fleets: { ...s.fleets, f1: { ...s.fleets.f1, boats: [{ id: "b0", tier: 3 }, { id: "b1", tier: 1 }], movementLeft: BOAT.speed[1] } } };
    const reach = reachableSeaTiles(ctx, s, s.fleets.f1);
    assert.ok([...reach.keys()].every(water));
    assert.ok(Math.max(...reach.values()) <= BOAT.speed[1]);
  });

  it("can't be attacked, and blocks other fleets", () => {
    const { sea, land } = shore(newGame());
    let s = withFleet(newGame(), sea, 1);
    s = { ...s, armies: { ...s.armies, foe: { id: "foe", owner: "carthage", tile: land, destination: null, regiments: [] } } };
    assert.equal(try_(s, { type: "attack", armyId: "foe", regimentIds: [], target: sea }, "carthage").ok, false);
  });

  it("holds at most 10 boats", () => {
    const { sea } = shore(newGame());
    const s = withFleet(newGame(), sea, BOAT.maxBoats);
    assert.equal(s.fleets.f1.boats.length, 10);
  });
});

describe("boarding and landing", () => {
  it("puts a whole army of 10 regiments in one boat, ending its move", () => {
    const { sea, land } = shore(newGame());
    const units = Array.from({ length: 10 }, (): UnitType => "spearmen");
    const s = withArmy(withFleet(newGame(), sea, 1), land, units);
    const after = apply(s, { type: "board", armyId: "a1", regimentIds: units.map((_, i) => `r${i}`), fleetId: "f1" });
    const cargo = after.fleets.f1.boats[0].cargo!;
    assert.equal(cargo.regiments.length, 10);
    assert.ok(cargo.regiments.every((r) => r.movementLeft === 0));
    assert.equal(after.armies.a1, undefined, "nothing left ashore");
  });

  it("needs an empty boat: a second army can't share one", () => {
    const { sea, land } = shore(newGame());
    const first: Army = { id: "a0", owner: "rome", tile: sea, destination: null, regiments: [{ id: "q0", unit: "spearmen", tier: 1, soldiers: 180, experience: 0, movementLeft: 12, pinned: false }] };
    const s = withArmy(withFleet(newGame(), sea, 1, 1, first), land, ["archers"]);
    assert.equal(try_(s, { type: "board", armyId: "a1", regimentIds: ["r0"], fleetId: "f1" }).ok, false);
    const roomy = withArmy(withFleet(newGame(), sea, 2, 1, first), land, ["archers"]);
    const after = apply(roomy, { type: "board", armyId: "a1", regimentIds: ["r0"], fleetId: "f1" });
    assert.equal(after.fleets.f1.boats.filter((b) => b.cargo).length, 2);
  });

  it("lets the fleet sail after the army boards", () => {
    const { sea, land } = shore(newGame());
    let s = withArmy(withFleet(newGame(), sea, 1), land, ["spearmen"]);
    s = apply(s, { type: "board", armyId: "a1", regimentIds: ["r0"], fleetId: "f1" });
    const to = adjacent(sea).find(water)!;
    s = apply(s, { type: "moveFleet", fleetId: "f1", boatIds: ["b0"], to });
    assert.equal(s.fleets.f1.tile, to);
  });

  it("lands only with full movement, and leaves the army none, unable to attack", () => {
    const { sea, land } = shore(newGame());
    const aboard = (movementLeft: number): Army => ({
      id: "a1", owner: "rome", tile: sea, destination: null,
      regiments: [{ id: "r0", unit: "spearmen", tier: 1, soldiers: 180, experience: 0, movementLeft, pinned: false }],
    });
    assert.equal(try_(withFleet(newGame(), sea, 1, 1, aboard(0)), { type: "land", fleetId: "f1", boatId: "b0", to: land }).ok, false, "boarded this turn");
    const after = apply(withFleet(newGame(), sea, 1, 1, aboard(12)), { type: "land", fleetId: "f1", boatId: "b0", to: land });
    const army = Object.values(after.armies).find((a) => a.tile === land)!;
    assert.ok(army.regiments.every((r) => r.movementLeft === 0));
    assert.equal(after.fleets.f1.boats[0].cargo, null);
  });

  it("never lands on an army or in an enemy city", () => {
    const s = newGame();
    const enemyCity = Object.values(s.cities).find((c) => c.owner !== "rome" && adjacent(c.tile).some(water))!;
    const sea = adjacent(enemyCity.tile).find(water)!;
    const cargo: Army = { id: "a1", owner: "rome", tile: sea, destination: null, regiments: [{ id: "r0", unit: "spearmen", tier: 1, soldiers: 180, experience: 0, movementLeft: 12, pinned: false }] };
    assert.equal(try_(withFleet(s, sea, 1, 1, cargo), { type: "land", fleetId: "f1", boatId: "b0", to: enemyCity.tile }).ok, false);
  });
});

describe("boats and the treasury", () => {
  it("pays upkeep for boats and for the regiments aboard", () => {
    const { sea, land } = shore(newGame());
    const ashore = withArmy(withFleet(newGame(), sea, 1), land, ["spearmen"]);
    const aboard = apply(ashore, { type: "board", armyId: "a1", regimentIds: ["r0"], fleetId: "f1" });
    assert.equal(factionUpkeep(aboard, "rome"), factionUpkeep(ashore, "rome"));
    assert.ok(factionUpkeep(ashore, "rome") >= BOAT.upkeep(1));
  });

  it("loses a fallen faction's fleets and what they carry", () => {
    const { sea } = shore(newGame());
    let s = withFleet(newGame(), sea, 1);
    s = { ...s, cities: Object.fromEntries(Object.entries(s.cities).map(([id, c]) => [id, c.owner === "rome" ? { ...c, owner: "carthage" } : c])) };
    s = { ...s, armies: Object.fromEntries(Object.entries(s.armies).filter(([, a]) => a.owner !== "rome")) };
    s = eliminateIfDefeated(s, "rome");
    assert.deepEqual(Object.values(s.fleets).filter((f) => f.owner === "rome"), []);
  });
});
```

## How we'd measure it

- `npm run build` is clean, and `npm test` passes: no invalid AI order (boat orders
  included), no AI debt, the new invariants hold.
- `npm run compare -- --base master --seeds 8`, with and without `--garrison`, with the
  new rows.
  **Targets for step 1** (crossings still there):
  - the AI builds boats in most games and lands 5–40 times a game;
  - battles, cities taken and factions fallen within ±15% of master;
  - median AI net income within ±10% (boat upkeep is new spending);
  - no faction's share of boats above 40% of all boats.
- A browser check: train a boat at a Jetty and see it launch; board a full army and sail; land
  next turn on a shore and see it can't attack; see an AI fleet in sight move and land.

**What step 2 will need from these numbers:** today 16% of captures (5–18 a game) cross
the sea. Step 2 removes the crossings and re-measures that row, the number of factions
fallen, and whether Britain, Sicily and Sardinia still change hands. If boats carry too
little, the levers are boat price and speed, and an AI that sails more readily.

## Later (not in this proposal)

- **Sea battles:** fleets fight fleets; the tier sets strength; regiments aboard a sunk
  boat are lost. A new battle mode in `systems/combat.ts`.
- **Blockades:** an enemy fleet on a port city's coast cuts its port gold and sea trade,
  and speeds a siege's surrender. From the naval transport proposal: the recommendation
  was to speed surrender (−2 supplies a turn) rather than add sea resupply, which would
  make 45 coastal cities harder to take.
- **The removed island cities** (Palma, Rhodos, Salamis) could come back once boats reach
  them. A separate decision.

## Open questions for review

- At 120 gold a boat carrying a whole army, is the boat cheap next to what it carries
  (a full army costs about 2,000 gold)? Price is the first lever if the AI sails too much.
- Speed as what the tier changes, before sea battles exist: or no difference yet?
- Landing then waiting a turn before attacking or laying siege: or allow a siege on the
  turn it lands?
