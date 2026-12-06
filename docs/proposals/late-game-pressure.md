# Decision: late-game pressure

- **Status:** The AI turning on the leader is done (see DECISIONS, "The AI gangs up on
  the leader"), with the leader as the faction holding the most cities (6+), not 3+
  key cities: no faction ever held more than 2. The fallen capital and the AI chasing
  key cities are still proposed.
- **Decides:** three small rules that keep the late game moving: the AI turns on whoever
  is about to win, a fallen capital can break up its empire, and the AI goes after key
  cities once it's strong.
- **Where it goes once agreed:** the AI entries in `docs/DECISIONS.md` (with measured
  numbers), Public order and Your opponents in `README.md`. It also closes the backlog
  item "The AI doesn't single out the player".

## Context

Wars chip at empires and rarely end them. In the events baseline (8 seeds, 100 turns,
passive Rome), 4 factions fall and 35 of 57 cities change hands. Over 8 seeds × 100 turns
no AI won on key cities, and the most key cities one faction held was 2. The AI picks
the cheapest city to take (`chooseTarget` in `ai/assess.ts`: defenders plus
`AI.distanceWeight` per tile). It doesn't care who owns the city, or whether it's a key
city. So nobody stops a faction that's running away with the game, and nobody tries to
win.

The three parts are independent. Each can be agreed, built and measured on its own.

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| Who counts as the leader | Holds 3+ key cities. Holds the most cities by some margin. Is counting down to a key-city win. | **Holds 3+ key cities, or is counting down.** That's one city short of the goal, it's easy to read off the scoreboard, and it applies to the player and the AI alike. |
| How much the AI turns on the leader | Its cities' score ×0.75. ×0.5. Only cities next to the AI. | **×0.5** on `chooseTarget`'s score for the leader's cities, so they look half as hard to take. Committed targets still come first, so armies already on a siege don't wander off. |
| What a fallen capital does | Nothing (today). Its cities revolt at once by chance. An order malus in all its cities. | **An order malus: −25 in every city of the faction, fading over 10 turns.** It reuses the riot and revolt chain, so a well-garrisoned city holds and a neglected one goes over to the Rebels. No new dice. |
| AI chases key cities | Never (today). When it holds 2+. Always, a little. | **Key cities' score ×0.7 for a faction that already holds 2+ key cities.** A strong faction reaches for the win, a weak one still takes what's cheap. |

## Proposal

| Rule | Numbers (`src/data/ai.ts`, `src/data/order.ts`) |
|---|---|
| Leader | 3+ key cities held, or `victory` counting down for it |
| Leader's cities in `chooseTarget` | score × `AI.leaderTargetWeight` = 0.5 |
| Capital lost | a new order cause "Capital fell": −25, fading evenly over 10 turns, in every city the faction still holds |
| Key city wanted | score × `AI.keyCityWeight` = 0.7 for a faction holding 2+ key cities |

The "Capital fell" line shows in the order tooltip like "Conquered". The AI already
lowers taxes and garrisons against unrest, so it will fight the malus. That's intended:
a careful faction keeps its empire, a stretched one doesn't.

## How it would be built

- `ai/assess.ts`: `chooseTarget` multiplies the score by the two weights. The AI judges
  from what it can see, and key cities and owners are always known, so no fog issue.
- `systems/order.ts`: a `capitalFellTurn` on the faction (plain number, serializable),
  set where a fallen capital passes on, read by `cityOrder` as one more fading cause.
- Report: "Carthago has fallen: Carthage's cities are restless" (world news, `major`).

## How we'd measure it

`npm run compare -- --base master` and `-- --garrison`, 8 seeds, 100 and 150 turns:
factions fallen, cities changing hands, revolts, AI key-city wins and the turn they
happen, and how often the player's cities are the AI's targets. We're after more
factions falling and more key-city wins by turn 150, without one faction snowballing.
