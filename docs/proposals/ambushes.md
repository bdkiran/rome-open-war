# Decision: ambushes

- **Status:** Proposed. Not implemented yet.
- **Decides:** whether a small army waiting in a forest can hide from the enemy, and
  what happens to an enemy that walks into it.
- **Where it goes once agreed:** the Combat and fog entries in `docs/DECISIONS.md`, and
  Fog of war and Battles in `README.md`.
- **Related:** [Battles](battles.md) (an ambush bonus would fit its morale rules).

## Context

The fog hides armies the enemy can't see, but within sight every army shows. Forests only
make a defender a little stronger (+7.5%) and slow armies down. A march through a forest
is no riskier than one over plains. The move rules already handle running into an army
the mover couldn't see (it halts where that army blocks it, `systems/armies.ts`). So an
ambush is mostly a sight rule plus a bonus.

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| Where an army can hide | Forest. Forest and hills. | **Forest only.** Hills already give a bigger defense bonus. |
| What size can hide | Any. Up to some size. | **Up to 4 regiments.** A small force can hide, a great army can't. |
| What hides it | Standing still in the forest. Any army in the forest. | **It didn't move during its owner's last turn**, and it isn't besieging. |
| Who still sees it | Nobody. Armies next to it. Scouts. | **Armies and cities next to it, and scouts within 2 tiles.** Scouting ahead is the answer to ambushes. |
| What the ambush does | Nothing extra: the mover just halts. The ambusher strikes first. | **The ambusher attacks at once, before the mover's owner can act, with +25% in the first melee round.** The ambushed army can't withdraw. |

## Proposal

| Rule | Number (`src/data/vision.ts`, `src/data/combat.ts`) |
|---|---|
| Hidden | an army of up to 4 regiments, on forest, that didn't move in its owner's last turn |
| Seen anyway by | any enemy army or city next to it; any enemy scout within 2 tiles |
| Sprung | when an enemy army's move halts next to it because of it |
| Ambush battle | the hidden army attacks, +25% damage in the first melee round; costs it no movement |

A hidden army of yours shows a leaf mark on its banner, so you know it's hidden. The
reports say "Ambushed in the forest near Alesia". The AI plays under the same fog, so it
walks into ambushes too. Choosing to set ambushes is a later AI step; at first AI armies
only hide by chance, when they happen to wait in a forest.

## How it would be built

- `systems/vision.ts`: an army that meets the rule is left out of the enemy's visible
  armies unless one of the "seen anyway" cases holds. Its owner needs `movedThisTurn`
  (or the turn it last moved) on the army: a plain number.
- `systems/armies.ts`: where a move halts at an army it couldn't see, check whether that
  army was hidden; if so, resolve a battle with it as the attacker and an `ambush` flag.
- `systems/combat.ts`: the flag adds the bonus to the first melee round.

## How we'd measure it

`npm test` (the AI must still never issue an invalid order when a hidden army blocks
its plan) and `npm run compare -- --base master`: count ambushes per game and their win
rate. If they never happen in AI games, that's fine for a first step; check in the
browser that a player's ambush on an AI march works.
