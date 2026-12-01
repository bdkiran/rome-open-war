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

## Choices

| # | Question | Options | Recommended |
|---|---|---|---|
| 1 | The floor | 1,000 (now), 400, or another number | **400**, as asked |
| 2 | The AI's 2,000 | Keep, or lower it too so the AI trains from small cities like the player can | **Keep**. It stops the AI training its border towns empty (see DECISIONS, Growth floor). |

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
- Leave the AI's 2,000 as it is (choice 2)?
