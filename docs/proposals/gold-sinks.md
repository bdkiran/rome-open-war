# Decision: more to spend gold on

- **Status:** Proposed (concept). Wanted by the user, not a priority (2026-12-23). Four
  separate ideas; each can be taken or left on its own.
- **Decides:** which new uses for gold to add, if any.
- **Where it goes once agreed:** Cities and economy in `docs/DECISIONS.md` and
  `README.md`, one entry each.

## Context

AI treasuries triple between turns 75 and 100 (median 3,221 gold at turn 150), and the
playtest found the same for the player: short of gold early, nothing to spend it on
late. The higher income is welcome (the user's call, 2026-12-11); what's missing is
things worth buying once the buildings are built.

## The four ideas

| Idea | What it is | Plain version | What it touches |
|---|---|---|---|
| **Games** | Gold for order, turn by turn | A toggle on a city with a temple: pay 5 gold per 1,000 people each turn for +10 order | `systems/order.ts`, one more cause; the AI turns it on in place of a fifth garrison regiment |
| **Repairs** | Riots and storming damage buildings | A riot, or a city taken by storm, knocks one random building down a level; it's rebuilt at the usual price | `systems/order.ts`, `systems/cities.ts`; nothing new to learn |
| **A smith** | Better arms for gold | A building in three levels: regiments trained or retrained in the city get +1 / +2 / +3 attack and armor | `data/buildings.ts`, `Regiment` gains a field (a save-version bump); `npm run units` and `npm run armies` to re-check |
| **Gold in a treaty** | A sweetener | Any offer can carry gold, either way; the AI counts 100 gold as so many soldiers of strength on the offering side | `systems/diplomacy.ts`, `ai/diplomacy.ts`; the diplomacy proposal's tribute step, in a simpler form |

## Choices

| Question | Recommended |
|---|---|
| Which first | **Repairs**, then **Games**. Both use what exists, and both spend gold where the game already has a problem to solve (unrest, a city just taken). |
| The smith | **Last.** It moves battle numbers, which two balance rounds settled. |
| Gold in a treaty | **With the next diplomacy work**, not on its own. |

## How we'd measure it

`npm run compare`, 8 seeds, 150 turns: AI treasury at turns 100 and 150 (the target is a
median under about 1,500 at turn 150 without cutting income), gold spent on each new
sink, and the usual rows unchanged within the spread between seeds.

## Open questions for review

- Is a building losing a level too harsh for a riot, which already costs 5% of the
  people?
- Should Games need a building of its own, instead of the temple?
