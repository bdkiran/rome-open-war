# Decision: training can take a city down to 400 people

- **Status:** Proposed. Prototyped and measured. The prototype isn't merged; it's on the
  branch `min-population-400`.
- **Decides:** how far training can drain a city's people.
- **Where it goes once agreed:** a line in `docs/DECISIONS.md` (Cities), the Training
  paragraph of `README.md`, and `ARMY_RULES.minCityPopulation` in `src/data/units.ts`.

## Context

A city can't train below 1,000 people (`ARMY_RULES.minCityPopulation`). A small city
can't raise even one regiment once it's near 1,000. The proposal is to lower that floor to
400.

**Unchanged:**

- **Other losses** (extermination, enslavement, siege hunger, riots, revolts) still stop
  only at 1 person. Putting them under the same 400 floor was tried and rejected.
- **The growth floor** (`ECONOMY.growthFloorPopulation`, 1,000): a drained city still grows
  as if it had 1,000 people, so it recovers.
- **The AI's own floor** (`AI.minRecruitPopulation`, 2,000): it doesn't train in a city
  under 2,000 people unless the city is empty or threatened. So the change mostly matters
  to the player and to the AI's emergency training.

## Measured

The prototype, 8 seeds × 100 turns, against master:

| | Without garrison | With garrison |
|---|---|---|
| AI soldiers | −1% | +4% |
| Regiments alive | 0% | +6% |
| Factions fallen | 5 → 6 | 5 → 5 |
| Cities changing hands | +3% | 0% |
| Level-3 cities | 31 → 31 | 28 → 29 |
| AI income, median | +14% | −36% |

- **AI income:** the ranges overlap widely (220–911 against 382–770, and 135–823 against
  259–766), so that's differences between games, not an effect.
- **Everything else:** within the spread between seeds.
- **Checks:** no invalid AI orders, stuck turns or AI debt; `npm test` 232/232.

## What it frees up, and what needs balancing

Lowering the floor from 1,000 to 400 gives **every city 600 more people it can train
from**: about 2–3 regiments of militia (220 each) or 3–5 regiments of line infantry. It
works as a reserve the city can draw on once; growth then refills it as usual. Measured on
master over 8 seeds × 100 turns, without `--garrison`:

| | Turn 10 | Turn 25 | Turn 50 |
|---|---|---|---|
| Level-1 cities | 41 | 41 | 29–34 |
| …under 1,000 people (where the old floor already binds) | 0 | 0–1 | 0 |
| …under 1,600 people | 0–1 | 0–3 | 0–1 |
| Level-2 cities | 16 | 16 | 21–26 |
| People freed across all cities | 34,200 | about 34,000 | about 34,000 |

| AI training orders a game | All | In cities under 2,000 | Under 1,600 |
|---|---|---|---|
| 8 seeds | 554–610 | 2–16 (under 3%) | 0–6 (1% or less) |

What this means:

- **The AI hardly reaches the floor.** It trains in cities under 2,000 people only in
  emergencies (`AI.minRecruitPopulation`), under 3% of its orders. That's why the
  comparison above moved nothing. The 600 freed people per city go almost unused by the AI.
- **The player gets the extra soldiers.** Any city, at any level, can be drained 600 deeper
  than today. That's worth most in small, level-1 cities, where 600 people is a large share.
  The AI has no matching gain unless its own floor changes too.
- **Levers to balance it** (pick one or more; each needs its own measuring):
  - **a)** Lower the AI's floor (2,000) so it uses the reserve as well. Watch: its border
    towns drained empty, which is why the 2,000 floor exists.
  - **b)** Let a city drained under 1,000 grow more slowly, so the deeper draw costs more to
    refill. The growth floor (1,000) currently refills it fast.
  - **c)** Keep the training floor at 1,000 for level-1 cities and 400 from level 2, so it
    doesn't make small towns the cheapest soldiers.
  - **d)** Accept it as an edge for the player (only the AI's emergencies use it).

## Choices

| # | Question | Options | Recommended |
|---|---|---|---|
| 1 | The floor | 1,000 (now), 400, or another number | **400**, as asked |
| 2 | Balancing the freed people | Levers **a)–d)** above | **To decide.** I'd start with **a)** (the AI's floor) measured with light / proposed / strong values, since right now only the player gains. |

## How it would be built

- `src/data/units.ts`: `minCityPopulation: 400`.
- `README.md`: "(a city can't go below 400 people)" in the Training paragraph.
- No code changes: recruitment and the city panel already read the number.

## Tests

Added to `tests/recruitment.test.ts`. It fails at 1,000 and passes at 400:

```ts
it("trains from a city down to 400 people, and no lower", () => {
  const state = newGame();
  const ariminum = cityNamed(state, "Ariminum");
  const size = regimentSize("militia");
  const at = (people: number) => withCity(state, { ...ariminum, population: people, recruitQueue: [] });
  assert.equal(canTrain(ctx, at(400 + size), "rome", ariminum.id, "militia").ok, true);
  const short = canTrain(ctx, at(400 + size - 1), "rome", ariminum.id, "militia");
  assert.equal(short.ok, false);
  assert.match(short.ok ? "" : short.reason, /can't spare/);
});
```

The rest is checked by `tests/simulation.test.ts` as it plays whole games: no invalid AI
training orders and no AI debt.

## Open questions for review

- 400, or another number?
- Which lever balances the extra people (choice 2), and should the floor differ by city level (lever c)?
