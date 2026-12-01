# Decision: save and load

- **Status:** Proposed. Not implemented yet. This is Phase 9 of the roadmap.
- **Decides:** how a game is saved and loaded: where, how many saves, when it saves by
  itself, and what happens to a save from an older version.
- **Where it goes once agreed:** an entry under Game structure in `docs/DECISIONS.md`,
  Controls in `README.md`, and Phase 9 ticked off in the roadmap.

## Context

A game runs 100–150 turns and closing the tab loses it. The state was kept plain,
serializable data from the start for this (AGENTS.md), and `npm test` already checks it
round-trips through JSON. The map topology isn't in the state: it's rebuilt from the
scenario (`core/context.ts`). So saving is writing the state as JSON, and loading is
reading it back and building the context again.

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| Where saves live | The browser (`localStorage`). A file the player downloads. Both. | **Both.** The browser for ease, a file for backups and moving between computers. |
| How many saves | One. A few slots. | **An autosave plus 3 slots.** |
| When it autosaves | Every turn. Every few turns. | **At the start of each of the player's turns**, once the AI turns are done. |
| A save from an older version | Try to load it. Refuse it. | **Refuse it with a clear message.** A `saveVersion` number in the save; bump it when the state's shape changes. Migrating old saves is work for later. |
| Where the buttons go | A menu. The start screen and a corner button. | **The start screen** (Continue, Load) and a **Game** button by End turn (Save, Load, Download, Upload). |

## Proposal

- **Save:** the whole `GameState` as JSON, plus `saveVersion`, the scenario id, the turn
  and the player's faction for the slot's label ("Rome · 187 BC · turn 32").
- **Load:** check the version and scenario, rebuild the context, hand the state to the
  controller, redraw the map. The view state (camera, selection) starts fresh, on the
  player's capital.
- **Autosave** overwrites one slot at the start of each player turn. **Continue** on the
  start screen loads it.
- **Download / Upload** write and read the same JSON as a `.json` file.
- A game that's over can be saved and viewed, as now, but no orders go through.

## How it would be built

- `src/game/save.ts`: `serialize(state)` and `deserialize(json)`, with the checks. No
  browser APIs here, so the tests can use it.
- `main.ts` and `ui/startScreen.ts`: the buttons, `localStorage`, file download and upload.
  `localStorage` can be missing or full: every read and write in try/catch, with a
  message if it fails.
- `game/controller.ts`: a way to replace the state and restart the turn loop.
- `tests/`: save at turn 50 of a simulated game, load, play on: the result matches a game
  that never stopped (determinism already holds).

## How we'd check it

`npm test` with the new round-trip test. In the browser: save, reload the page, Continue;
download, upload into a fresh tab; check the save's size at turn 150 fits well within
`localStorage`'s usual 5 MB.
