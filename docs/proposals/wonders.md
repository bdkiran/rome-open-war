# Decision: wonders

- **Status:** Proposed. Not implemented yet.
- **Decides:** a wonder in each of the six key cities, standing from the start, and the
  bonus each gives whoever holds it.
- **Where it goes once agreed:** an entry under Cities and economy in `docs/DECISIONS.md`
  with the measured numbers, and a Wonders table in `README.md` under the key cities.

## Context

The six key cities (Roma, Carthago, Pella, Corinthus, Antiochia, Alexandria) matter only
for the key-city victory. To the AI they're like any other city, and to the player
they're worth the same gold as a city of the same size. A wonder in each makes them
prizes for their own sake, and gives each corner of the map a character.

## Agreed

- **Wonders already exist.** Each key city has its wonder from turn 1. They can't be
  built, upgraded or destroyed.
- **They give bonuses.** Whoever holds the city gets its bonus, for all their cities
  where the bonus says so. A wonder held by the Rebels gives nothing.

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| Scope of each bonus | The city only. The holder's whole faction. | **The holder's whole faction**, so holding one is worth a war. |
| Size | Small (a nudge). Strong (worth a war). | **Clearly felt, but no bigger than a level-2 building's effect.** Numbers below. |
| Taking a city with a wonder | Always kept. Lost on Exterminate. | **Always kept.** The wonder is the prize; burning it isn't on the menu. |

## Proposal

| City | Wonder | Bonus to its holder |
|---|---|---|
| Roma | Temple of Jupiter | +5 order in every city |
| Carthago | The Cothon (the round war harbour) | Mercenaries cost ×1.5 to hire and keep, instead of ×2 |
| Pella | The royal stables | Cavalry cost 25% less to train |
| Corinthus | The Diolkos (the ship road over the Isthmus) | Sea trade gold +50% |
| Antiochia | The royal mint | +40 gold a turn |
| Alexandria | The Library and the Pharos | Generals learn traits twice as often (`traitChance` ×2) |

Each bonus already has a home in the rules, so nothing new is invented: order causes,
the mercenary price, unit prices, trade, income and general traits.

On the map the wonder stands in its city as one extra landmark model. The city's Town
card lists it as a building that can't be built or lost, with its bonus in the tooltip.
The turn panel's money breakdown shows the mint's gold and the Diolkos's share of trade.

## How it would be built

- `src/data/wonders.ts`: the six wonders by city id and their numbers.
- Nothing is stored in the state: the holder is the city's owner, as with watchtowers.
- Each system asks "does this faction hold wonder X?" (`holdsWonder(state, faction, id)`):
  `order.ts`, `mercenaries.ts`, `recruitment.ts`, `cities.ts` (trade, income),
  `generals.ts`.
- The AI: no change at first. It doesn't seek key cities as such (DECISIONS, "No key-city
  chase"), so a wonder would draw it only through the city's other worth.

## How we'd measure it

`npm run compare -- --base master` and `-- --garrison`, 8 seeds × 100 turns: income of
the six holders, whether any of them snowballs (their city count over the game), and key
cities changing hands. `npm run units` for the cheaper cavalry and mercenaries.
