# Decision: withdrawing from an attack

- **Status:** Proposed. Not implemented yet.
- **Decides:** whether an army that's attacked can fall back instead of fighting, how far,
  what it costs, when it can't, and how the player (a prompt during the AI's turn) and
  the AI choose.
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

## How the player decides: a prompt

When an AI attacks one of the player's armies that could withdraw, **the AI's turn pauses
and the game asks: Fight or Withdraw.** The prompt is the battle panel seen from the
defender's side: the attacker, the odds (`estimateBattle`, counting joined armies), where
the army would fall back to, and two buttons. It can't be dismissed: the AI's turn waits
until the player answers, then carries on.

- **Fight:** the battle happens as it does today.
- **Withdraw:** the army falls back 3 tiles at no cost, and the AI goes on with its turn.
- If the army can't withdraw (a garrison, besieged, nowhere to go, already withdrawn this
  round), there's **no prompt**: the battle is fought, as today.
- The camera centres on the battle first, after the AI's march is played back, so the
  player sees who is coming before choosing.
- A game saved while the prompt is open (the autosave included) reopens on the prompt.

This is new for the game: today nothing stops in the middle of an AI's turn. It needs a
waiting state in the game state and an answer that comes from a faction whose turn it
isn't (see How it would be built).

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| Which attacks prompt | Every attack the army could withdraw from. Only when the odds are against it (chance of victory under a set figure); otherwise it fights without asking. | **Every attack it could withdraw from.** The player decides, not a threshold. Garrisons never prompt, so it's only field armies in the open; we count prompts per game in the simulation, and add the threshold only if it turns out to be too many. |
| When the AI withdraws (as defender) | The battle panel's chance of victory below a set figure. Fewer soldiers. | **Chance of victory under 40%** (`estimateBattle`, the same odds the panel shows), from the defender's side, counting joined armies. |
| What the attacker sees beforehand | Nothing. "They may withdraw" on the battle panel when the target could. | **"They may withdraw"**, so the player isn't surprised when an AI army slips away. The AI's answer itself isn't shown in advance. |
| Distance | 2. 3. The same as a rout (`COMBAT.fleeTiles`, 3). | **3, as its own number** (`COMBAT.withdrawTiles`), so it can be tuned apart from a rout. |
| Attacker's movement | Keeps it. Pays the 6-point attack cost anyway. | **Keeps it.** Paying for a battle that never happened would stop even close attackers from following. |
| Does withdrawing end the defender's next move | No. It starts its next turn as usual. | **No.** It's the attacker's turn when it happens, and the defender's movement comes back at the start of its own turn as usual. |

## The AI

- **As defender:** it answers the same question the player is asked, through the same
  action, withdrawing when its chance is under 40%. It answers at once, so AI-vs-AI
  battles never wait. Its cities' garrisons can't withdraw, so its defence of cities
  doesn't change.
- **As attacker:** it attacks only when favoured, so its targets will now often withdraw.
  It may chase with movement left, or move on to its next order. It must never send an
  invalid order: after a withdrawal it plans again from the new state, as it does after
  any battle. While its attack waits for an answer it sends nothing.
- `npm test` must still find no invalid AI orders or stuck turns. A chase loop (A
  withdraws, B follows, A can't withdraw again) ends because withdrawing is once per
  round, and the second attack is fought without a prompt.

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

- `data/combat.ts`: `withdrawTiles: 3`; `data/ai.ts`: `withdrawBelow: 0.4`.
- `core/state.ts`: on `Army`, `withdrewOn: number | null` (the round it last withdrew).
  On `GameState`, `pendingAttack: { attacker: FactionId; defender: FactionId; attack:
  <the attack action> } | null`. **`SAVE_VERSION` goes up.**
- `core/actions.ts` / `systems/combat.ts`: in `attack`, before the battle, if every
  defending army may withdraw, don't fight: set `pendingAttack` and stop there. A new
  `answerAttack { choice: "fight" | "withdraw" }` action resolves it: Fight runs the
  stored attack's battle; Withdraw moves the defenders with `fleeTile` (no losses), sets
  `withdrewOn`, and logs "X withdrew before Y". `answerAttack` is the one action taken by
  a faction whose turn it isn't: only the defender, only while an attack is pending.
  Every other action, from anyone, is refused while one is pending.
- `game/controller.ts`: after each AI action, if an attack is pending, ask the defender:
  an AI defender answers at once (`nextAction` returns its `answerAttack`); for the
  player, the AI loop stops and waits. The player's `dispatch` of `answerAttack` starts
  it again, as any dispatch does. A loaded save with a pending attack waits the same way.
- `tools/simulation.ts` and the tests' game loop: hand a pending attack to the
  defender's AI the same way.
- `ai/ai.ts`: `answerAttack` first in `nextAction` when its army is the one attacked
  (like `settleAction`); plan again after a target withdraws.
- `ui/battlePanel.ts`: a defender's view (odds, where it would fall back, Fight /
  Withdraw), opened by `main.ts` whenever `pendingAttack` names the player as defender;
  the attacker's view says "they may withdraw" when the target could.
- `tests/`: the rule (distance, no losses, once per round, the cases where it can't), the
  chase (a close attacker can reach, a far one can't), the controller waiting for the
  player and resuming on the answer, a save made mid-prompt loading back into it, and
  invariants: `withdrewOn` never ahead of the current round, and a pending attack always
  names live armies on adjacent tiles.

## How we'd measure it

- `npm run compare -- --base master --seeds 8`, and with `--garrison`. Rows: withdrawals,
  prompts the player would have seen (attacks on the player faction's field armies),
  battles, battles avoided, field armies destroyed, the fallen general's lifetime, generals
  alive, factions fallen, cities changing hands, AI income.
- Variants: `withdrawBelow` 0.3 / 0.4 / 0.5; `withdrawTiles` 3 / 4.
- **What success looks like:** fewer armies destroyed outright, generals living clearly
  longer (aiming for 10+ turns), and conquest and factions fallen within the spread between
  seeds. Wars shouldn't stall: the attacker still takes cities, since garrisons can't
  withdraw.
