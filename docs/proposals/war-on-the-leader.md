# Decision: war on the leader

- **Status:** Proposed. The lever is in the game but does nothing yet: the leader's
  `warStrength` in `src/data/difficulty.ts`, at the usual 1 on both difficulties.
- **Decides:** whether AIs put whoever is winning, usually the player, first when they
  choose whom to go to war with.
- **Where it goes once agreed:** Diplomacy and the AI entries in `docs/DECISIONS.md`, and
  the war and leader rules under the AI in `README.md`.
- **Related:** Difficulty (`docs/DECISIONS.md`, Game structure): on Hard, AIs turn on the
  player this way, leading or not.

## Context

The AI already half gangs up on the leader (the faction with strictly the most cities, 6
or more): its cities count as half as hard to take (the leader's `targetWeight`). But that
only matters to a faction already free to fight the leader. To start a war, a neighbour
needs 0.6 times the soldiers of the leader and its allies, plus 0.3 for each war it's in
(`DIPLOMACY.strengthToAttack`). The bigger the leader's army, the fewer neighbours dare,
so a player who is far ahead is left alone.

AIs now attack several cities at once, which makes games faster but lets one AI run away
with the map, and it's uncertain how much harder it makes the game.

**Since opinions (2026-12-25)** everyone's opinion of the leader falls each round, which
makes neighbours readier for war with it: wars on the leader went from 2 to 9 a game (0.6
to 4.5 with a strong stand-in). The numbers below were measured before that.

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| Whom they put first | The leader, whoever it is. The human player, always. The human player, only while leading. | **The leader.** A player who is winning is the leader, so it falls on them when it should. It also holds back a runaway AI, and nobody is singled out for being human. The other two haven't been measured. |
| How much readier for war | Half the usual strength. A quarter. Any strength. | **A quarter.** Half did nothing clear alone. Any strength was about as hard, but the stand-in fell by turn 100 in 6 to 8 of 40 games against 3, and it lets a hopeless neighbour declare war. |
| Peace with the leader | As now. Never. | **As now.** Never making peace, tried with war at any strength, did no better. |
| Who is exempt | Allies and trade partners. Nobody. | **Allies and trade partners**, as in every war: treaties are the leader's way out. |

## Proposal

| | Now | Proposed |
|---|---|---|
| Strength needed to go to war with the leader | 0.6 of its soldiers, +0.3 a war | 0.15, +0.075 a war |
| Everyone else | 0.6, +0.3 a war | Unchanged |

## What was measured

Games of 150 turns: 40 against a strong stand-in for the player (Rome's AI with a head
start, on the rules from before several cities) and 32 between AIs only. "Now" is one more target for every 4
cities held, with only armies within 12 tiles answering a siege.

| Mean | Before several cities | Now | **Now + quarter strength** | Now + any strength |
|---|---|---|---|---|
| The stand-in's cities, turn 100 | 18.5 | 14.9 | **11.0** | 10.4 |
| The stand-in's cities, turn 150 | 24.7 | 17.3 | **9.7** | 10.3 |
| It reaches 30 cities | 16 of 40 | 11 | **4** | 4 |
| It's conquered by turn 100 / 150 | 1 / 4 | 6 / 17 | **3 / 17** | 7 / 16 |
| Factions fallen by turn 100 / 150 | 6.4 / 9.5 | 8.1 / 11.2 | **7.7 / 10.4** | 7.6 / 10.4 |
| Biggest AI's cities, turn 150 | 22.0 | 32.0 | **24.8** | 23.9 |

- **It needs several cities at once.** A quarter of the strength without it moved nothing (22.4 of
  the stand-in's cities at turn 150 against 23.4, 16 games).
- **No pile-on seen.** The stand-in was in about one war at a time in every version, and
  never more than 5 when looked at every 25 turns.
- **It may be too hard.** The stand-in has three times the gold and full armies, and
  still falls in 17 of 40 games. It's an AI, so a person should defend better; only
  playing it will tell.

- **Measured again (2026-12-24)** with a stand-in that also attacks several cities at once
  (16 games): 28.8 of its cities at turn 100 became 21.6 at a quarter of the strength and
  25.4 at half.

## How it would be built

- `src/data/difficulty.ts`: `warStrength` 0.25 for the leader, on one difficulty or both.
- A test in `tests/aiTargets.test.ts`: a neighbour too weak for an ordinary war goes to
  war with the leader, and an ally or trade partner doesn't.
- No change to the saved state.

## How we'd measure it

Again on the code as it then is: `npm run compare -- --base master --runaway` and open
games, 24 seeds or more, since the stand-in's results vary widely between seeds. Then a
few games played by hand, with the leader at a quarter and at half the usual strength.
