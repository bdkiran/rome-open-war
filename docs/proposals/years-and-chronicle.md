# Decision: years and the chronicle

- **Status:** Proposed. Not implemented yet.
- **Decides:** whether turns are shown as years (218 BC onward), and whether the end of
  a game shows a chronicle: how each faction rose and fell, and the key moments.
- **Where it goes once agreed:** a line under Game structure in `docs/DECISIONS.md`, and
  a sentence in `README.md` (Controls and the victory screen).

## Context

The turn counter is a bare number, and the game-over screen says only how the game was
won. A date gives the game its setting, and a look back at the end turns a 100-turn game
into a story to remember ("Carthage peaked at 11 cities in 171 BC, then fell to Egypt").

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| How long a turn is | A season. A year. | **A year.** 218 BC to 69 BC over 150 turns, the age of the Republic's rise. Seasons would want season rules, which this doesn't add. |
| Crossing into AD | Handle it. Ignore it. | **Handle it** (no year 0: 1 BC is followed by AD 1). Games rarely get there, but the code should be right. |
| What the chronicle shows | A chart only. Key moments only. Both. | **Both:** a line chart of each faction's cities by year, and a list of key moments. |
| What gets recorded | Cities. Cities, soldiers and gold. | **Cities and soldiers** each round, per faction: 2 small numbers × 16 factions × turns. |
| Key moments | Every major log entry. A short list of kinds. | **Factions falling, key cities changing hands, the player's cities won and lost, generals rising and dying, revolts.** |

## Proposal

- The turn panel shows "217 BC" instead of "Turn 2", with the turn number in its tooltip.
  Reports and battle results are dated the same way.
- Every round, a snapshot of each faction's cities and soldiers is added to the state.
- Key moments are kept as a list of short entries (year, text, factions), apart from the
  log, which keeps only the latest entries.
- The game-over screen gets a **Chronicle** tab: the chart (factions in their colours, the
  player's line thicker) and the moments, newest last.

## How it would be built

- `src/data/gameSetup.ts`: `startYear: -218`. `render/format.ts`: `formatYear(turn)`.
- `core/state.ts`: `history: { turn, cities: Record<FactionId, number>, soldiers: ... }[]`
  and `chronicle: { turn, text, factions }[]`: plain data, so saves keep them.
- `systems/turn.ts`: the snapshot at the start of each round. The places that already
  call `addLog` with `major` also add a chronicle entry.
- `ui/gameOver.ts`: the tab, with the chart drawn as an inline SVG.

## How we'd check it

`npm test` (the state stays plain JSON; check its size at turn 150 stays small, about
16 × 2 × 150 numbers). In the browser: the year moves each round, and a finished game's
chronicle tells its story.
