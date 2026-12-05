# Decision: ambushes

- **Status:** Proposed. Not implemented yet.
- **Decides:** whether a small army waiting in a forest can hide from the enemy, what
  happens when an enemy walks into it, and how the AI is kept from seeing through it.
- **Where it goes once agreed:** the Combat and fog entries in `docs/DECISIONS.md`, and
  Fog of war and Battles in `README.md`.
- **Related:** [Battles](battles.md): the battle-stances version of it, if agreed, decides
  what the ambushed army loses. Withdrawing (built) gives the prompt an ambush reuses.

## Context

The fog hides armies the enemy can't see, but within sight every army shows. Forests only
make a defender a little stronger (+7.5%) and slow armies down, so a march through a forest
is no riskier than one over plains.

Most of an ambush is already in the code:
- **Moves stop when they run into an unseen army.** A player's move that runs into an army
  it couldn't see stops where that army blocks it (`moveEnd`, `systems/armies.ts`).
- **Battles already have the shape an ambush needs.** Every army next to either side joins
  its own side (`battleSides`, `systems/combat.ts`).
- **Attacks already pause for a human.** An attack waits for a human defender to answer
  (`pendingAttack` / `answerAttack`).

**One gap: the AI picks where to stop from the real map.** It chooses its routes from what
it can see, but `stepToward` and the other move choices in `ai/ai.ts` take the tile to stop
on from `reachableTiles` on the **real** state. So an AI move always ends where it was
aimed, and an AI army is never halted by an army it couldn't see. It would never "walk
into" an ambush. Tiles beyond a hidden army also drop out of its options, so its routes
quietly bend around it.

## What the rest of the genre teaches

Ambushes are an old idea in strategy games. Two designs are common:
- **Automatic hiding:** an army standing in woodland is hidden and strikes an enemy that
  passes next to it.
- **An ambush stance:** the stance costs movement and works on most ground, with a success
  chance from terrain and commanders.

In both, the ambushed army can't deploy, and usually can't withdraw. The common
complaints, and what this proposal does about each:

| Complaint | Here |
|---|---|
| The odds shown aren't the odds: a shown 100% still fails, or the ambush is called off with no message. | No dice: whether an army is hidden is a sight rule, and every outcome is reported. |
| The ambusher's allies join and the victim's don't. | Both sides' neighbours join, as in every battle. |
| Some armies ambush while moving, so a defender can't avoid it. | Only an army that stood still can hide. |
| Auto-resolve favours the ambusher by an amount nobody can see. | The effect is the victim losing its preparation, and the battle preview shows it. |
| The AI seems to know where hidden armies are. | The AI picks its moves from what it can see (below). |
| Players farm the AI by baiting it into the same ambush. | The AI remembers where it was ambushed (below). |
| An ambusher is forced into battles it can't win. | The ambusher chooses whether to spring it. |

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| Where an army can hide | Forest. Forest and hills. Anywhere, with a chance by terrain. | **Forest only.** No dice, and hills already give a bigger defense bonus. |
| What size can hide | Any. Up to some size. | **Up to 4 regiments.** A small force can hide, a great army can't. |
| What hides it | Standing still in the forest. A stance that costs movement. | **It didn't move during its owner's last turn**, and it isn't besieging or besieged. No new order to give. |
| Who still sees it | Nobody. Armies next to it. Scouts. | **Enemy armies and cities next to it, enemy scouts within 2 tiles, enemy watchtowers within 1 tile.** Scouting ahead is the answer. |
| What springs it | An enemy move that halts because of it. Any enemy move that ends next to it. | **Any enemy move that ends next to it**: the AI aims its moves from what it sees, so it could have aimed at that tile without knowing. |
| Whether it must attack | Always. The ambusher's owner chooses. | **The owner chooses: Spring or Stay put.** A human is asked; the AI springs when its odds are good. |
| Staying put | The enemy walks on unaware. The ambusher is seen. | **The ambusher is seen**, as any army next to an enemy is. The halted army has still lost its move. |
| Who joins | The ambusher's side only. Both sides' neighbours. Nobody. | **Both sides' neighbours, as in every battle.** |
| What the ambush does | A flat bonus (+25% in the first melee round). The ambushed army loses its preparation. | **It loses its preparation:** no withdrawing, no terrain defense, and its archers miss the first volley. If battle stances are agreed, it also fights Steady with no stance prompt. |
| The AI's knowledge | It may plan around the real map. Its moves come only from what it sees. | **Only from what it sees.** Its moves stay legal, because a move that runs into an unseen army just halts. |

## Proposal

| Rule | Number (`src/data/vision.ts`, `src/data/combat.ts`) |
|---|---|
| Hidden | an army of up to 4 regiments, on forest, that didn't move in its owner's last turn and isn't besieging or besieged |
| Seen anyway by | any enemy army or city next to it; any enemy scout within 2 tiles; any enemy watchtower within 1 tile |
| Sprung | an enemy army's move ends next to it, whether the move was aimed there or halted by it |
| The choice | Spring (attack now) or Stay put (be seen) |
| Ambush battle | the hidden army attacks, at no cost in movement; neighbours join both sides as usual |
| The ambushed army | can't withdraw; gets no terrain defense; its archers and skirmishers miss the first volley; with battle stances, fights Steady and isn't asked |

### Why "loses its preparation" instead of +25%

- **It is what an ambush is.** The victim is caught on the march: it never gets to choose its
  ground, form up or shoot first.
- **It stays separate from battle stances.** A flat +25% in the first melee round lands in
  the same round as the Aggressive stance's bonuses, and the two multiply. Taking things away
  from the victim stacks less sharply.
- **It does nothing against an army with nothing to lose.** Ambushing an army of spearmen
  in the open costs it only its withdrawal. That is a fair reason to scout for archers
  before ambushing them, as an ambush should.
- **It needs no new numbers.** Every piece is a rule that already exists, switched off for
  one side, so it can be measured before any number is picked.

### The prompt

An ambush pauses the game the way an attack on a human already does:
- **The question:** "Enemy army walks into your ambush in the forest near Alesia." It
  shows the battle preview's odds, with buttons for **Spring** and **Stay put**.
- **When it opens:** it opens for a human ambusher during an AI turn. During a human's own
  turn the AI ambusher answers at once.
- **The AI ambusher** springs when its preview chance of winning is at least
  `AI.springAbove` (start at 0.55), and otherwise stays put.
- **No second question for the victim:** it can't withdraw, and with battle stances it
  fights Steady, so a sprung ambush asks no second question.
- **The ambusher's stance:** if it is human, its stance pick joins this prompt. If it is
  the AI, it picks a stance as an attacker does.

### What the player sees

- **A hidden army of yours** shows a leaf mark on its banner.
- **An army that will hide at the end of this turn** if it stays shows a faded leaf. You
  then know before ending the turn whether it will be hidden.
- **Your hidden army is spotted:** the leaf goes, and the report says "Seen in the forest
  near Alesia".
- **Reports:** "Ambushed in the forest near Alesia" for the victim, and "Ambush sprung" or
  "Let the enemy pass, and was seen" for the ambusher.
- **No silent outcomes:** every ambush that triggers is reported to both sides.

### The AI

- **Moves aimed from what it sees.** `stepToward`, and every other choice of where to stop,
  takes its options from `reachableTiles` on the fogged state, not the real one. The move
  is still legal: `canMove` accepts any tile reachable on the mover's own view, and the
  move halts where it really must (`moveEnd`). This also lets fogged armies halt AI marches,
  as they already halt the player's. That is a change worth measuring on its own.
- **Remembering ambushes.** Where an AI army was ambushed, that forest tile counts as a
  threat in `assess.ts` for `AI.ambushMemoryTurns` (start at 5). It is avoided like a seen
  army of the size it was. This stops the player farming the same ambush.
- **Setting ambushes.** That comes later. At first AI armies hide only by chance, when they
  happen to wait in a forest. The AI uses the same fog, so it walks into the player's
  ambushes too.

## How it would be built

- **`core/state.ts`:**
  - `Army.lastMovedRound` (a plain number), so its owner can tell whether it moved last turn.
  - `GameState.pendingAmbush: { ambusher: FactionId; armyId: ArmyId; victimArmyId: ArmyId } | null`
    and an `answerAmbush { spring: boolean }` action.
  - The AI's ambush memory is a list of `{ factionId, tile, regiments, round }`.
  - Bump `SAVE_VERSION`.
- **`systems/vision.ts`:** `isHidden(ctx, state, army, viewer)`. `fogged` leaves an army
  out of the viewer's state when it is hidden from that viewer.
- **`systems/armies.ts`:** after a move (or a march step at the start of a turn) ends,
  find any army hidden from the mover that is now next to it. If there is one, stage the
  ambush:
  - a human ambusher during an AI turn gets `pendingAmbush`;
  - otherwise the ambush is answered at once.
  
  If more than one hidden army is next to the mover, the strongest one is asked first. If it
  stays put, the others are asked in turn, strongest first.
- **`systems/combat.ts`:**
  - `resolveBattle` takes an `ambush` flag: no terrain defense for the defender, and
    no first volley for its archers and skirmishers.
  - `canWithdraw` is false in an ambush.
  - The battle preview applies the same flag.
- **`game/controller.ts`:** pause the AI loop for a human `pendingAmbush`, as it does for
  `pendingAttack`.
- **`ai/ai.ts`:**
  - `answerAmbush` first, as for an attack.
  - Moves are chosen on `seen`.
  - The ambush memory is added in `assess.ts`.
- **Invariants:** a `pendingAmbush` names an existing hidden army and an enemy army next to
  it. No hidden army has more than 4 regiments or stands off forest.

## How we'd measure it

- **Tests:**
  - `npm test`, which fails if the AI ever gives an invalid order, now that its moves are
    aimed from the fogged state.
  - A controller test that a human ambusher's prompt pauses the AI turn.
  - A move test that an AI move into a hidden army's zone stops there.
- **Before any ambush exists:** the AI's moves on `seen` are a change of their own. Run it
  through `npm run compare -- --base master` first: battles, conquest and city levels
  should barely move.
- **The battle effect:** with the units harness, measure the victim's chance of winning,
  for each unit mix, against the same battle without the ambush. Aim for a swing of
  roughly 10 to 25 points for an army with archers, and near zero for one without.
- **In whole games:** count ambushes per game, how often they're sprung and how often the
  ambusher wins. Rare is fine at first. Check in the browser that a player's ambush on an
  AI march opens the prompt and that both reports appear.

## Open questions

- **Staying put:** should the halted enemy walk on with its remaining movement, unaware,
  instead of seeing the ambusher? That is truer to a forest ambush, but the moving army would
  pass through a tile it should be stopped at.
- **The size limit:** is 4 regiments right, or should it be by soldiers?
- **Watchtowers:** should they see hidden armies at all? They are cheap and never move.
- **Should cavalry armies see a little further into forest?** That would be a second counter
  besides scouts.
- **AI memory:** 5 turns, or until it next sees the tile empty?
