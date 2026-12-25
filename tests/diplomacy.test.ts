/** Diplomacy: peace by default, wars started by attacking, alliances and trade pacts carried by diplomats. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyAction, type Action } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { allied, atWar, NO_RELATION, pairKey, trading, type GameState, type TreatyKind } from "@/core/state.js";
import { nextAction } from "@/ai/ai.js";
import { assess, neighboursOf, rivalsOf, warTargets } from "@/ai/assess.js";
import { AI } from "@/data/ai.js";
import { DIPLOMACY } from "@/data/diplomacy.js";
import { OPINIONS } from "@/data/opinions.js";
import { reputationOf } from "@/systems/opinions.js";
import { BARE_WORLD as ROMAN_WORLD } from "./bareWorld.js";
import { regimentSize, type UnitType } from "@/data/units.js";
import { zoneOfControl } from "@/systems/armies.js";
import { battleSides } from "@/systems/combat.js";
import { tradeRoutes } from "@/systems/cities.js";
import { visibleTiles } from "@/systems/vision.js";
import { endTurn } from "@/systems/turn.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const newGame = (): GameState => createGame(ctx, map, ROMAN_WORLD);
const turnOf = (s: GameState, faction: string): GameState => ({ ...s, currentFactionIndex: s.factions.findIndex((f) => f.id === faction) });
const try_ = (s: GameState, faction: string, action: Action) => applyAction(ctx, turnOf(s, faction), faction, action);
const apply = (s: GameState, faction: string, action: Action): GameState => {
  const r = try_(s, faction, action);
  assert.ok(r.ok, r.ok ? "" : r.reason);
  return r.state;
};
const free = (s: GameState, tile: string) =>
  map.tiles[tile].terrain !== "water" && ![...Object.values(s.armies), ...Object.values(s.cities)].some((x) => x.tile === tile);

/** Puts an army of `owner` next to `foe`'s first army, with movement to attack it. */
function facing(s: GameState, owner: string, foe: string): { state: GameState; armyId: string; target: string } {
  const enemy = Object.values(s.armies).find((a) => a.owner === foe)!;
  const tile = ctx.topology.neighbors(enemy.tile).find((t) => free(s, t))!;
  const regiments = (["spearmen", "spearmen", "archers"] as UnitType[]).map((unit, i) => ({
    id: `x${i}`,
    unit,
    tier: 1 as const,
    soldiers: regimentSize(unit),
    experience: 0,
    movementLeft: 12,
    pinned: false,
  }));
  return { state: { ...s, armies: { ...s.armies, x: { id: "x", owner, tile, destination: null, regiments } } }, armyId: "x", target: enemy.tile };
}
/** The attack, and the defender's answer (fight, Steady): the battle is fought. */
function attackAndFight(f: ReturnType<typeof facing>, attacker: string): GameState {
  const s = apply(f.state, attacker, { type: "attack", armyId: f.armyId, regimentIds: ["x0", "x1", "x2"], target: f.target });
  if (!s.pendingAttack) return s;
  const r = applyAction(ctx, s, s.pendingAttack.defender, { type: "answerAttack", choice: "fight" });
  assert.ok(r.ok, r.ok ? "" : r.reason);
  return r.state.pendingAttack ? apply(r.state, attacker, { type: "pressAttack", stance: "steady" }) : r.state;
}
/** Puts a diplomat of `from` in `to`'s territory (next to its capital). */
function envoy(s: GameState, from: string, to: string): { state: GameState; diplomatId: string } {
  const capital = Object.values(s.cities).find((c) => c.owner === to && c.isCapital)!;
  const tile = ctx.topology.neighbors(capital.tile).find((t) => s.territory[t]?.owner === to)!;
  const id = `d-${from}-${to}`;
  return { state: { ...s, diplomats: { ...s.diplomats, [id]: { id, owner: from, tile, movementLeft: 0 } } }, diplomatId: id };
}
const offer = (s: GameState, from: string, to: string, kind: TreatyKind) => {
  const e = envoy(s, from, to);
  return apply(e.state, from, { type: "proposeTreaty", diplomatId: e.diplomatId, to, kind });
};
const sign = (s: GameState, from: string, to: string, kind: TreatyKind) => {
  const offered = offer(s, from, to, kind);
  return apply(offered, to, { type: "answerOffer", offerId: offered.offers.at(-1)!.id, accept: true });
};

describe("at the start", () => {
  it("has every faction at peace with every other, and rebels at war with all", () => {
    const s = newGame();
    const ids = s.factions.map((f) => f.id).filter((f) => f !== "rebels");
    for (const a of ids) for (const b of ids) if (a !== b) assert.equal(atWar(s, a, b), false, `${a} and ${b}`);
    for (const a of ids) assert.equal(atWar(s, a, "rebels"), true);
  });

  it("gives every faction a diplomat in its capital", () => {
    const s = newGame();
    for (const f of s.factions.filter((f) => f.id !== "rebels")) {
      const capital = Object.values(s.cities).find((c) => c.owner === f.id && c.isCapital)!;
      assert.ok(Object.values(s.diplomats).some((d) => d.owner === f.id && d.tile === capital.tile), f.id);
    }
  });

  it("puts out no zone of control between factions at peace, but does at war", () => {
    const f = facing(newGame(), "rome", "carthage");
    const carthaginians = Object.values(f.state.armies).filter((a) => a.owner === "carthage");
    const around = new Set(carthaginians.flatMap((a) => ctx.topology.neighbors(a.tile)));
    const zone = zoneOfControl(ctx, f.state, "rome");
    assert.equal([...around].some((t) => zone.has(t)), false);
    const war = attackAndFight(f, "rome");
    assert.ok([...around].some((t) => zoneOfControl(ctx, war, "rome").has(t)));
  });
});

describe("starting a war", () => {
  it("needs no declaration: an attack on a faction at peace starts it at once", () => {
    const f = facing(newGame(), "rome", "carthage");
    const s = attackAndFight(f, "rome");
    assert.equal(atWar(s, "rome", "carthage"), true);
    assert.ok(s.battles.some((b) => b.attacker === "rome" && b.defender === "carthage"), "the battle was fought the same turn");
  });

  it("brings the target's allies into the war", () => {
    const f = facing(sign(newGame(), "carthage", "numidia", "alliance"), "rome", "carthage");
    assert.equal(allied(f.state, "carthage", "numidia"), true);
    const s = attackAndFight(f, "rome");
    assert.equal(atWar(s, "rome", "numidia"), true);
    assert.equal(allied(s, "carthage", "numidia"), true, "the alliance holds");
  });

  it("brings an ally's army next to the battle in on the defenders' side", () => {
    let f = facing(sign(newGame(), "carthage", "numidia", "alliance"), "rome", "carthage");
    const tile = ctx.topology.neighbors(f.target).find((t) => free(f.state, t))!;
    const regiments = [{ id: "n0", unit: "cavalry" as const, tier: 1 as const, soldiers: regimentSize("cavalry"), experience: 0, movementLeft: 16, pinned: false }];
    f = { ...f, state: { ...f.state, armies: { ...f.state.armies, n: { id: "n", owner: "numidia", tile, destination: null, regiments } } } };
    const s = attackAndFight(f, "rome");
    assert.deepEqual(s.battles.at(-1)!.defenderAllies, ["numidia"]);
  });

  it("doesn't drag an attacker's ally into a war: it joins only if already at war with the defender", () => {
    let s = sign(newGame(), "rome", "samnites", "alliance");
    const f = facing(s, "rome", "carthage");
    const tile = ctx.topology.neighbors(f.state.armies.x.tile).find((t) => free(f.state, t))!;
    const regiments = [{ id: "s0", unit: "spearmen" as const, tier: 1 as const, soldiers: regimentSize("spearmen"), experience: 0, movementLeft: 12, pinned: false }];
    s = { ...f.state, armies: { ...f.state.armies, sam: { id: "sam", owner: "samnites", tile, destination: null, regiments } } };
    const atPeace = battleSides(ctx, s, s.armies.x, ["x0", "x1", "x2"], f.target);
    assert.equal(atPeace.attackers.some((a) => a.army.owner === "samnites"), false);
    const key = pairKey("samnites", "carthage");
    const enemies = { ...s, relations: { ...s.relations, [key]: { war: true, alliance: false, trade: false, opinion: {}, truceUntil: 0, quietUntil: 0, cityLost: {} } } };
    const atWarToo = battleSides(ctx, enemies, enemies.armies.x, ["x0", "x1", "x2"], f.target);
    assert.equal(atWarToo.attackers.some((a) => a.army.owner === "samnites"), true);
  });

  it("ends a trade pact, and an AI won't sign with a faction that broke faith", () => {
    const f = facing(sign(newGame(), "rome", "carthage", "trade"), "rome", "carthage");
    assert.equal(trading(f.state, "rome", "carthage"), true);
    const s = attackAndFight(f, "rome");
    assert.equal(trading(s, "rome", "carthage"), false);
    assert.equal(reputationOf(s, "rome"), OPINIONS.reputation.brokeFaith);
    const offered = offer(s, "rome", "numidia", "trade");
    assert.deepEqual(nextAction(ctx, turnOf(offered, "numidia"), "numidia"), {
      type: "answerOffer",
      offerId: offered.offers.at(-1)!.id,
      accept: false,
    });
  });

  it("starts with a siege too", () => {
    let s = newGame();
    const city = Object.values(s.cities).find((c) => c.owner === "carthage" && !c.isCapital)!;
    const tile = ctx.topology.neighbors(city.tile).find((t) => free(s, t))!;
    const regiments = [{ id: "b0", unit: "spearmen" as const, tier: 1 as const, soldiers: regimentSize("spearmen"), experience: 0, movementLeft: 12, pinned: false }];
    s = { ...s, armies: { ...s.armies, b: { id: "b", owner: "rome", tile, destination: null, regiments } } };
    s = apply(s, "rome", { type: "besiege", armyId: "b", target: city.tile });
    assert.equal(atWar(s, "rome", "carthage"), true);
    assert.equal(s.cities[city.id].besiegedBy, "rome");
  });
});

describe("peace", () => {
  it("ends the war and lifts sieges between them", () => {
    let s = newGame();
    const city = Object.values(s.cities).find((c) => c.owner === "carthage" && !c.isCapital)!;
    const tile = ctx.topology.neighbors(city.tile).find((t) => free(s, t))!;
    const regiments = [{ id: "b0", unit: "spearmen" as const, tier: 1 as const, soldiers: regimentSize("spearmen"), experience: 0, movementLeft: 12, pinned: false }];
    s = { ...s, armies: { ...s.armies, b: { id: "b", owner: "rome", tile, destination: null, regiments } } };
    s = apply(s, "rome", { type: "besiege", armyId: "b", target: city.tile });
    s = sign(s, "carthage", "rome", "peace");
    assert.equal(atWar(s, "rome", "carthage"), false);
    assert.equal(s.cities[city.id].besiegedBy, null);
  });

  it("is broken by attacking soon after it is signed", () => {
    let f = facing(newGame(), "rome", "carthage");
    let s = attackAndFight(f, "rome");
    assert.equal(reputationOf(s, "rome"), 0, "the first attack broke no faith");
    s = sign(s, "rome", "carthage", "peace");
    assert.equal(atWar(s, "rome", "carthage"), false);
    f = facing(s, "rome", "carthage");
    s = attackAndFight(f, "rome");
    assert.equal(reputationOf(s, "rome"), OPINIONS.reputation.brokeFaith, `within ${DIPLOMACY.peaceFaithTurns} turns of peace`);
  });

  it("lapses an unanswered offer when the receiver's turn ends, without blocking it", () => {
    let s = offer(newGame(), "carthage", "rome", "trade");
    assert.equal(s.offers.length, 1);
    s = endTurn(ctx, turnOf(s, "rome"));
    assert.deepEqual(s.offers, []);
  });

  it("makes a refused pair wait before offering again", () => {
    const offered = offer(newGame(), "carthage", "rome", "trade");
    const refused = apply(offered, "rome", { type: "answerOffer", offerId: offered.offers[0].id, accept: false });
    const again = envoy(refused, "carthage", "rome");
    assert.equal(try_(again.state, "carthage", { type: "proposeTreaty", diplomatId: again.diplomatId, to: "rome", kind: "alliance" }).ok, false);
  });
});

describe("alliances and trade", () => {
  it("shares sight between allies", () => {
    const s = sign(newGame(), "carthage", "numidia", "alliance");
    const numidian = Object.values(s.cities).find((c) => c.owner === "numidia" && c.isCapital)!;
    assert.ok(visibleTiles(ctx, s, "carthage").has(numidian.tile));
  });

  it("lets two trade partners' cities form routes, under today's rules", () => {
    let s = newGame();
    // Rome's Capua and the Samnites' Tarentum: give every city roads, so bordering cities can trade.
    s = { ...s, cities: Object.fromEntries(Object.entries(s.cities).map(([id, c]) => [id, { ...c, buildings: { ...c.buildings, roads: 1 } }])) };
    const foreignRoutes = (st: GameState) =>
      Object.values(st.cities)
        .filter((c) => c.owner === "rome")
        .flatMap((c) => tradeRoutes(st, c))
        .filter((r) => st.cities[r.partner].owner === "samnites");
    assert.equal(foreignRoutes(s).length, 0);
    s = sign(s, "rome", "samnites", "trade");
    assert.ok(foreignRoutes(s).length > 0);
  });
});

describe("diplomats", () => {
  it("can't offer a treaty from outside the other faction's territory", () => {
    const s = newGame();
    const own = Object.values(s.diplomats).find((d) => d.owner === "rome")!;
    assert.equal(try_(s, "rome", { type: "proposeTreaty", diplomatId: own.id, to: "carthage", kind: "trade" }).ok, false);
  });

  it("can't offer peace to a faction it's not at war with", () => {
    const e = envoy(newGame(), "rome", "carthage");
    assert.equal(try_(e.state, "rome", { type: "proposeTreaty", diplomatId: e.diplomatId, to: "carthage", kind: "peace" }).ok, false);
  });

  it("can't go into another faction's city", () => {
    const e = envoy(newGame(), "rome", "carthage");
    const s = { ...e.state, diplomats: { ...e.state.diplomats, [e.diplomatId]: { ...e.state.diplomats[e.diplomatId], movementLeft: 16 } } };
    const capital = Object.values(s.cities).find((c) => c.owner === "carthage" && c.isCapital)!;
    assert.equal(try_(s, "rome", { type: "moveDiplomat", diplomatId: e.diplomatId, to: capital.tile }).ok, false);
  });
});

/** Rome with ten elite regiments in each of its cities: far stronger than any neighbour. */
function romeStrong(s: GameState): GameState {
  const armies = { ...s.armies };
  for (const city of Object.values(s.cities).filter((c) => c.owner === "rome")) {
    const garrison = Object.values(s.armies).find((a) => a.tile === city.tile)!;
    const regiments = Array.from({ length: 10 }, (_, i) => ({
      id: `big-${city.id}-${i}`,
      unit: "spearmen" as const,
      tier: 3 as const,
      soldiers: regimentSize("spearmen"),
      experience: 0,
      movementLeft: 12,
      pinned: false,
    }));
    armies[garrison.id] = { ...garrison, regiments };
  }
  return { ...s, armies };
}

describe("the AI", () => {
  it("asks for more strength for each war it's already fighting", () => {
    const bars = [0, 1, 2].map(DIPLOMACY.strengthToAttack);
    assert.ok(bars[0] < bars[1] && bars[1] < bars[2], bars.join(", "));
  });

  it("won't pick a neighbour much stronger than itself", () => {
    assert.equal(warTargets(ctx, turnOf(romeStrong(newGame()), "samnites"), "samnites").includes("rome"), false);
  });

  it("picks a much weaker neighbour", () => {
    let s = newGame();
    s = { ...s, armies: Object.fromEntries(Object.entries(s.armies).filter(([, a]) => a.owner !== "rome")) };
    assert.ok(warTargets(ctx, turnOf(s, "samnites"), "samnites").includes("rome"));
  });

  it("never picks an ally or a trade partner", () => {
    let s = newGame();
    s = { ...s, armies: Object.fromEntries(Object.entries(s.armies).filter(([, a]) => a.owner !== "rome" && a.owner !== "numidia")) };
    s = sign(sign(s, "samnites", "rome", "trade"), "carthage", "numidia", "alliance");
    assert.equal(warTargets(ctx, turnOf(s, "samnites"), "samnites").includes("rome"), false);
    assert.equal(warTargets(ctx, turnOf(s, "carthage"), "carthage").includes("numidia"), false);
  });

  it("an edge faction with nobody near counts the nearest factions as its neighbours", () => {
    // Only Scythia and three far-off factions are left on the map.
    const kept = new Set(["scythians", "rome", "carthage", "celtiberians"]);
    let s = newGame();
    s = {
      ...s,
      cities: Object.fromEntries(Object.entries(s.cities).filter(([, c]) => kept.has(c.owner))),
      territory: Object.fromEntries(Object.entries(s.territory).filter(([, t]) => kept.has(t.owner))),
    };
    const own = Object.values(s.cities).filter((c) => c.owner === "scythians");
    const gap = (id: string) =>
      Math.min(...Object.values(s.cities).filter((c) => c.owner === id).flatMap((c) => own.map((o) => ctx.topology.distance(o.tile, c.tile))));
    const others = ["rome", "carthage", "celtiberians"].sort((a, b) => gap(a) - gap(b));
    assert.ok(gap(others[0]) > AI.neighbourRadius, "the test needs Scythia to have nobody near");
    assert.deepEqual([...neighboursOf(ctx, s, "scythians")].sort(), others.slice(0, AI.nearestNeighbours).sort());
  });

  it("a faction with a neighbour gets no far-off ones", () => {
    const near = neighboursOf(ctx, newGame(), "samnites");
    assert.ok(near.has("rome"));
    assert.equal(near.has("scythians") || near.has("britons"), false);
  });

  /** Only these factions left on the map, everyone allied with the first. */
  const ringed = (first: string, ...allies: string[]) => {
    const kept = new Set([first, ...allies]);
    let s = newGame();
    s = {
      ...s,
      factions: s.factions.map((f) => (kept.has(f.id) || f.id === "rebels" ? f : { ...f, alive: false })),
      cities: Object.fromEntries(Object.entries(s.cities).filter(([, c]) => kept.has(c.owner))),
      territory: Object.fromEntries(Object.entries(s.territory).filter(([, t]) => kept.has(t.owner))),
      armies: Object.fromEntries(Object.entries(s.armies).filter(([, a]) => kept.has(a.owner))),
    };
    return allies.reduce((world, ally) => sign(world, first, ally, "alliance"), s);
  };

  /** The state just after a faction's AI ends a pact this turn, and with whom; null if it ends none. */
  const endsPact = (s: GameState, faction: string): { state: GameState; with: string } | null => {
    let next = turnOf(s, faction);
    for (let i = 0; i < 100; i++) {
      const action = nextAction(ctx, next, faction);
      if (action.type === "endTurn") return null;
      next = apply(next, faction, action);
      if (action.type === "endPact") return { state: next, with: action.with };
    }
    return null;
  };

  it("looks past its neighbours when pacts cover them all", () => {
    const s = newGame();
    const near = [...neighboursOf(ctx, s, "samnites")];
    assert.deepEqual(rivalsOf(ctx, s, "samnites").sort(), near.sort());
    const allied = near.reduce((world, id) => sign(world, "samnites", id, "alliance"), s);
    const far = rivalsOf(ctx, allied, "samnites");
    assert.equal(far.length, AI.nearestNeighbours);
    assert.equal(far.some((id) => near.includes(id)), false);
  });

  it("ends a pact only when pacts leave it nobody to fight, then builds up against that faction and won't sign again", () => {
    const s = ringed("samnites", "rome");
    assert.deepEqual(rivalsOf(ctx, s, "samnites"), []);
    const ended = endsPact(s, "samnites");
    assert.ok(ended);
    assert.equal(ended.with, "rome");
    const plan = assess(ctx, ended.state, "samnites");
    assert.equal(plan.target, null, "it doesn't break the truce");
    assert.equal(plan.prospect?.owner, "rome");
    const offered = nextAction(ctx, turnOf(offer(ended.state, "rome", "samnites", "alliance"), "samnites"), "samnites");
    assert.equal(offered.type === "answerOffer" && offered.accept, false);

    const other = ringed("samnites", "rome", "carthage");
    const open = { ...other, relations: { ...other.relations, [pairKey("samnites", "carthage")]: NO_RELATION } };
    assert.equal(endsPact(open, "samnites"), null, "Carthage is left to fight");
    const besieged = { ...open, cities: Object.fromEntries(Object.entries(open.cities).map(([id, c]) => [id, c.owner === "carthage" ? { ...c, besiegedBy: "rome" } : c])) };
    assert.equal(endsPact(besieged, "samnites"), null, "Carthage is still there, if only under someone else's siege");
  });

  it("answers every offer made to it before doing anything else", () => {
    const s = offer(newGame(), "rome", "samnites", "trade");
    const action = nextAction(ctx, turnOf(s, "samnites"), "samnites");
    assert.equal(action.type, "answerOffer");
  });

  it("never attacks a faction at peace it isn't willing to go to war with", () => {
    // Even next to a Carthaginian army, the Samnites' AI leaves a far stronger Rome alone.
    let f = facing(romeStrong(newGame()), "carthage", "rome");
    f = { ...f, state: { ...f.state, armies: { ...f.state.armies, x: { ...f.state.armies.x, owner: "samnites" } } } };
    assert.equal(warTargets(ctx, turnOf(f.state, "samnites"), "samnites").includes("rome"), false);
    for (let i = 0; i < 60; i++) {
      const action = nextAction(ctx, turnOf(f.state, "samnites"), "samnites");
      if (action.type === "endTurn") break;
      assert.notEqual(action.type === "attack" && action.target === f.target, true, "attacked Rome at peace");
      f = { ...f, state: apply(f.state, "samnites", action) };
    }
  });
});
