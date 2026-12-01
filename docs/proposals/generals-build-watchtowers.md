# Decision: only generals build watchtowers

- **Status:** Proposed. Baseline measured, not prototyped.
- **Decides:** who can build a watchtower, and where they have to be.
- **Where it goes once agreed:** the Watchtowers entry in `docs/DECISIONS.md` and the
  Watchtowers section of `README.md`.
- **Related:** [Generals hire mercenaries](generals-hire-mercenaries.md) (the same idea:
  generals get jobs off the battlefield).

## Context

Today a watchtower is bought from anywhere: pick any tile of your own region (not a city),
pay 150 gold, and it stands at once. Nothing needs to be there. The proposal: **only a
general builds one, where his army stands.** A tower becomes something a general leaves
behind on campaign or along a border, not a purchase from the capital.

## Current numbers

8 games, seeds 1–4, 100 turns, without and with `--garrison`. Distances are measured
from the tower to the builder's nearest army at the moment it was built.

| | Without garrison | With garrison |
|---|---|---|
| AI towers a game | 15–26 | 19–28 |
| …with any army of theirs within 3 tiles | 13–20 (most) | 12–22 (most) |
| …with a general within 3 tiles | 2–4 (8–18%) | 2–11 (11–42%) |
| …while the faction had no general at all | 6–16 | 2–8 |
| Nearest general (median, tiles) | 12–22 | 5–11 |
| AI factions still without a general at turn 50 | about 5 of 13 | about 5 of 13 |

What this means:

- **Towers would fall sharply** unless the AI sends generals to build them. Most towers go
  up near an army, but rarely near a general.
- **No towers before the first general** (median turn 10–14), and about a third of
  factions would have none at turn 50.
- Scouts become the early-game sight, which they already mostly are.

## Choices

| # | Question | Options | Recommended |
|---|---|---|---|
| 1 | Where the general must be | **a)** His army stands on the tile. **b)** On it or next to it. | **a)**: simplest to read on the map. |
| 2 | Whose land | **a)** Only your own region, as now. **b)** Anywhere he stands, enemy land too. | **a)**. A tower's owner comes from its region, so a tower in enemy land would belong to the enemy. Forward towers would need a new owner rule. |
| 3 | Cost to the army | **a)** None beyond the gold. **b)** Building ends the army's movement. | **a)**. Being there is the cost; ask if towers should also slow a campaign. |
| 4 | Price | 150 gold, as now, or cheaper now that it's harder to place. | **150** to start; adjust after measuring. |

## Proposed rules

- A watchtower can be built only on a tile where an army of yours with a general stands.
  The other rules stay: your own region, not a city, no tower there yet, 150 gold, built at
  once.
- Refused, with a reason: "Only a general can build a watchtower here."
- **AI:** when a general's army stands on a tile of a border region that has no tower, it
  builds one there, after its buildings, as now. It doesn't send a general out of his way
  just to build one.

## How it would be built

- `systems/watchtowers.ts`: `canBuildWatchtower` adds the check: `armyAt(state, tile)` is
  ours and `hasGeneral` (from `systems/generals.ts`). Today's "an enemy army stands here"
  check is covered by it.
- `ai/ai.ts`: the tower pick looks only at tiles where its generals' armies stand, instead
  of the tile nearest the closest foreign city.
- UI: the build button moves to the army card of an army with a general (on a tile it can
  build on), instead of the tile panel.
- `README.md`: the Watchtowers section.

## Tests

In `tests/watchtowers.test.ts`, `build` first places a Roman army with a general on the
tile. The sight tests then move that army away before checking what the tower alone sees,
since the army sees too. And:

- **Change** "is refused off your own land, on a city, twice on one tile, or without the
  gold": add "or with no general there".
- **Add** "is built only where a general's army stands: not by an army without one, not on
  an empty tile".

```ts
// Helpers to add: withGold, withArmy, reason (as in mercenaries.test.ts), a spearmen
// regiment, and a general's bodyguard regiment (as in generals.test.ts).
it("is built only where a general's army stands", () => {
  const s = withGold(newGame(), 1000);
  const tile = outerRomanTile(s);
  assert.match(reason(canBuildWatchtower(s, "rome", tile)), /Only a general/); // empty tile
  const plain = withArmy(s, { id: "armyT", owner: "rome", tile, regiments: [spearmen] });
  assert.match(reason(canBuildWatchtower(plain, "rome", tile)), /Only a general/);
  const led = withArmy(s, { id: "armyT", owner: "rome", tile, regiments: [spearmen, general] });
  assert.equal(canBuildWatchtower(led, "rome", tile).ok, true);
});
```

`tests/aiGovernment.test.ts` keeps `buildWatchtower` among the spending orders, and
`tests/simulation.test.ts` fails on any invalid AI tower order.

## How we'd measure it

With `npm run compare -- --base master` (and `--garrison`), 8 seeds:

- AI towers a game: from 15–28 to a number the player finds reasonable. If it falls below
  about 5, let the AI send an idle general to a border tile.
- Level-3 cities: may rise. Gold that went on towers goes on the Senate (towers once cost
  level-3 cities, per DECISIONS).
- AI scouts and battles: no clear change.

## Open questions for review

- Factions with no general can't build towers at all. Fine, given scouts?
- On the tile, or next to it as well (choice 1)?
- Should towers in enemy land be possible later (choice 2)? They'd need their own owner
  rule.
