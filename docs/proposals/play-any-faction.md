# Decision: play any faction

- **Status:** Proposed. Not implemented yet.
- **Decides:** whether the player can choose a faction other than Rome on the start
  screen, and what changes when they do.
- **Where it goes once agreed:** a line under Game structure in `docs/DECISIONS.md`; in
  `README.md`, "The scenario" says you choose a faction, Rome by default.
- **Related:** [Culture traits](culture-traits.md) (factions would then play differently,
  not just start differently), [Senate missions](senate-missions.md) (who gives the
  missions when you're not Rome).

## Context

Each faction already has `controller: "human" | "ai"`. Rome is the human in
`data/scenarios/romanWorld.ts`, and `main.ts` finds the player as the faction whose
controller is `"human"`. So the rules don't care who the player is. The start screen
already chooses how to win; it can choose who you are too. Carthage with five cities
across the sea, Egypt in the corner, or the Britons on an island are very different
games, so this adds a lot of replay value for little code.

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| Which factions | All 16. A shortlist of the big ones. | **All 16.** Small factions are hard starts, and that's part of the fun. The picker shows each one's city count so the player knows. |
| How to choose | A list. Click a faction on the map. | **A list on the start screen**, in the faction's colour, with its cities and culture. Rome first, and chosen if the player picks nothing. |
| Text that says "Rome" | Leave it. Use the player's faction name. | **Use the player's faction name** wherever the UI means "you" (victory and defeat screens, status line, start screen). |
| Random faction | No. A "Random" entry. | **A "Random" entry**, rolled from the seed. Cheap. |

## Proposal

- The start screen gains a **Faction** choice next to **How to win**.
- `setup.ts` takes the chosen faction id and sets its `controller` to `"human"` and
  Rome's to `"ai"`. The scenario data stays as it is.
- The camera opens on the player's capital.
- Nothing else changes: same map, same cities, same rules.

## How it would be built

- `ui/startScreen.ts`: the list. `core/setup.ts`: a `playerFaction` option, defaulting to
  the scenario's human.
- Search for anything that assumes Rome (`"rome"`, "Roma", "Rome") outside the scenario
  data and the key-city list, and switch it to the player's faction.
- `tests/`: a game set up with a different human faction runs and passes the invariants.

## How we'd check it

Start a game as Carthage, as Egypt and as the Britons in the browser: the camera, the
panels, the reports, the money breakdown and the victory and defeat screens all speak for
that faction, and Rome plays as an AI. `npm test` is unchanged, since AI-vs-AI games have
no human.
