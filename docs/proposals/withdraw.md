# Decision: withdrawing from an attack

- **Status:** Proposed. Not implemented yet.
- **Decides:** whether an army that's attacked can fall back instead of fighting, how far,
  what it costs, when it can't, and how the player and the AI choose.
- **Where it goes once agreed:** a line under Battles in `docs/DECISIONS.md` with the
  measured numbers; Routs and the battle panel in `README.md`.

## Context

Only the attacker chooses whether a battle happens: the battle panel shows the odds, then
Fight or Withdraw. Whoever is attacked always fights. A small army caught by a full stack
can lose and flee, losing 10% of its survivors plus what the winner's horsemen cut down, or
it dies if it has nowhere to flee. The AI pulls its field armies back from stronger
enemies, but only on its own turn.

That's also why generals die young: most die with their whole army, caught by a stronger
enemy or shut in a city that's stormed. A lossless flight for bodyguards (#93) only raised
a fallen general's median lifetime from 5 to 8 turns. Letting the defender withdraw, in
good order, before the fight, is the clear way out: the army survives, and so does its
general.

## The rule

An army that's attacked may **withdraw** instead of fighting:

- It falls back **3 tiles**, the same way a beaten army flees (`fleeTile` in
  `systems/combat.ts`): toward its nearest city in reach, otherwise away from the enemy,
  never past or onto another faction's army or city, and never across the sea.
- **It loses nothing.** No battle, no casualties, no pursuit.
- The attacker **keeps its movement**, since no battle was fought, and may follow.
- An army can withdraw **once per round** (from the end of its own turn until the start of
  its next). A second attack that round must be fought.

It **can't** withdraw:

- if it's a garrison in its own city (it's defending the city), or besieged;
- if it has nowhere to go;
- if it's already withdrawn this round;
- if any army on its side of the battle can't withdraw. In a joint battle, armies that
  join the defender either all fall back or all fight.

### Who can catch it

Whether the attacker can catch up depends only on the movement it has left. Withdrawing 3
tiles puts the defender about 4 tiles from an attacker that was next to it, so the
attacker must cover about 3 tiles and still have 6 points left to attack. Entering a tile
costs 2 on plains or desert, 3 in forest or hills, and 4 in mountains.

| Attacker, before it attacked | Movement left | Can it catch the defender on open ground (6 + 6 points)? |
|---|---|---|
| Infantry that hadn't moved this turn | 12 | Yes, just |
| Infantry that marched in from 1 tile or more | 10 or less | No |
| Cavalry that hadn't moved | 16 | Yes, with 4 to spare |
| Cavalry that marched 2 tiles (4 points) | 12 | Yes, just |
| Anyone, through forest or hills | | About 9 points to follow, so only fresh cavalry |

So an enemy that marches up from far away can't run you down, but one already close,
especially horsemen, can catch you and force the second fight. Zones of control still
apply to the chase: an attacker that walks into another army's zone must stop there.

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| How the player decides | **A stance set in advance** on each army: "Hold" or "Withdraw from stronger armies". **A prompt during the AI's turn**: the game pauses and asks Fight or Withdraw. | **A stance.** The game today never stops in the middle of an AI's turn, and a prompt would need a waiting state and an extra action in the middle of an AI's turn. A stance needs neither, and the player can still see the odds of a threat on their own turn. The prompt could be added later. |
| What "stronger" means for the stance | The battle panel's chance of victory below a set figure. Fewer soldiers. | **Chance of victory under 40%** (`estimateBattle`, the same odds the panel shows), from the defender's side, counting joined armies. |
| The default stance | Hold. Withdraw. | **Withdraw from stronger armies** for field armies; garrisons can't withdraw anyway. Hold is a choice when you want to block a road or stall a stronger army. |
| Distance | 2. 3. The same as a rout (`COMBAT.fleeTiles`, 3). | **3, as its own number** (`COMBAT.withdrawTiles`), so it can be tuned apart from a rout. |
| Attacker's movement | Keeps it. Pays the 6-point attack cost anyway. | **Keeps it.** Paying for a battle that never happened would stop even close attackers from following. |
| Does withdrawing end the defender's next move | No. It starts its next turn as usual. | **No.** It's the attacker's turn when it happens, and the defender's movement comes back at the start of its own turn as usual. |

## The AI

- **As defender:** it uses the same stance rule, withdrawing when its chance is under 40%.
  Its cities' garrisons can't, so its defence of cities doesn't change.
- **As attacker:** it attacks only when favoured, so its targets will now often withdraw.
  It may chase with movement left, or move on to its next order. It must never send an
  invalid order: after a withdrawal it plans again from the new state, as it does after
  any battle.
- `npm test` must still find no invalid AI orders or stuck turns. A chase loop (A
  withdraws, B follows, A can't withdraw again) ends because withdrawing is once per
  round.

## Baseline (#93's values, 8 seeds, 100 turns, open / garrisoned)

| Measure | Value |
|---|---|
| Battles | 762 / 772 |
| AI field armies | 15 / 17 |
| Fallen general's lifetime, median | 8 / 8 turns |
| Generals alive at the end | 19 / 19 |
| Factions fallen | 6 / 4 |
| Cities not with their first owner | 34 / 34 |

## How it would be built

- `data/combat.ts`: `withdrawTiles: 3`, `withdrawBelow: 0.4`.
- `core/state.ts`: on `Army`, `stance: "hold" | "withdraw"` and `withdrewOn: number |
  null` (the round it last withdrew). **`SAVE_VERSION` goes up.**
- `core/actions.ts`: a `setStance` action. In `attack` (`systems/combat.ts`), before the
  battle: if every defending army may withdraw and its stance and odds say so, move it
  with `fleeTile` (no losses), log "X withdrew before Y", and end the action with no
  battle.
- `ui/dock.ts`: a Hold / Withdraw toggle on the army card. The battle panel says "they will
  withdraw" when the target would, so the player isn't surprised.
- `ai/ai.ts`: set its field armies' stance (Withdraw by default), and plan again after a
  target withdraws.
- `tests/`: the rule (distance, no losses, once per round, the cases where it can't), the
  chase (a close attacker can reach, a far one can't), and an invariant that `withdrewOn`
  is never ahead of the current round.

## How we'd measure it

- `npm run compare -- --base master --seeds 8`, and with `--garrison`. Rows: withdrawals,
  battles, battles avoided, field armies destroyed, the fallen general's lifetime, generals
  alive, factions fallen, cities changing hands, AI income.
- Variants: `withdrawBelow` 0.3 / 0.4 / 0.5; `withdrawTiles` 3 / 4.
- **What success looks like:** fewer armies destroyed outright, generals living clearly
  longer (aiming for 10+ turns), and conquest and factions fallen within the spread between
  seeds. Wars shouldn't stall: the attacker still takes cities, since garrisons can't
  withdraw.
