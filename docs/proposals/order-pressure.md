# Decision: order pressure (crowding and temples)

- **Status:** Implemented, with crowding reworked as squalor set by the city's level (see
  Public order in `docs/DECISIONS.md`). Assumes the order values from #93 (garrison
  +2 per 1% of the people, high taxes −25, Uneasy costs nothing).
- **Decides:** whether a city's size lowers its order (crowding), whether a building line
  raises it (temples), and their numbers.
- **Where it goes once agreed:** a line under Public order in `docs/DECISIONS.md` with the
  measured numbers; the order table, the buildings table and Public order in `README.md`.

## Context

Order is one formula, `cityOrder` in `systems/order.ts`: a sum of causes, each from a
number in `data/order.ts`. The bands, the riot countdown, the AI (taxes, garrison size,
capital moves) and the city screen all read it. So each mechanic here is one more term in
that sum, and the AI respects it with no change to its order logic.

After #93 cities are Uneasy about a quarter of the time, but none ever reaches Unrest, so
riots and revolts never happen. Every cause today is either fixed (taxes, capital) or
fades (conquest, harvest). Nothing grows with the city, so once a few regiments hold a
city it stays held forever, however big it gets. Growing cities only ever earn more. A
look at how other strategy games handle order agreed on two things that are missing here:

- **Pressure that grows with the city:** a city that grows larger gets harder to keep
  calm, so growth is a cost as well as a gain.
- **Order buildings:** a one-off price to set against a garrison's upkeep paid every
  turn, and a build choice that competes with markets and farms.

They also agreed on what not to do: hidden causes, rules the AI is exempt from, and chores
repeated every turn.

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| What crowding measures | People. People over the city's level limit. Growth rate. | **People above a free size.** The free size is plain and shows in the tooltip, and it reaches level-3 cities, which have no population limit (`LEVEL_POPULATION_LIMIT`). |
| Crowding's shape | Linear and uncapped. Linear with a cap. Steps by city level. | **Linear with a cap**, like distance from the capital. Uncapped would make the largest cities impossible to hold, because one army per tile already caps the garrison. |
| Does crowding touch growth | No, order only. Also slows growth. | **Order only.** Uneasy costs nothing by the player's call; a growth cut would bring that back by another route. High taxes already slow growth, so they become the brake on a big city. |
| Order buildings | None. A new line (Temples). A bonus on an existing building (Government). | **A new line, Temples**, 3 levels like the others, each needing that city level. A Government bonus would be free with growth, so it wouldn't be a choice. |
| Temple cost | Gold to build only. Gold plus upkeep. | **Gold to build only.** That's the contrast with a garrison: pay once, not every turn. |
| The AI and temples | Build in every city. Build where order is short. Never. | **Build where the city's order (without its garrison) sits under Content**, ahead of markets. It already knows each city's order. |
| The sum itself | Leave it. Sum the parts. | **Sum the parts object** in `cityOrder` and the tooltip (`ui/infoPanel.ts`). Today the total is written out by hand twice, and a term added to only one makes the tooltip's arithmetic wrong. |

## Baseline (#93's values, 8 seeds, 100 turns, open / garrisoned)

| Measure | Value |
|---|---|
| AI city-turns Uneasy | 24 / 22% |
| AI city-turns in Unrest, riots, revolts | 0 / 0, 0, 0 |
| AI city-turns on high / low taxes | 28 / 22%, 0 / 0% |
| AI garrison regiments, median | 3 / 3 |
| Cities at level 3 | 31 / 29 of 57 |
| City sizes | median about 17,000 people at turn 100; about 5 cities over 40,000 (seed 1) |
| Level limits | 8,000 people at level 1, 20,000 at level 2, none at level 3 |

What this tells us:

- **The AI has slack:** 3 regiments where `AI.orderGarrisonMax` allows 4, and it never
  needs low taxes.
- **Crowding should start near level 2's limit,** where cities are big enough to matter
  but haven't yet run away.
- **The garrison runs out in the biggest cities.** At +2 per 1% of the people, 2,000
  soldiers (a full stack) give +10 in a city of 40,000. So a cap on crowding near −20 is
  about what a full stack can offset there, and temples become the other way.

## Proposal

These are starting numbers, to be tuned against the measurements.

| Term | Rule | Starting numbers |
|---|---|---|
| **Crowding** | −1 order per so many people above a free size, at most `max` | free 15,000; −1 per 1,500; at most −20 |
| **Temples** | + order per level, built like any other building line | Shrine +5 (150 gold, 2 turns), Temple +10 (350, 3), Great temple +15 (600, 4) |

What it would mean for a city on normal taxes, not the capital but within 10 tiles of it,
with no conquest (base 60, garrison +2 per 1% of the people):

| City | Crowding | Garrison of 600 | Temple level | Order | Band |
|---|---|---|---|---|---|
| 10,000 people | 0 | +12 | none | 72 | Content |
| 25,000 | −6 | +5 | none | 59 | Uneasy |
| 40,000 | −16 | +3 | none | 47 | Uneasy |
| 40,000, high taxes | −16 | +3 | none | 22 | Unrest |
| 40,000, high taxes | −16 | +3 | Great temple | 37 | Uneasy |

So a big city on high taxes needs a temple, a much bigger garrison or lower taxes. That's
the choice the game doesn't ask today.

## How it would be built

- `data/order.ts`: `ORDER.crowding = { free, peoplePerPoint, max }`.
- `systems/order.ts`: `crowdingMalus(population)` and a `crowding` line in `parts`;
  `buildingOrder(city)` and a `temples` line. Total = the sum of `parts`.
- `data/buildings.ts`: a `temple` line in `BUILDINGS` and `BuildingType`, with
  `orderPerLevel`. `city.buildings` gains a key, so **`SAVE_VERSION` goes up**, and
  `setup.ts` starts every city at 0.
- `ui/infoPanel.ts`: "Crowding −N" and "Temple +N" in the order tooltip, and the tooltip's
  total from the same parts.
- `ai/ai.ts`: a temple in the build order where order without the garrison is under
  Content.
- `README.md` order table and buildings table; `tests/order.test.ts` for both terms.

## How we'd measure it

- `npm run compare -- --base master --seeds 8`, and with `--garrison`: Unrest, riots and
  revolts (do they start happening, and how often), Uneasy, low and high taxes, garrison
  size, temples built, level-3 cities, AI income, factions fallen.
- Variants: crowding alone; temples alone; both; crowding free size 10,000 / 15,000 / 20,000.
- `npm run levers`: no tax policy may dominate, and conquest choices must stay balanced
  (exterminating shrinks a city, which also escapes crowding: watch the conquest balance
  test).
- **What success looks like:** the AI sees Unrest now and then in its largest cities (a
  few % of city-turns, with some riots), uses low taxes or temples there, and factions
  fallen and AI income stay within the spread between seeds.
