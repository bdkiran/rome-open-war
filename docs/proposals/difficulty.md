# Decision: difficulty levels

- **Status:** Proposed. Not implemented yet.
- **Decides:** whether the start screen offers a difficulty, and what it changes.
- **Where it goes once agreed:** an entry under Game structure in `docs/DECISIONS.md`
  with the measured numbers, and a row in the start screen's description in `README.md`.

## Context

There's one difficulty. A player who has learned the game can't make it harder, and a
new one can't make it gentler. The simplest fair way is to change the AI's economy, not
its rules: it still plays by the same rules and under the same fog, it just has more or
less gold to do it with.

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| What changes | AI income. AI income and growth. AI cheats on fog. | **AI income only.** One number, easy to explain, and it shows up as more armies and buildings. Fog stays fair. |
| How many levels | Three. Five. | **Three: Easy, Normal, Hard.** |
| Where it's stored | In the state, like the victory preset. | **In the state** (`difficulty`), so a saved game keeps it. |

## Proposal

| Level | AI factions' city gold | Player |
|---|---|---|
| Easy | ×0.8 | unchanged |
| **Normal** (default) | ×1 | unchanged |
| Hard | ×1.25 | unchanged |

The multiplier applies to the AI's city income after taxes and order, before upkeep.
Plunder, rebels and everything else stay as they are. The money breakdown of an AI
faction isn't shown to the player, so nothing new needs to be explained there; the
start screen says it in one line ("AI factions earn 25% more gold").

## How it would be built

- `src/data/gameSetup.ts`: `DIFFICULTY` with the three multipliers.
- `core/state.ts`: `difficulty` beside the victory preset. `ui/startScreen.ts`: the choice.
- `systems/cities.ts`: the income for factions whose `controller` is `"ai"`.
- `tools/simulate.ts` and `compare.ts`: a `--difficulty` flag.

## How we'd measure it

`npm run compare -- --base master --difficulty hard` (and `easy`), with and without
`--garrison`, 8 seeds × 100 turns: AI soldiers, treasuries and city levels against
Normal. Hard should mean visibly bigger AI armies without treasuries piling up (the AI
should spend the extra gold); Easy should leave no AI in debt.
