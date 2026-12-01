# Decision: diplomacy, a world at peace until someone declares war

- **Status:** Proposed. Not implemented yet. The player's direction: no one is at war at
  the start; factions can then ally, declare war on each other, or trade. The choices
  below marked *recommended* weren't agreed yet.
- **Decides:** the starting relations, how a war starts and ends, what an alliance does,
  how factions trade, and when the AI does each.
- **Where it goes once agreed:** a new Diplomacy section in `README.md`, and a Diplomacy
  entry in `docs/DECISIONS.md` (Factions) with the measured numbers. It reverses the trade
  decision "own cities only (no diplomacy: every faction is at war)" (DECISIONS, Economy
  tuning history), so that entry gets a note.

## Context

Every faction is at war with every other, all game, and nothing changes it. Each faction's
AI picks the cheapest enemy city to take (`chooseTarget` in `ai/assess.ts`), whoever owns
it. The game is called *Unlimited War*, so making peace the default is a big shift: wars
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

| # | Question | Options | Recommended |
|---|---|---|---|
| 1 | Starting relations | Everyone at peace. | **The player's direction.** Rebels stay at war with everyone. |
| 2 | How a war starts | **a)** A declaration that takes effect at the start of the declarer's next turn. **b)** At once. | **a)**: the other side gets one turn of warning, and an AI can't declare and storm in one turn. |
| 3 | When the AI declares war | **a)** Strength and greed: it's 1.5× the target's soldiers, has a city of theirs within reach (`chooseTarget` restricted to them), and is at war with no one else, or with one faction it's beating. **b)** Opening peace that runs out after N turns. **c)** Both. | **a)**, with the one-war limit. The baseline says strength alone would start nearly every border war. One or two wars at a time is close to how many fronts an AI fights now. |
| 4 | How a war ends | **a)** Peace, offered and accepted. **b)** Never. | **a)**: an AI accepts when it's losing (lost a city to them in the last 10 turns, or has under 2/3 of their soldiers) or is fighting two wars. Peace holds for at least 10 turns before either side may declare again. |
| 5 | Alliance | **a)** Defensive pact. **b)** Full: allied armies join each other's battles. **c)** Sight only. | **a) Defensive pact**: whoever declares war on one ally is at war with both. Allies share sight and can walk through each other's land. Battles stay two-sided (`battleSides` joins only one side's own armies), so b) waits. |
| 6 | Trade | **a)** A trade pact: the two factions' cities can form trade routes under today's rules (roads or ports at both ends), each end paid as now. **b)** Automatic between any two at peace. **c)** Gold deals only. | **a)**: a pact is something to offer, accept and lose. War ends it and cuts the routes. b) would pay everyone from turn 1 and lift every economy at once. |
| 7 | Who can sign | Any two factions, by the same rules. | **This one.** The AI keeps not caring which faction is human (DECISIONS, Backlog). |
| 8 | Breaking a pact | Declaring war on an ally or trade partner ends the pact. AIs won't sign anything with that faction for 20 turns. | **This one.** |
| 9 | How an offer reaches the player | A report with Accept and Decline. It never blocks End turn; unanswered, it lapses when the turn ends. | **This one** (matches *No pointless choices*: nothing blocks the turn). |

## Proposed rules

| Rule | Starting number |
|---|---|
| Relations | Each pair is at **peace** or at **war**. On top of peace, a pair may hold an **alliance** and a **trade pact** |
| At the start | Every pair at peace. Rebels at war with everyone |
| At peace | No attacks or sieges between them, and no zone of control. Armies and cities still block a tile (one army per tile). Armies may stand in the other's land |
| Declaring war | Takes effect at the start of the declarer's next turn. Ends any alliance and trade pact between them. Calls the target's allies in: they're at war with the declarer too |
| Peace treaty | Offered by either side, accepted on the other's turn. Lifts sieges between them. Neither may declare war again for 10 turns |
| Alliance | Offered and accepted. Shared sight; no zone of control between allies, so each crosses the other's land freely; armies still never share a tile. Lasts until one ally declares war on the other |
| Trade pact | Offered and accepted. Routes between their cities follow today's rules; foreign routes pay each end as own routes do. War cuts them at once |
| Offers | One pending offer per pair, lapsing at the end of the receiver's next turn. An AI makes at most one offer a turn. After a refusal the pair waits 5 turns |
| Breaking | Declaring war on an ally or trade partner: AIs refuse every offer from that faction for 20 turns |

### AI rules (starting numbers)

The AI decides from its fogged view and the public scoreboard, never from unseen armies.

| Decision | Rule |
|---|---|
| **Declare war** | On a neighbour (territories touch, or a city of theirs within `AI.threatRadius` of one of its own) when its soldiers are at least 1.5× theirs plus their allies', it isn't at war with anyone else (or with one faction it took a city from in the last 10 turns), and no peace with them is under 10 turns old |
| **Offer and accept peace** | When losing to the enemy (lost a city to them in the last 10 turns, or has under 2/3 of their soldiers) or at war with two or more factions. Refuses while it's besieging one of the enemy's cities |
| **Offer and accept an alliance** | With a faction that borders the same stronger neighbour (one with 1.5× its soldiers), when neither is at war with the other's allies |
| **Offer and accept a trade pact** | With any faction at peace that has a port or a bordering city with roads, so a route could form. Not with a faction it plans to attack (its war target) |

## How it would be built

1. **Data**: `src/data/diplomacy.ts`, `DIPLOMACY` with every number above.
2. **State** (`src/core/state.ts`), plain data:
   - `Relation { war: boolean; since: number; alliance: boolean; trade: boolean; declaredBy?: FactionId; takesEffect?: number }`.
   - `GameState.relations: Record<string, Relation>`, keyed by the sorted pair (`"carthage|rome"`).
   - `GameState.offers: Offer[]`, with `Offer { from; to; kind: "peace" | "alliance" | "trade"; expires }`.
   - `GameState.distrust: Record<FactionId, number>`: the turn until which AIs refuse that faction.
   - Helpers in `core/state.ts`: `atWar(state, a, b)` (true for rebels, false for `a === b`), `allied(state, a, b)`, `trading(state, a, b)`.
3. **`src/systems/diplomacy.ts`**: `canDeclareWar` / `declareWar` (with allies called in),
   `canPropose` / `propose`, `canAnswer` / `answer`, and `processDiplomacy(state, factionId)`
   at the start of a faction's turn: declared wars take effect, offers lapse. Every change is
   logged with `addLog(…, { kind: "war", factions, major: true })`.
4. **Actions**: `declareWar { target }`, `proposeTreaty { to; kind }`, `answerOffer { offerId; accept }`.
5. **Hostility checks.** 89 `owner ===` / `owner !==` checks in 18 files under `systems/`
   and `ai/`. Those that mean "enemy" become `atWar`, those that mean "friend for
   passage" become own-or-ally:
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
   faces), then maybe declares or offers one thing. `chooseTarget` and
   `committedTargets` skip factions not at war; `enemyRegimentsNear` counts factions at
   war, plus those that declared war on it this turn.
7. **UI**: the scoreboard (`ui/turnPanel.ts`) shows War / Peace / Ally and a trade mark
   per faction, with Declare war, Offer peace, Offer alliance, Offer trade in its
   tooltip. Offers arrive as reports with Accept and Decline (`ui/reports.ts`). Attack
   and siege highlights skip factions at peace.
8. **Tools**: `tools/simulation.ts`: the passive player declines every offer and never
   declares war, so sims stay comparable. `tools/compare.ts` rows: wars declared, pairs at
   war at turns 10 / 25 / 100, alliances, trade pacts, foreign trade gold.

## Tests

New `tests/diplomacy.test.ts`, below, and:

- `tests/invariants.ts`: no siege between factions at peace; allies are never at war; a
  trade route between two factions only under a trade pact; rebels at war with everyone.
- `tests/simulation.test.ts` unchanged: it already fails on an invalid AI order (now
  including declarations and offers), on AI debt and on a turn that never ends.
- `tests/aiTraining.test.ts`, the city-fate tests: `taken()` puts a raider next to the
  city; it must belong to a faction at war with Carthage, or the test sets them at war.

Written against the API above; they fail until it exists.

```ts
// tests/diplomacy.test.ts
/** Diplomacy: peace by default, declared wars, alliances and trade pacts. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyAction, type Action } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import { createGame } from "@/core/setup.js";
import { allied, atWar, trading, type GameState } from "@/core/state.js";
import { nextAction } from "@/ai/ai.js";
import { DIPLOMACY } from "@/data/diplomacy.js";
import { ROMAN_WORLD } from "@/data/scenarios/romanWorld.js";
import { regimentSize } from "@/data/units.js";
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
/** Ends turns until `faction`'s next turn has started. */
function nextTurnOf(s: GameState, faction: string): GameState {
  let state = endTurn(ctx, turnOf(s, faction));
  while (state.factions[state.currentFactionIndex].id !== faction) state = endTurn(ctx, state);
  return state;
}

describe("at the start", () => {
  it("has every faction at peace with every other, and rebels at war with all", () => {
    const s = newGame();
    const ids = s.factions.map((f) => f.id).filter((f) => f !== "rebels");
    for (const a of ids) for (const b of ids) if (a !== b) assert.equal(atWar(s, a, b), false, `${a} and ${b}`);
    for (const a of ids) assert.equal(atWar(s, a, "rebels"), true);
  });

  it("lets no army attack a faction it's at peace with", () => {
    const s = newGame();
    for (const army of Object.values(s.armies)) {
      for (const target of attackTargets(ctx, s, army, army.regiments.map((r) => r.id))) {
        const owner = Object.values(s.armies).find((a) => a.tile === target)?.owner ?? Object.values(s.cities).find((c) => c.tile === target)?.owner;
        assert.ok(owner === "rebels", `${army.owner} could attack ${owner}`);
      }
    }
  });
});

describe("declaring war", () => {
  it("takes effect at the start of the declarer's next turn", () => {
    let s = apply(newGame(), "rome", { type: "declareWar", target: "samnites" });
    assert.equal(atWar(s, "rome", "samnites"), false, "the same turn");
    s = nextTurnOf(s, "rome");
    assert.equal(atWar(s, "rome", "samnites"), true, "next turn");
  });

  it("brings the target's allies into the war", () => {
    let s = apply(newGame(), "carthage", { type: "proposeTreaty", to: "numidia", kind: "alliance" });
    s = apply(s, "numidia", { type: "answerOffer", offerId: s.offers[0].id, accept: true });
    assert.equal(allied(s, "carthage", "numidia"), true);
    s = nextTurnOf(apply(s, "rome", { type: "declareWar", target: "carthage" }), "rome");
    assert.equal(atWar(s, "rome", "carthage"), true);
    assert.equal(atWar(s, "rome", "numidia"), true);
  });

  it("can't be declared on an ally without breaking the alliance first, and ends any trade pact", () => {
    let s = apply(newGame(), "rome", { type: "proposeTreaty", to: "samnites", kind: "trade" });
    s = apply(s, "samnites", { type: "answerOffer", offerId: s.offers[0].id, accept: true });
    assert.equal(trading(s, "rome", "samnites"), true);
    s = nextTurnOf(apply(s, "rome", { type: "declareWar", target: "samnites" }), "rome");
    assert.equal(trading(s, "rome", "samnites"), false);
  });
});

describe("peace", () => {
  it("can't be broken for the first turns after it's signed", () => {
    let s = nextTurnOf(apply(newGame(), "rome", { type: "declareWar", target: "samnites" }), "rome");
    s = apply(s, "rome", { type: "proposeTreaty", to: "samnites", kind: "peace" });
    s = apply(s, "samnites", { type: "answerOffer", offerId: s.offers[0].id, accept: true });
    assert.equal(atWar(s, "rome", "samnites"), false);
    assert.equal(try_(s, "rome", { type: "declareWar", target: "samnites" }).ok, false, `within ${DIPLOMACY.peaceLockTurns} turns`);
  });

  it("lapses an unanswered offer when the receiver's turn ends, without blocking it", () => {
    let s = apply(newGame(), "carthage", { type: "proposeTreaty", to: "rome", kind: "trade" });
    s = endTurn(ctx, turnOf(s, "rome"));
    assert.deepEqual(s.offers, []);
  });
});

describe("the AI", () => {
  it("never declares war on a neighbour much stronger than itself", () => {
    // Give Rome a huge army: no neighbour of Rome's declares war on it.
    let s = newGame();
    const roma = Object.values(s.cities).find((c) => c.name === "Roma")!;
    const garrison = Object.values(s.armies).find((a) => a.tile === roma.tile)!;
    const regiments = Array.from({ length: 10 }, (_, i) => ({ id: `big${i}`, unit: "spearmen" as const, tier: 3 as const, soldiers: regimentSize("spearmen"), experience: 0, movementLeft: 12, pinned: false }));
    s = { ...s, armies: { ...s.armies, [garrison.id]: { ...garrison, regiments } } };
    const action = nextAction(ctx, turnOf(s, "samnites"), "samnites");
    assert.notDeepEqual(action, { type: "declareWar", target: "rome" });
  });

  it("answers every offer made to it before doing anything else", () => {
    const s = apply(newGame(), "rome", { type: "proposeTreaty", to: "samnites", kind: "trade" });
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
  - pairs at war by turn 10: 6–15 (today 10–13 have fought); by turn 25: 12–25 (17–25);
  - pairs that fight at all in 100 turns: 25–45 (33–40);
  - factions fallen within about 25% of master (4–7), and some fall in every seed;
  - at turn 100, no faction at peace with every neighbour all game, and no more than
    half the pairs allied;
  - foreign trade no more than a third of AI trade gold, and AI net income within +15%.
- `npm run levers`: trade pacts are an economic lever; check that trading with everyone
  isn't the dominant choice.
- A browser check: declare war on a neighbour from the scoreboard and see it take effect
  next turn; get an AI offer as a report and let it lapse; trade with an AI and see the
  route's gold in the money breakdown; see no attack highlights on a faction at peace.

## Consequences and risks

- **A quiet start.** If AIs wait to be 1.5× stronger, the first wars may come late. The
  levers, in order: the strength ratio, the one-war limit, then an opening grudge (each AI
  starts at war with one historical rival, e.g. Rome and Carthage).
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
- **Fog.** "Soldiers" in the AI rules come from the public scoreboard, as the player sees
  them, never from unseen armies.

## Open questions for review

- Is the one-war limit right, or should a strong AI fight on two fronts by choice?
- Should there be historical rivals at war from turn 1 (Rome and Carthage), so the game
  doesn't open quiet?
- Full alliances (armies joining each other's battles) later, or never?
- Should tribute (gold for peace) come back as part of a peace offer?
