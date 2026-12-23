# Decision: a faction leader and his heir

- **Status:** Proposed (concept). Wanted by the user, not a priority (2026-12-23).
  Numbers and a baseline come when it's taken up.
- **Decides:** whether one general is the faction's leader, what that does, and what
  happens when he dies.
- **Where it goes once agreed:** Generals in `docs/DECISIONS.md` and `README.md`.

## Context

Generals have Loyalty, and a disloyal one far from the capital may go over to the
Rebels with his army. Nothing ties that to the rest of the faction: loyalty is each
man's own. Late in a game the leader faces no crisis from inside, which is one of the
things the December playtest asked for. A leader whose standing holds the others, and
whose death shakes them, makes one out of rules that already exist.

## The concept

- One general is the **leader** (the king, or the first consul): at the start, the
  historical general where there is one.
- While he lives, every other general's Loyalty counts as higher by a share of the
  leader's Authority.
- When he dies, the **heir** takes his place: the general named by the player, or else
  the one with the most Authority. Every other general loses Loyalty for some turns,
  fading, as a fallen capital shakes order. Those under 6 may rebel, by the rule we
  have.
- A faction with no general has no leader and nothing changes for it.

## Choices

| Question | Options | Recommended |
|---|---|---|
| What the leader gives | +1 Loyalty to the others per 3 points of his Authority. A flat +1. Nothing while alive, only a shock at death. | **Per 3 points of Authority**: it gives Authority a second use. |
| The shock at his death | −1 Loyalty for 10 turns. −2. −1 per general older than the heir. | **−2, fading over 10 turns**, to be measured. |
| Who names the heir | The player. Always the highest Authority. | **Highest Authority, unless the player names another** (one button on a general's card). |
| The AI | Names nobody: highest Authority. | **Highest Authority.** |

## How we'd measure it

Rebellions by generals per game, before and after; how many take a city with them; how
many follow a leader's death within 10 turns. It should add a handful of rebellions a
game, bunched after a death, without making every succession a civil war.

## Open questions for review

- Should the leader have to stay near the capital to count, or count from anywhere?
- Should the player be told who the heir is at all times (a mark on his card)?
