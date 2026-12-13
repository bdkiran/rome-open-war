# Decision: diplomacy, a world at peace until someone attacks

- **Status:** Agreed (2026-12-10), not implemented yet. The player's direction: no one is at war at
  the start; factions can then ally, attack each other, or trade. Agreed since: an attack
  needs no declaration; the AI avoids overstretching, as a weighting, not a hard rule; a
  quiet opening is fine. Diplomats (2026-12-10): they carry every treaty offer and can
  bribe a disloyal general, can't be caught, a bribed army joins the briber, and a bribe
  starts no war. Also agreed (2026-12-10): +0.5× per war is the right weight against
  overstretch; allies join each other's battles; tribute is an optional later step; and
  every remaining choice as recommended (how a war ends, trade pacts, who can sign,
  breaking faith). All choices are agreed: the proposal is ready to build, with its
  numbers to be measured.
- **Bribes built (2026-12-11)** on fixed Loyalty, the user's call (`docs/DECISIONS.md`, Diplomacy:
  bribes). Only tribute is left.
- **Built (2026-12-10), except bribes and tribute:** peace and war, alliances, trade pacts,
  diplomats, breaking faith and the AI's choices are in the game (rules in `README.md`,
  measured numbers in `docs/DECISIONS.md`, Diplomacy; the AI's war bar is 0.6 +0.3 a war,
  not 1.5 +0.5, and an AI holds one trade pact at most). Bribes wait for generals'
  Loyalty (Generals as characters); tribute stays an optional later step. Once those are
  built or dropped, delete this doc.
- **Decides:** the starting relations, how a war starts and ends, what an alliance does,
  how factions trade, and when the AI does each.
- **Where it goes once agreed:** a new Diplomacy section in `README.md`, and a Diplomacy
  entry in `docs/DECISIONS.md` (Factions) with the measured numbers. It reverses the trade
  decision "own cities only (no diplomacy: every faction is at war)" (DECISIONS, Economy
  tuning history), so that entry gets a note.

## Context

Every faction is at war with every other, all game, and nothing changes it. Each faction's
AI picks the cheapest enemy city to take (`chooseTarget` in `ai/assess.ts`), whoever owns
it. The game is called *Open War: Rome*, so making peace the default is a big shift: wars
have to be started by someone, and the AI's rule for that decides how the game plays.

## Baseline (current code: who actually fights whom)

8 games (seeds 1–4, 100 turns, with and without `--garrison`). Rebels left out.

| Measure | Value |
|---|---|
| Factions, pairs | 16 factions, 120 pairs, all at war |
| Pairs whose territories border at the start | 31 |
| Pairs that fight a battle at all in 100 turns | 33–40 of 120 |
| Neighbouring pairs that fight | 18–21 of 31: a third of neighbours never fight |
| Pairs that have fought by turn 10 / 25 | 10–13 / 17–25 |
| The turn a pair first fights, median | 17–33 (the first battle is always on turn 2) |
| Pairs where a city changed hands | 25–29 |
| Enemies each faction fights, median / most | 4–5 / 8–11 |
| Factions fallen | 4–7 |
| Neighbouring pairs where one side has 1.5× the other's soldiers (`--garrison`) | 11–15 of 29–32 at turn 10; 14–20 of 25–27 at turn 25; 14–21 of 22–26 at turn 50 |

What this tells us:

- **Today's "war with everyone" is really war with about four neighbours.** A rule that
  starts about 10–13 wars by turn 10, and 20 by turn 25, keeps the game as busy as now.
- **Strength alone can't be the trigger.** One side is 1.5× stronger in 40% of
  neighbouring pairs at turn 10 and more later. If that were enough, nearly every border
  would be at war by turn 25, which is today's game again. The trigger needs a limit on
  how many wars an AI takes on.
- **The last-standing and key-cities victories need wars to keep coming.** About 5
  factions fall per 100 turns now. Peace by default must not drop that to nothing.

## Choices

| # | Question | Options | Decision |
|---|---|---|---|
| 1 | Starting relations | Everyone at peace. | **The player's direction.** Rebels stay at war with everyone. |
| 2 | How a war starts | An attack or a siege on a faction at peace starts the war at once, with no declaration. | **Agreed.** There's no Declare war order: attacking is how a war starts. Since factions at peace put out no zone of control, an army can walk up to a border city and strike: surprise attacks are part of it. |
| 3 | When the AI starts a war | Strength and greed: a city of theirs within reach (`chooseTarget` opened to them) and enough soldiers, where *enough* rises with each war it's already fighting. | **Agreed: avoid overstretch, but not a hard rule.** It needs 1.5× the target's soldiers (plus their allies') with no other war, 2× with one, 2.5× with two, and so on. The baseline says strength alone would start nearly every border war; the rising bar keeps most AIs to one or two fronts, and a far stronger AI can still take on a third. |
| 4 | How a war ends | **a)** Peace, offered and accepted. **b)** Never. | **Agreed: a)**: an AI accepts when it's losing (lost a city to them in the last 10 turns, or has under 2/3 of their soldiers) or is fighting two wars. Attacking within 10 turns of signing counts as breaking it (row 8). |
| 5 | Alliance | **a)** Defensive pact. **b)** Full: allied armies join each other's battles. **c)** Sight only. | **Agreed: a defensive pact whose armies fight together.** Whoever attacks one ally is at war with both. Allies share sight, walk through each other's land, and **an ally's army next to a battle joins it** (see Allies in battle). |
| 6 | Trade | **a)** A trade pact: the two factions' cities can form trade routes under today's rules (roads or ports at both ends), each end paid as now. **b)** Automatic between any two at peace. **c)** Gold deals only. | **Agreed: a)**: a pact is something to offer, accept and lose. War ends it and cuts the routes. b) would pay everyone from turn 1 and lift every economy at once. |
| 7 | Who can sign | Any two factions, by the same rules. | **Agreed.** The AI keeps not caring which faction is human (DECISIONS, Backlog). |
| 8 | Breaking a pact | Attacking an ally, a trade partner, or a faction it signed peace with under 10 turns ago ends the pact. AIs won't sign anything with that faction for 20 turns. | **Agreed.** Attacks are always allowed; breaking faith costs trust, not the move. |
| 9 | How an offer is made, and reaches the player | **Agreed: a diplomat carries it** (see Diplomats). It arrives as a report with Accept and Decline, never blocks End turn, and lapses unanswered when the turn ends. | **Agreed** (matches *No pointless choices*: nothing blocks the turn). |

## Proposed rules

| Rule | Starting number |
|---|---|
| Relations | Each pair is at **peace** or at **war**. On top of peace, a pair may hold an **alliance** and a **trade pact** |
| At the start | Every pair at peace. Rebels at war with everyone |
| At peace | No zone of control between them. Armies and cities still block a tile (one army per tile). Armies may stand in the other's land. Attacking or laying siege is allowed and starts a war (below) |
| Starting a war | An attack or a siege on a faction at peace: war at once, before the battle. Ends any alliance and trade pact between them. Calls the target's allies in: they're at war with the attacker too |
| Peace treaty | Offered by either side, accepted on the other's turn. Lifts sieges between them. Attacking within 10 turns of it is breaking it |
| Alliance | Offered and accepted. Shared sight; no zone of control between allies, so each crosses the other's land freely; armies still never share a tile. Allied armies join each other's battles (below). Lasts until one ally attacks the other |
| Trade pact | Offered and accepted. Routes between their cities follow today's rules; foreign routes pay each end as own routes do. War cuts them at once |
| Offers | Made by a diplomat standing in the other faction's territory (see Diplomats). One pending offer per pair, lapsing at the end of the receiver's next turn. Answering needs no diplomat. An AI makes at most one offer a turn. After a refusal the pair waits 5 turns |
| Breaking | Attacking an ally, a trade partner, or a faction within 10 turns of peace: AIs refuse every offer from that faction for 20 turns |

### AI rules (starting numbers)

The AI decides from its fogged view and the public scoreboard, never from unseen armies.

| Decision | Rule |
|---|---|
| **Start a war** | Opens a neighbour's cities to `chooseTarget` (territories touch, or a city of theirs within `AI.threatRadius` of one of its own) when its soldiers are at least 1.5× theirs plus their allies', plus 0.5× for each war it's already fighting. Never against an ally or trade partner, or within 10 turns of peace with them (it doesn't break faith). Then it marches and attacks as now |
| **Offer and accept peace** | When losing to the enemy (lost a city to them in the last 10 turns, or has under 2/3 of their soldiers) or at war with two or more factions. Refuses while it's besieging one of the enemy's cities |
| **Offer and accept an alliance** | With a faction that borders the same stronger neighbour (one with 1.5× its soldiers), when neither is at war with the other's allies |
| **Offer and accept a trade pact** | With any faction at peace that has a port or a bordering city with roads, so a route could form. Not with a faction it plans to attack (its war target) |

## Allies in battle

Agreed with the player (2026-12-10): allies fight together. Today every army next to the
attacker or the defender joins its own side (`battleSides`, "Joint battles" in the
rulebook). With alliances:

- **Defending:** an ally's army next to the attacker or the defender joins the defenders.
  It's at war with the attacker anyway: attacking one ally starts a war with both.
- **Attacking:** an ally's army joins the attackers only if that ally is already at war
  with the defender. Joining never drags an ally into a war; a defensive pact stays
  defensive.
- **After the battle:** each army's survivors go back to their own army, as joint battles
  already do. A city taken goes to the leading army's owner. Each regiment earns its own
  experience; a general may rise only in the leading army (as now).
- **Fleeing:** each beaten army flees toward its own owner's home, by today's rule.
- **The report and the battle panel** list every faction on each side ("Rome and
  Massalia against Carthage").
- **The AI's odds** (`estimateBattle`, `previewBattle`) count allies who would join, so it
  doesn't attack into an allied wall, and counts on its own allies when defending.
- **Stances:** each side has one stance, chosen by the faction whose army leads (attacker)
  or is attacked (defender), as with joint battles today.

## Tribute (optional, later)

Agreed as optional (2026-12-10): it may improve peace, but diplomacy works without it, so
it's built after the rest, if at all. A peace offer may carry gold either way: paid by
the side offering ("Carthage offers peace and 200 gold") or asked of the other side. The
AI offers gold when it's losing badly, accepts a peace it would otherwise refuse if the
gold is at least `DIPLOMACY.tributePerCity` for each city it would have been expected to
take, and asks for gold when it's winning. Offers stay one report with Accept and Decline.

## Diplomats

Agreed with the player (2026-12-10). Bribing was split out of
the generals-as-characters proposal (built; see DECISIONS, Generals), where generals got a Loyalty stat.

**Diplomats** are a new kind of agent, like scouts (`data/diplomats.ts`): not a regiment,
trained in a city with a Market, with upkeep; they move on the map but never fight,
block nothing and **can't be caught or killed**. Every faction starts with one in its
capital (as with scouts), so treaties are possible from the first turns.

- **Treaties:** every offer (peace, alliance, trade pact) is made by a diplomat standing
  in the other faction's territory. Diplomacy happens on the map: reaching a far faction
  takes turns. The diplomat stays where he is after the offer, and can make the next.
  Answering an offer needs no diplomat.
- **Bribe:** a diplomat next to another faction's army with a general can offer gold.
  The price rises with the general's Authority and the army's size. The chance of success
  rises as his Loyalty falls; a loyal general always refuses. **If he takes it, his army
  joins the briber**, where it stands. The diplomat is used up either way.
- **A bribe starts no war and breaks no faith,** even against a faction at peace. Only
  attacks and sieges start wars.
- **The AI** keeps diplomats as it keeps scouts (`AI.baseDiplomats`, e.g. 2), sends them
  toward the factions it wants to offer something to, bribes when it can afford it
  against disloyal generals it can see, and keeps its own generals loyal (Generals as
  characters).
- **Bribing needs Loyalty,** so it's built after Generals as characters' Loyalty step;
  diplomats carrying treaties come with diplomacy itself.

## How it would be built

1. **Data**: `src/data/diplomacy.ts`, `DIPLOMACY` with every number above.
2. **State** (`src/core/state.ts`), plain data:
   - `Relation { war: boolean; since: number; alliance: boolean; trade: boolean; startedBy?: FactionId }`.
   - `GameState.relations: Record<string, Relation>`, keyed by the sorted pair (`"carthage|rome"`).
   - `GameState.offers: Offer[]`, with `Offer { from; to; kind: "peace" | "alliance" | "trade"; expires }`.
   - `GameState.diplomats: Record<DiplomatId, Diplomat>`, with `Diplomat { id; owner; tile; movementLeft }`, kept like scouts.
   - `GameState.distrust: Record<FactionId, number>`: the turn until which AIs refuse that faction.
   - Helpers in `core/state.ts`: `atWar(state, a, b)` (true for rebels, false for `a === b`), `allied(state, a, b)`, `trading(state, a, b)`.
3. **`src/systems/diplomacy.ts`**: `startWar(state, attacker, target)` (allies called in, pacts
   ended, faith broken if it was), called by `attack` and `besiege` when the target is at
   peace;
   `canPropose` / `propose`, `canAnswer` / `answer`, and `processDiplomacy(state, factionId)`
   at the end of a faction's turn: offers lapse. Every change is
   logged with `addLog(…, { kind: "war", factions, major: true })`.
4. **Actions**: `proposeTreaty { diplomatId; to; kind }` (the diplomat in `to`'s territory), `answerOffer { offerId; accept }`, `bribe { diplomatId; armyId }` (after Loyalty), and moving, training and dismissing diplomats as scouts are. No declare-war action: `attack` and `besiege` start wars.
5. **Hostility checks.** 89 `owner ===` / `owner !==` checks in 18 files under `systems/`
   and `ai/`. Those that mean "enemy" become `atWar`, those that mean "friend for
   passage" become own-or-ally:
   - joint battles (`battleSides` in `systems/combat.ts`): allies join as above; a battle
     report holds every faction on each side (`BattleReport` gains `attackerAllies` and
     `defenderAllies`; `SAVE_VERSION` bumped);
   - movement and zone of control (`systems/armies.ts`, `costToTarget` in
     `systems/pathfinding.ts`): only factions at war put out zone of control; allies'
     land is crossed freely;
   - `attackTargets` / `canAttack` (`systems/combat.ts`), `besiegeTargets`
     (`systems/siege.ts`): only factions at war;
   - sight (`systems/vision.ts`): allies' tiles seen; watchtowers blinded only by
     factions at war;
   - trade (`systems/cities.ts`): routes allowed between own cities or trade partners.
     `City.landNeighbours` and `seaDistances` are already mapped for every city at
     setup, so foreign routes need no new map work.
6. **AI** (`src/ai/`): a `diplomacyAction` right after `settleAction` in `nextAction`. It
   answers every offer first (the AGENTS rule: the AI handles any decision the player
   faces), then maybe offers one thing. `warTargets` in `assess.ts` names the factions it's
   willing to attack (the rule above). `chooseTarget` and
   `committedTargets` skip factions not at war; `enemyRegimentsNear` counts factions at
   war, plus armies of factions at peace standing next to its cities, since an attack needs no
   warning.
7. **UI**: the scoreboard (the Overview's Factions tab, `ui/overview.ts`) shows War / Peace / Ally and a trade mark
   per faction. A selected diplomat in a faction's territory shows Offer peace, Offer
   alliance, Offer trade in the bottom bar, and Bribe next to an army with a general
   (with its price and chance). Attacking a faction at peace asks once in the battle preview ("This starts a war
   with Carthage and its ally Numidia"). Offers arrive as reports with Accept and Decline (`ui/reports.ts`). Attack
   and siege highlights on factions at peace use a warning colour.
8. **Tools**: `tools/simulation.ts`: the passive player declines every offer and never
   attacks first, so sims stay comparable. `tools/compare.ts` rows: wars started, pairs at
   war at turns 10 / 25 / 100, alliances, trade pacts, foreign trade gold.

## Tests

New `tests/diplomacy.test.ts`, below, and:

- `tests/invariants.ts`: no siege between factions at peace; allies are never at war; a
  trade route between two factions only under a trade pact; rebels at war with everyone.
- `tests/simulation.test.ts` unchanged: it already fails on an invalid AI order (now
  including offers), on AI debt and on a turn that never ends.
- `tests/aiTraining.test.ts`, the city-fate tests: `taken()` puts a raider next to the
  city; it must belong to a faction at war with Carthage, or the test sets them at war.

Written against the API above; they fail until it exists.

```ts
// tests/diplomacy.test.ts
/** Diplomacy: peace by default, wars started by attacking, alliances and trade pacts. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyAction, type Action } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { allied, atWar, trading, type GameState } from "@/core/state.js";
import { nextAction } from "@/ai/ai.js";
import { warTargets } from "@/ai/assess.js";
import { DIPLOMACY } from "@/data/diplomacy.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { regimentSize, type UnitType } from "@/data/units.js";
import { attackTargets } from "@/systems/armies.js";
import { endTurn } from "@/systems/turn.js";

const map = ROMAN_WORLD.mapEngine.createMap();
const ctx: GameContext = { topology: map.topology };
const newGame = (): GameState => createGame(ctx, map, ROMAN_WORLD);
const turnOf = (s: GameState, faction: string): GameState => ({ ...s, currentFactionIndex: s.factions.findIndex((f) => f.id === faction) });
const try_ = (s: GameState, faction: string, action: Action) => applyAction(ctx, turnOf(s, faction), faction, action);
const apply = (s: GameState, faction: string, action: Action) => {
  const r = try_(s, faction, action);
  assert.ok(r.ok, r.ok ? "" : r.reason);
  return r.state;
};
/** Puts an army of `owner` next to `foe`'s first army, with movement to attack it. */
function facing(s: GameState, owner: string, foe: string): { state: GameState; armyId: string; target: string } {
  const enemy = Object.values(s.armies).find((a) => a.owner === foe)!;
  const taken = new Set([...Object.values(s.armies), ...Object.values(s.cities)].map((x) => x.tile));
  const tile = ctx.topology.neighbors(enemy.tile).find((t) => map.tiles[t].terrain !== "water" && !taken.has(t))!;
  const regiments = (["spearmen", "spearmen", "archers"] as UnitType[]).map((unit, i) => ({ id: `x${i}`, unit, tier: 1 as const, soldiers: regimentSize(unit), experience: 0, movementLeft: 12, pinned: false }));
  return { state: { ...s, armies: { ...s.armies, x: { id: "x", owner, tile, destination: null, regiments } } }, armyId: "x", target: enemy.tile };
}
const attack = (f: ReturnType<typeof facing>): Action => ({ type: "attack", armyId: f.armyId, regimentIds: ["x0", "x1", "x2"], target: f.target });
/** Puts a diplomat of `from` in `to`'s territory (next to its capital). */
function envoy(s: GameState, from: string, to: string): { state: GameState; diplomatId: string } {
  const capital = Object.values(s.cities).find((c) => c.owner === to && c.capital)!;
  const tile = ctx.topology.neighbors(capital.tile).find((t) => map.tiles[t].terrain !== "water")!;
  const id = `d-${from}-${to}`;
  return { state: { ...s, diplomats: { ...s.diplomats, [id]: { id, owner: from, tile, movementLeft: 0 } } }, diplomatId: id };
}
const offer = (s: GameState, from: string, to: string, kind: "peace" | "alliance" | "trade") => {
  const e = envoy(s, from, to);
  return apply(e.state, from, { type: "proposeTreaty", diplomatId: e.diplomatId, to, kind });
};
const sign = (s: GameState, from: string, to: string, kind: "peace" | "alliance" | "trade") => {
  const offered = offer(s, from, to, kind);
  return apply(offered, to, { type: "answerOffer", offerId: offered.offers[0].id, accept: true });
};

describe("at the start", () => {
  it("has every faction at peace with every other, and rebels at war with all", () => {
    const s = newGame();
    const ids = s.factions.map((f) => f.id).filter((f) => f !== "rebels");
    for (const a of ids) for (const b of ids) if (a !== b) assert.equal(atWar(s, a, b), false, `${a} and ${b}`);
    for (const a of ids) assert.equal(atWar(s, a, "rebels"), true);
  });

  it("puts out no zone of control between factions at peace", () => {
    const f = facing(newGame(), "rome", "carthage");
    assert.equal(atWar(f.state, "rome", "carthage"), false);
    // The army next to Carthage's could still walk on: nothing pins it.
    assert.equal(f.state.armies.x.regiments.every((r) => !r.pinned), true);
  });
});

describe("starting a war", () => {
  it("needs no declaration: an attack on a faction at peace starts it at once", () => {
    const f = facing(newGame(), "rome", "carthage");
    const s = apply(f.state, "rome", attack(f));
    assert.equal(atWar(s, "rome", "carthage"), true);
    assert.ok(s.battles.some((b) => b.attacker === "rome" && b.defender === "carthage"), "the battle was fought the same turn");
  });

  it("brings the target's allies into the war", () => {
    const f = facing(sign(newGame(), "carthage", "numidia", "alliance"), "rome", "carthage");
    assert.equal(allied(f.state, "carthage", "numidia"), true);
    const s = apply(f.state, "rome", attack(f));
    assert.equal(atWar(s, "rome", "numidia"), true);
  });

  it("brings an ally's army next to the battle in on the defenders' side", () => {
    let f = facing(sign(newGame(), "carthage", "numidia", "alliance"), "rome", "carthage");
    // A Numidian army beside the Carthaginians.
    const taken = new Set([...Object.values(f.state.armies), ...Object.values(f.state.cities)].map((x) => x.tile));
    const tile = ctx.topology.neighbors(f.target).find((t) => map.tiles[t].terrain !== "water" && !taken.has(t))!;
    const regiments = [{ id: "n0", unit: "cavalry" as const, tier: 1 as const, soldiers: regimentSize("cavalry"), experience: 0, movementLeft: 16, pinned: false }];
    f = { ...f, state: { ...f.state, armies: { ...f.state.armies, n: { id: "n", owner: "numidia", tile, destination: null, regiments } } } };
    const s = apply(f.state, "rome", attack(f));
    const battle = s.battles.at(-1)!;
    assert.deepEqual(battle.defenderAllies, ["numidia"]);
  });

  it("ends a trade pact, and an AI won't sign with a faction that broke faith", () => {
    const f = facing(sign(newGame(), "rome", "carthage", "trade"), "rome", "carthage");
    assert.equal(trading(f.state, "rome", "carthage"), true);
    const s = apply(f.state, "rome", attack(f));
    assert.equal(trading(s, "rome", "carthage"), false);
    assert.ok(s.distrust.rome >= s.turn + DIPLOMACY.distrustTurns - 1);
    const offered = offer(s, "rome", "numidia", "trade");
    assert.deepEqual(nextAction(ctx, turnOf(offered, "numidia"), "numidia"), { type: "answerOffer", offerId: offered.offers[0].id, accept: false });
  });
});

describe("peace", () => {
  it("is broken by attacking soon after it is signed", () => {
    let f = facing(newGame(), "rome", "carthage");
    let s = apply(f.state, "rome", attack(f));
    s = sign(s, "rome", "carthage", "peace");
    assert.equal(atWar(s, "rome", "carthage"), false);
    f = facing(s, "rome", "carthage");
    s = apply(f.state, "rome", attack(f));
    assert.ok(s.distrust.rome > s.turn, `within ${DIPLOMACY.peaceFaithTurns} turns of peace`);
  });

  it("lapses an unanswered offer when the receiver's turn ends, without blocking it", () => {
    let s = offer(newGame(), "carthage", "rome", "trade");
    s = endTurn(ctx, turnOf(s, "rome"));
    assert.deepEqual(s.offers, []);
  });
});

describe("diplomats", () => {
  it("can't offer a treaty from outside the other faction's territory", () => {
    const s = newGame();
    const own = Object.values(s.diplomats).find((d) => d.owner === "rome")!;
    assert.equal(try_(s, "rome", { type: "proposeTreaty", diplomatId: own.id, to: "carthage", kind: "trade" }).ok, false);
  });
});

describe("the AI", () => {
  it("asks for more strength for each war it's already fighting", () => {
    assert.deepEqual([0, 1, 2].map(DIPLOMACY.strengthToAttack), [1.5, 2, 2.5]);
  });

  it("won't pick a neighbour much stronger than itself", () => {
    let s = newGame();
    const roma = Object.values(s.cities).find((c) => c.name === "Roma")!;
    const garrison = Object.values(s.armies).find((a) => a.tile === roma.tile)!;
    const regiments = Array.from({ length: 10 }, (_, i) => ({ id: `big${i}`, unit: "spearmen" as const, tier: 3 as const, soldiers: regimentSize("spearmen"), experience: 0, movementLeft: 12, pinned: false }));
    s = { ...s, armies: { ...s.armies, [garrison.id]: { ...garrison, regiments } } };
    assert.equal(warTargets(ctx, turnOf(s, "samnites"), "samnites").includes("rome"), false);
  });

  it("never picks an ally or a trade partner", () => {
    const s = sign(sign(newGame(), "samnites", "rome", "trade"), "carthage", "numidia", "alliance");
    assert.equal(warTargets(ctx, turnOf(s, "samnites"), "samnites").includes("rome"), false);
    assert.equal(warTargets(ctx, turnOf(s, "carthage"), "carthage").includes("numidia"), false);
  });

  it("answers every offer made to it before doing anything else", () => {
    const s = offer(newGame(), "rome", "samnites", "trade");
    const action = nextAction(ctx, turnOf(s, "samnites"), "samnites");
    assert.equal(action.type, "answerOffer");
  });
});
```

## How we'd measure it

- `npm run build` is clean, and `npm test` passes: no invalid AI order, no AI debt, the
  new invariants hold.
- `npm run compare -- --base master --seeds 8`, with and without `--garrison`.
  **Targets** (from the baseline above):
  - pairs at war by turn 10: anything up to 15 (a quiet opening is fine; today 10–13 have
    fought); by turn 25: 10–25 (17–25);
  - pairs that fight at all in 100 turns: 25–45 (33–40);
  - factions fallen within about 25% of master (4–7), and some fall in every seed;
  - at turn 100, no faction at peace with every neighbour all game, and no more than
    half the pairs allied;
  - foreign trade no more than a third of AI trade gold, and AI net income within +15%.
- `npm run levers`: trade pacts are an economic lever; check that trading with everyone
  isn't the dominant choice.
- A browser check: attack a neighbour at peace and see the warning, the war start, and its
  ally join; get an AI offer as a report and let it lapse; trade with an AI and see the
  route's gold in the money breakdown; see no attack highlights on a faction at peace.

## Consequences and risks

- **A quiet start** is fine (the player's call). The worry is a quiet middle: if wars stay
  rare after turn 25, the levers are the strength ratio (1.5×) and the step per war
  (0.5×).
- **Surprise attacks.** With no zone of control at peace and no declaration, a neighbour's
  army can stand next to a city and strike. The AI counts armies of factions at peace next
  to its cities as threats, so it garrisons against them.
- **The player is safe by default.** Today a passive Rome falls in most normal games;
  at peace it may never be attacked. That's the point of diplomacy, but the sims'
  passive player then measures less. The report should show sieges on Rome before and
  after, with and without `--garrison`.
- **Snowballing alliances.** Defensive pacts could lock blocs together. The
  "no more than half the pairs allied" target watches it.
- **Economy.** Trade pacts add gold that isn't there today; the levers report checks it,
  and the market's trade multiplier applies to foreign routes too.
- **Sieges and peace.** Peace lifts a siege and refills supplies; the AI refuses peace
  while it's besieging the enemy, as in the earlier draft, so a city on its last turn
  can't buy a reset from the AI that's besieging it.
- **Diplomats are slow.** An offer waits until a diplomat reaches the other faction's
  land, so peace for a losing AI, and pacts with far factions, come later than with offers
  from the scoreboard. The measurement adds: turns from an AI wanting peace to the offer
  being made, and treaties signed with factions that don't border.
- **Fog.** "Soldiers" in the AI rules come from the public scoreboard, as the player sees
  them, never from unseen armies.

## Open questions for review

- None: every choice is agreed (2026-12-10). The numbers (1.5× and +0.5× per war, 10 and
  20 turns, diplomats' price and upkeep) are starting points for the measurement.
