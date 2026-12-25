/** Opinions and reputation: who thinks what of whom after each deed, how it fades, and what the AI does about it. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyAction } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { allied, atWar, NO_RELATION, pairKey, trading, type GameState, type Relation, type TreatyKind } from "@/core/state.js";
import { nextAction } from "@/ai/ai.js";
import { neighboursOf, warTargets } from "@/ai/assess.js";
import { DIPLOMACY } from "@/data/diplomacy.js";
import { OPINIONS } from "@/data/opinions.js";
import { settleCity } from "@/systems/conquest.js";
import { answer, breaksFaith, startWar } from "@/systems/diplomacy.js";
import { driftOpinions, leaderOf, opinionOf, reputationOf, thankHelper, viewOf } from "@/systems/opinions.js";
import { BARE_WORLD } from "./bareWorld.js";

const map = BARE_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const start: GameState = createGame(ctx, map, BARE_WORLD);
const relate = (s: GameState, a: string, b: string, change: Partial<Relation>): GameState => ({
  ...s,
  relations: { ...s.relations, [pairKey(a, b)]: { ...(s.relations[pairKey(a, b)] ?? NO_RELATION), ...change } },
});
const sign = (s: GameState, from: string, to: string, kind: TreatyKind): GameState =>
  answer({ ...s, offers: [{ id: 1, from, to, kind, logId: 0 }] }, 1, true);
const rounds = (s: GameState, n: number): GameState => (n === 0 ? s : rounds(driftOpinions(s), n - 1));
const turnOf = (s: GameState, faction: string): GameState => ({ ...s, currentFactionIndex: s.factions.findIndex((f) => f.id === faction) });
const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual}, not ${expected}`);

describe("opinions", () => {
  it("fall on the wronged side only, less each time, and touch its allies and enemies", () => {
    let s = sign(start, "carthage", "numidia", "alliance");
    s = relate(s, "ptolemaic", "carthage", { war: true });
    s = startWar(s, "rome", "carthage");
    near(opinionOf(s, "carthage", "rome"), -100 * OPINIONS.attacked);
    assert.equal(opinionOf(s, "rome", "carthage"), 0);
    near(opinionOf(s, "numidia", "rome"), -100 * OPINIONS.onlookers);
    near(opinionOf(s, "ptolemaic", "rome"), 100 * OPINIONS.onlookers);
    assert.equal(opinionOf(s, "macedon", "rome"), 0);
    assert.equal(reputationOf(s, "rome"), 0, "an ordinary war costs no reputation");
    near(opinionOf(startWar(relate(start, "rome", "carthage", { opinion: { carthage: -80 } }), "rome", "carthage"), "carthage", "rome"), -84);
  });

  it("rise on both sides with a pact, on signing and each round after", () => {
    const s = sign(sign(start, "rome", "carthage", "trade"), "rome", "carthage", "alliance");
    const signed = OPINIONS.tradeSigned + OPINIONS.allianceSigned;
    assert.equal(opinionOf(s, "rome", "carthage"), signed);
    assert.equal(opinionOf(s, "carthage", "rome"), signed);
    const later = rounds(s, 50);
    assert.ok(opinionOf(later, "carthage", "rome") > signed);
    assert.ok(opinionOf(rounds(later, 300), "carthage", "rome") < 100);
  });

  it("fade toward 0 with nothing signed", () => {
    const s = relate(start, "rome", "carthage", { opinion: { carthage: -50, rome: 50 } });
    near(opinionOf(rounds(s, 1), "carthage", "rome"), -50 * (1 - OPINIONS.fade));
    near(opinionOf(rounds(s, 1), "rome", "carthage"), 50 * (1 - OPINIONS.fade));
  });

  it("of the leader fall each round, and the leader's own don't", () => {
    const ids = Object.keys(start.cities);
    const s = { ...start, cities: Object.fromEntries(ids.map((id, i) => [id, i < 12 ? { ...start.cities[id], owner: "carthage" } : start.cities[id]])) };
    assert.equal(leaderOf(s), "carthage");
    const next = rounds(s, 1);
    assert.ok(opinionOf(next, "macedon", "carthage") < 0);
    assert.equal(opinionOf(next, "carthage", "macedon"), 0);
    assert.equal(opinionOf(next, "macedon", "greeks"), 0);
  });

  it("rise for an ally who fought beside you, with a little from your other allies", () => {
    let s = sign(sign(start, "carthage", "numidia", "alliance"), "carthage", "ptolemaic", "alliance");
    s = thankHelper(s, "numidia", "carthage");
    assert.equal(opinionOf(s, "carthage", "numidia"), OPINIONS.allianceSigned + OPINIONS.helpedAlly);
    assert.equal(opinionOf(s, "numidia", "carthage"), OPINIONS.allianceSigned);
    near(opinionOf(s, "ptolemaic", "numidia"), 100 * OPINIONS.helpedAllysAllies);
    assert.equal(reputationOf(s, "numidia"), OPINIONS.reputation.helpedAlly);
  });
});

describe("reputation", () => {
  it("falls when faith is broken, counts with everyone, and heals slowly", () => {
    const s = startWar(sign(start, "rome", "carthage", "trade"), "rome", "carthage");
    assert.equal(reputationOf(s, "rome"), OPINIONS.reputation.brokeFaith);
    assert.equal(viewOf(s, "macedon", "rome"), OPINIONS.reputation.brokeFaith);
    assert.ok(opinionOf(s, "carthage", "rome") < opinionOf(startWar(start, "rome", "carthage"), "carthage", "rome"), "betrayal is worse than an attack");
    const later = reputationOf(rounds(s, 50), "rome");
    assert.ok(later > OPINIONS.reputation.brokeFaith / 2 && later < 0, `${later} after 50 rounds`);
  });

  it("falls with a harsh fate for a city, not with occupying it", () => {
    const city = Object.values(start.cities).find((c) => c.owner === "rome")!;
    for (const choice of ["occupy", "enslave", "exterminate"] as const) {
      assert.equal(reputationOf(settleCity(start, "rome", city.id, choice), "rome"), OPINIONS.reputation[choice]);
    }
  });
});

describe("ending a pact", () => {
  const pact = sign(sign(start, "rome", "carthage", "trade"), "rome", "carthage", "alliance");
  const end = (s: GameState) => applyAction(ctx, turnOf(s, "rome"), "rome", { type: "endPact", with: "carthage" });

  it("ends the alliance and the trade pact at no cost, and only when there is one", () => {
    const r = end(pact);
    assert.ok(r.ok);
    assert.equal(allied(r.state, "rome", "carthage") || trading(r.state, "rome", "carthage"), false);
    assert.equal(opinionOf(r.state, "carthage", "rome"), opinionOf(pact, "carthage", "rome"));
    assert.equal(reputationOf(r.state, "rome"), 0);
    assert.equal(end(start).ok, false);
  });

  it("still makes an attack within the truce a breach of faith", () => {
    const r = end(pact);
    assert.ok(r.ok);
    const after = (turns: number) => breaksFaith({ ...r.state, turn: r.state.turn + turns }, "rome", "carthage");
    assert.equal(after(DIPLOMACY.pactFaithTurns - 1), true);
    assert.equal(after(DIPLOMACY.pactFaithTurns), false);
  });

  it("doesn't shorten the truce of a recent peace", () => {
    const s = sign(sign(relate(start, "rome", "carthage", { war: true }), "rome", "carthage", "peace"), "rome", "carthage", "trade");
    const r = end(s);
    assert.ok(r.ok);
    assert.equal(breaksFaith({ ...r.state, turn: s.turn + DIPLOMACY.peaceFaithTurns - 1 }, "rome", "carthage"), true);
  });
});

describe("the AI", () => {
  it("goes to war sooner with a faction it views badly, and later with one it views well", () => {
    const viewer = "carthage";
    const other = [...neighboursOf(ctx, start, viewer)][0];
    const at = (view: number) => {
      const s = relate(start, viewer, other, { opinion: { [viewer]: view } });
      const usual = DIPLOMACY.strengthToAttack(0);
      const goes = (share: number) => warTargets(ctx, s, viewer, new Map([[viewer, 10000 * share], [other, 10000]])).includes(other);
      return { hated: goes(usual * 0.55), usual: goes(usual * 1.01), liked: goes(usual * 1.55) };
    };
    assert.deepEqual(at(0), { hated: false, usual: true, liked: true });
    assert.deepEqual(at(-50), { hated: true, usual: true, liked: true });
    assert.deepEqual(at(50), { hated: false, usual: false, liked: true });
  });

  it("ends its pacts with a faction it has come to dislike, and keeps the others", () => {
    const s = sign(start, "carthage", "numidia", "trade");
    const soured = relate(s, "carthage", "numidia", { opinion: { carthage: OPINIONS.endPactAt - 1 } });
    assert.deepEqual(nextAction(ctx, turnOf(soured, "carthage"), "carthage"), { type: "endPact", with: "numidia" });
    assert.notEqual(nextAction(ctx, turnOf(s, "carthage"), "carthage").type, "endPact");
  });

  it("never thinks anything of the Rebels", () => {
    const s = rounds(startWar(start, "rome", "carthage"), 3);
    assert.equal(Object.keys(s.relations).some((k) => k.includes("rebels")), false);
    assert.equal(atWar(s, "rome", "rebels"), true);
  });
});
