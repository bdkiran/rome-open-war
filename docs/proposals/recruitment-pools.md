# Decision: recruitment pools

- **Status:** Parked (2026-12-23). A version was built and measured, but the user judged
  pools the wrong way to limit militia; uneven starting cities did it without a new rule.
- **Decides:** whether each unit type in a city has a limited stock of men ready to
  train, how big it is, how fast it refills, and where its people come from.
- **Where it goes once agreed:** an entry under Armies and recruitment in
  `docs/DECISIONS.md` with the measured numbers, and Training in `README.md`.
- **Related:** "Culture rosters" in `docs/DECISIONS.md`, built without pools.

## Context

A city trains one regiment a turn of anything its buildings allow, for as long as it has
gold and people. So the best unit for the gold is trained again and again, and the same
army comes out every game. The December playtest named it: tax high, train militia,
steamroll. Mercenaries already work the other way: each territory holds 440 soldiers for
hire and gets 40 back a round, so they run out.

A pool does for trained units what the supply does for mercenaries. It isn't a new kind
of rule, and it only restricts: nothing a player can do today becomes possible that
wasn't.

## Baseline (current code, 4 seeds, 150 turns, conquest preset, open / garrisoned)

| | Open | Garrisoned |
|---|---|---|
| Regiments queued that are militia | 54% | 56% |
| ...swordsmen (all tiers) | 27% | 27% |
| ...spearmen | 11% | 10% |
| ...cavalry, archers, skirmishers together | 9% | 7% |
| Soldiers under arms that are militia, turn 50 | 75% | 70% |
| ...turn 100 | 52% | 47% |
| Soldiers queued per city per turn | 16.4 | 13.5 |

The most soldiers of one unit a city queued in any 10 turns, in regiments (median / 9 in
10 cities / the most), among cities that trained the unit:

| Unit | Open | Garrisoned |
|---|---|---|
| Militia | 3 / 6 / 9 | 3 / 6 / 10 |
| Swordsmen | 3 / 5 / 9 | 2 / 5 / 9 |
| Spearmen | 1 / 3 / 7 | 1 / 3 / 4 |
| Cavalry | 1 / 3 / 7 | 2 / 4 / 7 |
| Archers | 1 / 2 / 4 | 1 / 2 / 4 |
| Skirmishers | 1 / 2 / 3 | 1 / 1 / 2 |

What this tells us:

- **Training comes in bursts.** A city averages a regiment every 10 turns or so over all
  units, but when it trains, it trains one unit many times: 6 regiments of militia in 10
  turns in one city in ten, up to one every turn.
- **So a pool sized well above the average bites only on the bursts.** It leaves a quiet
  city alone and stops the ninth militia regiment in a row.
- **The AI hardly trains cavalry, archers or skirmishers** (under 10% together). When its
  favourite runs out it has to pick something else, which is the point, but whether it
  picks well needs watching.

## Choices already made (by the user, 2026-12-23)

| Question | Options considered | Chosen |
|---|---|---|
| Where the pool's people come from | From the city when a regiment is trained, as today: the pool only limits how many can be trained. Or from the city as the pool fills: men leave the population to stand ready. | **When a regiment is trained, as today.** Nothing changes for a city that isn't training. The other way, a city with full pools is some 1,500–2,000 people smaller for good, and it needs a way to stop a pool filling. |

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| One pool per unit, or per unit and tier | Per unit (6 a city). Per unit and tier (16 a city). | **Per unit.** The building's level still sets the best tier. Sixteen pools is a lot to read on one screen. |
| Does the unit's building raise the pool | No. A bigger or faster pool at each level. | **No.** The level already gives the tier. One thing per building. |
| Militia | A pool like the others. No pool. A slower pool. | **A pool like the others**, since militia are what gets spammed. Whether it should be slower is in the sweep. |
| Retraining | Draws from the pool. Free of it. | **Draws from the pool**, as topping up mercenaries draws from the supply. Otherwise a worn regiment is a way round it. |
| A captured city | Keeps its pools. Starts empty. | **Starts empty.** A plain rule, and a taken city can't raise an army the turn it falls. |
| A besieged city | Refills. Doesn't. | **Doesn't**: it doesn't grow or train either. |
| The one-regiment-a-turn limit | Kept. Dropped. | **Kept.** Not this proposal's business. |
| Cancelling an order | Puts the men back. | **Puts them back**, with the gold, as now. |

## Proposal (starting numbers, to be swept)

| Rule | Number (`src/data/units.ts`, `POOLS`) |
|---|---|
| Each city has a pool for each unit it could ever train: militia, spearmen, swordsmen, skirmishers, archers, cavalry | counted in soldiers |
| A full pool | 2 regiments of that unit (militia 440, spearmen 360, swordsmen 280, skirmishers and archers 320, cavalry 240) |
| Refill, at the end of each of the owner's turns | a sixth of a regiment, so a regiment every 6 turns |
| Training a regiment, or retraining one | takes its soldiers from the pool, and its people from the city as today |
| Not enough in the pool | the order can't be queued: "No spearmen ready: 4 turns" |
| At the start of the game | every pool is full |
| Mercenaries, bodyguards, scouts, diplomats, boats | untouched |

With these numbers a city can train at most 3 regiments of one unit in any 10 turns (2
ready, and 1 more refilled), against 6 today in one city in ten. Over a long war it
trains one of each unit every 6 turns: 6 regiments in 6 turns if it uses them all,
against 6 of anything today.

**What the player sees:** each recruitment card shows how many regiments are ready ("2
ready", or "Next in 4 turns" when there are none), and its tooltip the refill rate. Nothing else.

**The AI** checks the pool like any other reason it can't train, and falls back to the
next unit its existing choice makes (`trainAgainst`, then `leastRepresented`). A city
that can't train what it needs in an emergency hires mercenaries, as it does today when
it has no unit building.

## Picking the numbers

Two numbers, swept together, then militia on its own:

| Variant | Full pool | A regiment every | Most in 10 turns |
|---|---|---|---|
| A | 1 regiment | 4 turns | 3 |
| B | 2 | 4 | 4 |
| C (start) | 2 | 6 | 3 |
| D | 2 | 8 | 3 |
| E | 3 | 8 | 4 |
| F | 3 | 12 | 3 |
| G | 1 | 8 | 2 |

Then the best two again with militia refilling half as fast.

Each variant: `npm run compare -- --base master --seeds 8 --turns 150`, with and without
`--garrison`, plus rows added to `tools/compare.ts` for this:

| Metric | Today | A | B | C | D | E | F | G |
|---|---|---|---|---|---|---|---|---|
| Militia share of soldiers, turn 50 / 100 | 75% / 52% | | | | | | | |
| Biggest unit's share of an army (median field army) | to measure | | | | | | | |
| Unit types in a field army of 5+ regiments (median) | to measure | | | | | | | |
| Share of training orders refused for an empty pool | 0 | | | | | | | |
| Mercenaries hired | to measure | | | | | | | |
| Soldiers per faction, turn 100 | to measure | | | | | | | |
| Battles; cities not with their first owner; factions fallen | to measure | | | | | | | |
| AI treasury, turn 100 / 150 (median) | to measure | | | | | | | |
| AI debt, invalid orders, stuck turns | none | | | | | | | |

**Best** is the variant that:

1. brings militia under a third of soldiers at turn 100, and the biggest unit's share of
   a field army under half;
2. keeps battles, cities changing hands and factions fallen within the spread between
   seeds (the war must still move);
3. doesn't raise the AI's late treasury (gold it can't spend on troops piles up: the
   existing problem), or raises mercenary hires instead;
4. among those, refuses the fewest orders, so the rule is felt least where it isn't
   needed.

`npm run levers` and `tests/balance.test.ts` must still pass (the levers model trains
militia). The results table comes back for your pick before `src/data/` or the docs
change.

## How it would be built

1. **`src/data/units.ts`**: `POOLS = { regiments: 2, turnsPerRegiment: 6 }` and helpers
   `poolSize(unit)`, `poolRefill(unit)`.
2. **`core/state.ts`**: `City.pools: Record<UnitType, number>` (soldiers ready, line units
   and militia). **Bump `SAVE_VERSION`.**
3. **`systems/recruitment.ts`**: `canTrain` and `canRetrain` check the pool (counting
   what's already queued, as `queuedPeople` does); queuing takes from it; cancelling and
   a dropped retraining order give it back; `processRecruitment` refills at the end of
   the turn, not while besieged.
4. **`systems/cities.ts`** (`captureCity`): pools set to 0.
5. **`core/setup.ts`**: pools start full.
6. **`ai/`**: nothing new if `canTrain` is what the AI already asks; check the saving
   and reserve rules don't loop on a unit that's never ready.
7. **UI** (`ui/infoPanel.ts`): "2 ready" / "Next in 4 turns" on the card; the refill in
   its tooltip.
8. **Tests**: `tests/recruitment.test.ts` (a pool empties and refills, retraining draws
   on it, cancel gives back, capture empties, siege stops refill);
   `tests/invariants.ts` (0 ≤ pool ≤ full, for every city).
9. **Tooling**: the compare rows above.

## Consequences and risks

- **Smaller armies.** If the AI can't replace its favourite, it may field less. Soldiers
  per faction is in the table for that.
- **More gold unspent.** The AI already hoards late. If pools refuse orders and it
  doesn't hire mercenaries instead, treasuries grow: criterion 3.
- **A city under threat can't mass-train.** That's intended (garrison ahead of time), but
  the AI's defence rules (relief force, reserve) were measured without it.
- **Militia are the AI's emergency unit.** With a militia pool, a last-ditch defence is
  two regiments, then mercenaries.
- **The player's opening.** Every city starts with full pools, so the first turns play as
  now; the squeeze starts around turn 5–10.

## Open questions for review

- Should the player see every pool at once (a row of six numbers in the city screen), or
  only on each card?
- Should a pool refill faster in a bigger city? I left it out: it helps the cities that
  are already strongest.
