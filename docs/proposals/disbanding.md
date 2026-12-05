# Decision: disbanding regiments

- **Status:** Proposed. Not implemented yet.
- **Decides:** whether a faction can disband its regiments, where, what becomes of the
  soldiers, and when the AI does it.
- **Where it goes once agreed:** a line under Armies in `docs/DECISIONS.md` with the
  measured numbers; Armies (upkeep) and the dock's army orders in `README.md`.

## Context

A regiment, once trained, costs upkeep until it dies. Nothing else ends it. A faction that
loses cities but keeps its armies can't cut its costs, and the AI has no way out of debt
but taxes. Withdrawing from an attack (Combat in `docs/DECISIONS.md`) makes this
more common: armies that used to die in battle now fall back home. In the garrisoned
100-turn test game the Britons ended up with one city and 10 regiments: upkeep 24 a turn
against income of about 20, in debt from turn 61 to the end. `npm test` fails on that.

Training takes people from a city (one per soldier, `ARMY_RULES.populationPerSoldier`).
Disbanding gives them back: the soldiers go home and work again. So it isn't only a way
to cut upkeep. In peace it turns an army back into people who grow, pay taxes and
qualify the city for its next level.

## The rule

**Disband** is an order for any of your regiments standing in **your own territory**:
- **Where they go:** the soldiers join the people of the city whose land the tile is in
  (`TileClaim.cityId`), one person per soldier, hired mercenaries as much as trained regiments.
- **What it costs:** nothing, and nothing is refunded. The regiment's upkeep stops at once,
  and its experience is lost.
- **When:** any time in your own turn, like any order, and as many regiments as you like.
- **Where you can't:** outside your own territory (enemy or unclaimed land, or at sea),
  and in a besieged city: the garrison is shut in, and so are its people.
- **What can't be disbanded:** a general's bodyguard.

**Scouts** (the spies) go back into the population too. Dismissing a scout that stands in
your own territory adds it, one person, to the people of the city whose land it's in.
Dismissed anywhere else, it's simply gone, as now. Training a scout takes no people today,
so this adds one person per scout. That's too small to matter, and it's the same rule for
everyone who goes home.

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| Where | Own territory. Only in a city. Anywhere. | **Own territory**, as asked. In a city alone would make an army out in the field march home first; anywhere would let soldiers vanish into foreign land. |
| Into which city | The city whose land the tile is in. The nearest own city. | **The city whose land it is** (`TileClaim.cityId`): it's already on every claimed tile, and it's plain on the map. |
| A city past its limit | All come back, and a city past what it can feed shrinks back as it does today. Only up to the city's level limit, and the rest are lost. | **All come back.** A city over what it can feed (`fedCapacity`, systems/cities.ts) already loses people each turn, so nothing new is needed, and squalor bites meanwhile. |
| Partly disbanding a regiment | Whole regiments only. Any number of soldiers. | **Whole regiments.** Merging already combines under-strength ones. |
| Refund | None. Part of the training gold. | **None.** Gold back would make training and disbanding a way to store gold. |

## The AI

The AI disbands only to stay out of debt:
- **When:** its gold is below zero, or its income doesn't cover its upkeep and its gold
  would run out within `AI.disbandTurns` turns (5).
- **Which:** first regiments in its own territory away from any threat (no enemy regiments near,
  the check `enemyRegimentsNear` in `ai/ai.ts` already makes for building walls first), then the cheapest to keep per unit of strength. Militia go
  first.
- **Never:** a city's last regiment, or the garrison of a city an enemy army is next to.
- **How many:** one at a time, until upkeep fits income again.

In peace it doesn't disband to grow its cities. That might be worth it, but it's a bigger
change to how the AI weighs its army, so it's left for later.

## How it would be built

- `core/actions.ts`: `disbandRegiments { armyId, regimentIds }`.
- `systems/armies.ts`: `canDisband` (owner, own territory, not besieged, no bodyguard) and `disband`,
  which removes the regiments and adds their soldiers to the city, mercenaries too. If the army is left
  empty it's removed.
- `systems/scouts.ts`: `dismissScout` adds one person to the city whose land the scout
  stands in, if that's its owner's territory.
- `data/ai.ts`: `disbandTurns: 5`. `ai/ai.ts`: `disbandAction` near the top of
  `nextAction`, ahead of training, only in debt or heading there.
- `ui/dock.ts`: a **Disband** order button for the ticked regiments, with a confirm step
  ("Disband 2 regiments? 440 soldiers go home to Capua."), greyed out with the reason
  outside your own territory.
- No change to `GameState`'s shape, so `SAVE_VERSION` stays.
- `README.md`: Armies (upkeep) and the dock's orders. `tests/`: where it's allowed, the
  people returned (mercenaries too), a bodyguard refused, an empty army removed, a scout dismissed at home and abroad, and the
  AI leaving debt.

## How we'd measure it

- `npm run compare -- --base master --seeds 8`, and with `--garrison`. Rows: regiments
  disbanded, AI factions in debt (and for how many rounds), AI income and treasury,
  regiments alive, factions fallen, cities not with their first owner.
- Measured together with withdrawing, since that's where the debt comes from.
- **What success looks like:** no AI faction stays in debt (the `npm test` rule), and
  the rest stays within the spread between seeds: disbanding should be a way out of a
  bad spot, not a new economy.
