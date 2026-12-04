# Decision: generals and politics — triumphs and ambition

- **Status:** Proposed. Not implemented yet.
- **Decides:** whether a victorious general can be celebrated in the capital (a triumph),
  and whether a great general left far away for too long can turn on his faction.
- **Where it goes once agreed:** the Generals entries in `docs/DECISIONS.md`, and the
  Generals paragraph of `README.md`.
- **Related:** Events (built; see `docs/DECISIONS.md`) (its Rebels turn would let a rebel general's army
  march; without it, he holds where he stands).

## Context

Generals are built: they rise from wins, learn up to six traits, and die in battle by
chance (`data/generals.ts`, `systems/generals.ts`). Today a great general is purely an
advantage, and the longer he's in the field, the better. A triumph gives a reason to
bring him home. Ambition is the other side: the better he gets and the longer he's away,
the more he's a risk. Both use systems that already exist (order and the Rebels).

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| What earns a triumph | Any general. One with 2+ traits who won a battle since his last triumph. | **2+ traits and a win since his last triumph.** One triumph per campaign, not one per turn. |
| What a triumph gives | Gold. Order. Both. | **Order: +10 in every city of the faction, fading over 8 turns**, plus a report everyone hears. |
| How to hold one | Automatic when he ends a turn in the capital. A button in the general's card. | **Automatic** at the end of the owner's turn, if his army stands in the capital. No new action. |
| Ambition at all | No. Yes, for great generals only. | **Yes, for generals with 4+ traits.** Ordinary generals are never a risk. |
| What raises the risk | Distance. Time away. Both. | **Time away:** turns in a row ending more than 12 tiles from the capital. The clock starts at 10 such turns. |
| What happens if he rebels | His army goes over to the Rebels. He takes a city too. | **His army goes over to the Rebels**, him included, where it stands. If it stands in one of our cities, that city goes with it. |
| Does the AI face it | Yes. No. | **Yes, by the same rule.** The AI doesn't plan around it at first; we measure how often it bites. |

## Proposal

| Rule | Number (`src/data/generals.ts`) |
|---|---|
| Triumph needs | 2 traits, a win since his last triumph, his army in the capital at the end of the owner's turn |
| Triumph gives | +10 order in every city, fading over 8 turns ("Triumph" in the order tooltip) |
| Ambition applies to | the army's leader, with 4+ traits |
| Ambition clock | turns in a row ending more than 12 tiles from the capital; reset by ending a turn within 12 |
| Chance to rebel | 5% a turn once the clock reaches 10, +2% a turn after that |

His card shows the clock once it starts ("Restless: 3 turns from Rome"), and a report
warns the turn the risk begins. Bringing him home, or within 12 tiles, resets it and can
earn a triumph on the way.

## How it would be built

- `General`: `lastTriumphTurn` and `turnsAway` (plain numbers).
- `systems/generals.ts`: at the end of the owner's turn, check triumphs, count the clock,
  roll the seeded RNG. A rebellion moves the army's `owner` to the Rebels (and its city's,
  if it's in one), through the same code as a revolt in `systems/rebels.ts`.
- `systems/order.ts`: "Triumph" as a fading cause, like "Revolt put down".

## How we'd measure it

`npm run compare -- --base master` (and `--garrison`), 8 seeds × 150 turns: how many AI
generals reach 4 traits, how many rebel, cities lost to them, and order in AI cities.
Expect few rebellions (great generals are rare); if none ever happens, lower the trait
bar to 3.
