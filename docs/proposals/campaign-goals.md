# Decision: campaign goals, a short campaign and a long one

- **Status:** Proposed. Not implemented yet. The user's direction (2026-12-23): a short
  campaign won by taking out rivals, a long one by holding a number of regions and the
  key cities.
- **Decides:** the ways to win offered on the start screen, each faction's rivals, the
  numbers, and whether AI factions can win the same way.
- **Where it goes once agreed:** Game structure in `docs/DECISIONS.md` with the measured
  numbers; "How to win" in `README.md`.

## Context

Two ways to win today: **Conquest** (last standing) and **Key cities** (4 of the 6 great
capitals for 5 turns; the default). Both are the same goal for all sixteen factions, and
the six capitals are far from most of them: a game as the Britons or Scythia has nothing
nearby to aim at. A rival gives every faction an enemy of its own from turn 1, and a
shorter game to finish. One city stands in each region and no city is ever founded, so
"regions held" is cities held: 57 on the map.

## Baseline (current code, 4 seeds, 150 turns, conquest preset, open / garrisoned; 8 games)

| | Turn 50 | Turn 100 | Turn 150 |
|---|---|---|---|
| Cities the leader holds, each game | 10, 15, 12, 12 / 10, 14, 9, 14 | 12, 14, 22, 17 / 13, 29, 14, 20 | 14, 26, 24, 17 / 20, 39, 25, 17 |
| ...median | 12 | 15.5 | 22 |
| Key cities the leader holds, each game | 0, 3, 0, 1 / 1, 2, 2, 1 | 0, 2, 3, 2 / 2, 4, 3, 2 | 2, 2, 3, 4 / 2, 5, 4, 2 |
| Factions alive (of 16) | 10–12 | 6–10 | 3–7 |

- **Factions fall early and often**: 10 a game on average, half of them by turn 48, a
  quarter by turn 28. (Rome falls early in sims because nobody plays it.)
- **Would an AI win a short campaign by luck?** With the rival lists below and the rule
  "your rivals have fallen, whoever beat them", in **all 8 games** some AI faction's
  rivals had all fallen while it lived, first at turns 18–37 (median 20), and 3–6
  factions a game by turn 150. So "rivals fallen" alone hands out wins for doing
  nothing. It needs a second condition.
- **Long campaign.** At turn 150 the leader held 20 cities and 3 key cities in 3 of the
  8 games, 20 and 4 in 2, 25 and 4 in 2. Under today's rule (4 key cities, no size
  needed) an AI wins in 11 of 16 games by turn 150, median turn 110 (DECISIONS, "No
  key-city chase"), and in 2 of 16 by turn 100 in the culture-rosters baseline.

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| What's on the start screen | Short and Long. Short, Long and Conquest. | **Short, Long and Conquest.** Conquest costs nothing to keep and tests use it. Today's "Key cities" becomes Long. |
| Short: what "taking out" means | Your rivals have fallen, whoever beat them. You took each rival's last city. You hold each rival's first capital. | **Fallen, whoever beat them, and you hold a set number of cities.** "Whoever" is the plain rule (no tracking of who struck last, no way to be robbed of a win by an ally's final blow); the city count is what stops a win for sitting still, which the baseline shows would happen in every game. |
| Short: how many cities | 8. 10. 12. 15. | **12**, to be swept: the leader's median at turn 50. |
| How many rivals | One. Two. By faction. | **Two for most, one for the three with a single natural enemy** (Egypt, Numidia: below). |
| Long: the numbers | 20 cities and 3 key cities. 20 and 4. 25 and 4. | **20 cities and 4 key cities, for 5 turns in a row**, to be swept. It keeps today's key-city rule and adds size, so a faction can't win from four lucky capitals. |
| Can AI factions win | Yes, by the same goals. The goals are the player's only. | **Yes.** Any faction can win today; keeping that keeps the pressure on. |
| Does the AI chase its rivals | No change. A rival's cities count as cheaper to take. | **Cheaper, ×0.8** (as the leader's count ×0.5 today), so wars follow the rivalries and factions behave differently from each other. Measured before it's kept. |
| A rival that falls to rebels or revolt | Counts. Doesn't. | **Counts**: fallen is fallen. |

## Proposal

| Preset | Your faction wins when | It loses when |
|---|---|---|
| **Short campaign** (the default) | its rivals have fallen and it holds 12 cities at the end of its turn | it falls, or another faction wins |
| **Long campaign** | it holds 20 cities and 4 of the 6 key cities at the end of 5 of its turns in a row | the same |
| **Conquest** | it's the last faction standing | it falls |

Last standing wins under every preset, as now.

**Rivals** (in the scenario, `romanWorld.ts`; starting picks for review):

| Faction | Rivals | | Faction | Rivals |
|---|---|---|---|---|
| Rome | Carthage, Samnites | | Numidia | Carthage |
| Samnites | Rome, Greeks | | Germania | Gauls, Dacia |
| Carthage | Rome, Numidia | | Scythia | Dacia, Pontus |
| Macedon | Greeks, Thrace | | Thrace | Macedon, Dacia |
| Greeks | Macedon, Samnites | | Spain | Carthage, Gauls |
| Seleucids | Egypt, Pontus | | Britannia | Gauls, Germania |
| Egypt | Seleucids | | Dacia | Thrace, Scythia |
| Gauls | Rome, Germania | | Pontus | Seleucids, Scythia |

Every rival is a neighbour, or the nearest power across a strait. Most rivalries run
both ways.

**What the player sees:** the start screen names the chosen faction's rivals under the
preset. The Overview's Factions tab marks them, and shows cities held against the number
needed. The strip over the bottom bar that counts down a key-city win today shows any
faction one step from winning ("Gauls: rivals fallen, 11 of 12 cities").

## Picking the numbers

`npm run compare` gets a `--victory short|long|conquest` option, and a row for who won,
how, and when. 8 seeds, 150 turns, with and without `--garrison`:

| Variant | AI wins by turn 50 / 100 / 150 | Median winning turn | Winners with fewer than 10 cities |
|---|---|---|---|
| Short, rivals fallen only (for reference) | | | |
| Short, 8 cities | | | |
| Short, 10 | | | |
| Short, 12 | | | |
| Short, 15 | | | |
| Long, 20 and 3 | | | |
| Long, 20 and 4 | | | |
| Long, 25 and 4 | | | |
| Each of the above with rivals ×0.8 for the AI | | | |

**Best**, for Short: an AI wins in no more than a quarter of games before turn 50, and
in most by turn 150, so a player has time but not for ever. For Long: an AI wins in no
more than a quarter of games by turn 100, and in about half by turn 150. The AI's ×0.8
is kept only if wars between rivals rise and nothing else in the compare table moves
beyond the spread between seeds. The table comes back for your pick.

The AI numbers only bound it: how long a **player** takes is judged by play, since Rome
is passive in sims.

## How it would be built

1. **`data/gameSetup.ts`**: `VictoryPreset = "short" | "long" | "conquest"`, and the
   numbers (`shortCities`, `longCities`, `keyCitiesNeeded`, `holdTurns`).
2. **Scenario**: `rivals: FactionId[]` on each faction in `romanWorld.ts`.
3. **`core/state.ts`**: rivals kept on `Faction`; `VictoryReason` gains `"rivals"` and
   `"long"`. **Bump `SAVE_VERSION`.**
4. **`systems/victory.ts`**: `trackKeyCities` becomes the long goal (adds the city count);
   a new check for the short goal at the end of each faction's turn; the same
   announcements and countdown.
5. **`ai/assess.ts`** (`chooseTarget`): a rival's cities ×`AI.rivalCities`.
6. **UI**: start screen, Overview, the countdown strip, the victory and defeat screens.
7. **Tests**: `tests/victory.test.ts` (each preset wins and doesn't; a rival lost to
   rebels counts; a faction can't win while under the city count).

## Consequences and risks

- **Short may end a game the player was enjoying.** The victory screen already lets the
  map be looked at but takes no more orders; "play on" is a possible follow-up, not in
  this proposal.
- **A faction whose rivals are weak wins sooner.** Numidia's one rival, Carthage, fell in
  7 of 8 baseline games, in 3 of them by turn 38. The city count is the brake; if Numidia or Egypt
  still win too often, they get a second rival.
- **Simulations and tests** use the default preset; changing the default changes when
  whole-game tests end. They may need to pin Conquest or Long.

## Settled by the user (2026-12-23)

- Rome's rivals are Carthage and the Samnites; the rest of the table stands.
- Short is the default. Simulations and whole-game tests keep an explicit preset (Long)
  so they run as long as they do now.

## Open questions for review

- Should the long goal's city count scale with the faction (fewer for one that starts
  with 2 cities, as Macedon does)? I kept one number for everyone.
