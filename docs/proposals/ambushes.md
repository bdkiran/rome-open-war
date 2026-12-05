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
| Auto-resolve favours the ambusher by an amount nobody can see. | One measured effect (the victim's first volley is halved), and the battle preview shows it. |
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
| What the ambush does | A flat bonus (+25% in the first melee round). The ambushed army loses its preparation: its first volley, its terrain defense, its stance. | **It can't withdraw, and its first volley is halved.** It keeps its terrain defense and, with battle stances, its stance pick (measured below). |
| The AI's knowledge | It may plan around the real map. Its moves come only from what it sees. | **Only from what it sees.** Its moves stay legal, because a move that runs into an unseen army just halts. |

## Proposal

| Rule | Number (`src/data/vision.ts`, `src/data/combat.ts`) |
|---|---|
| Hidden | an army of up to 4 regiments, on forest, that didn't move in its owner's last turn and isn't besieging or besieged |
| Seen anyway by | any enemy army or city next to it; any enemy scout within 2 tiles; any enemy watchtower within 1 tile |
| Sprung | an enemy army's move ends next to it, whether the move was aimed there or halted by it |
| The choice | Spring (attack now) or Stay put (be seen) |
| Ambush battle | the hidden army attacks, at no cost in movement; neighbours join both sides as usual |
| The ambushed army | can't withdraw; its archers and skirmishers shoot the first volley at half strength (`COMBAT.ambushFirstVolley = 0.5`) |

### Why a halved first volley instead of +25%

- **It is what an ambush is.** The victim is caught on the march, so its archers can't
  form up and shoot first.
- **It stays separate from battle stances.** A flat +25% in the first melee round lands in
  the same round as the Aggressive stance's bonuses, and the two multiply.
- **It does nothing against an army with nothing to lose.** Ambushing an army of spearmen
  costs it only its withdrawal. That gives a reason to scout for archers before springing,
  as an ambush should.
- **It is one number, and it was measured.** The other two pieces of "unprepared" were
  measured too, and were left out (see Benchmarks).

### The prompt

An ambush pauses the game the way an attack on a human already does:
- **The question:** "Enemy army walks into your ambush in the forest near Alesia." It
  shows the battle preview's odds, with buttons for **Spring** and **Stay put**.
- **When it opens:** it opens for a human ambusher during an AI turn. During a human's own
  turn the AI ambusher answers at once.
- **The AI ambusher** springs when its preview chance of winning is at least
  `AI.springAbove` (start at 0.55), and otherwise stays put.
- **The victim's question:** a sprung ambush is staged as an attack that can't be
  withdrawn from. A human victim of an AI ambush is caught in their own turn, so the prompt
  costs no wait. With battle stances it shows the stances and Fight only, like any army
  that can't withdraw. Without stances there is nothing to ask, so the battle is fought at
  once.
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

## Benchmarks

**How it was measured:** a scratch copy of the battle loop (it matches `resolveBattle` in
4,900 of 4,900 battles) with the ambush rules added. That copy stays out of the repo.
- **The fights:** 7 armies of 4 regiments ambush each of the same 7 mixes, 49 matchups and
  600 battles each.
- **The victim** is sized so that a normal attack wins 50%. The odds swing most at an even
  fight, so these numbers are the largest an ambush gives.
- **The battle** is fought on the victim's tile, plains or forest.

**Ambusher's win % gained over a normal attack** (average, with the range across matchups):

| Rule | Plains, victim has archers | Plains, no archers | Forest, victim has archers | Forest, no archers |
|---|---|---|---|---|
| +25% in the first melee round (old proposal) | +5 (1–10) | +7 (2–11) | +5 (1–10) | +6 (2–10) |
| No terrain defense | 0 | 0 | +20 (16–26) | +20 (13–23) |
| No first volley | +33 (22–46) | 0 | +33 (20–46) | 0 |
| No terrain, no first volley (the first draft) | +33 (22–46) | 0 | +42 (30–49) | +20 (13–23) |
| First volley ×0.25 | +27 (15–40) | 0 | +27 (14–40) | 0 |
| **First volley ×0.5 (proposed)** | **+19 (9–29)** | **0** | **+18 (8–29)** | **0** |
| First volley ×0.75, terrain ×0.5 | +9 (5–16) | 0 | +19 (14–24) | +10 (5–14) |

**With battle stances**, the stance pairs are picked as in the battles proposal: each side
takes its best worst case, and the ambusher takes its best reply when the victim can't
choose.

| Ambush rule | Plains, archers | Plains, none | Forest, archers | Forest, none |
|---|---|---|---|---|
| No terrain, no first volley, victim fights Steady | +36 (22–44) | +6 (0–33) | +44 (41–50) | +24 (15–42) |
| First volley ×0.5, victim fights Steady | +23 (9–35) | +6 (0–33) | +24 (12–35) | +6 (0–31) |
| **First volley ×0.5, victim picks its stance (proposed)** | **+19 (9–34)** | **0** | **+20 (12–34)** | **0** |

**Outnumbered:** a 4-regiment mixed army can't win an ambush against any of the mixes at 1.5
times its size, with or without the ambush rule. Its best case is 8%, against archers.
Today's battles hardly ever go against numbers, so an ambush makes a fair fight a good one.
It doesn't let a small army beat a large one.

**What this decided:**
- **The first draft was far too strong.** Losing the first volley outright swings an even
  fight by a third, and up to 46 points against an archer-heavy army. Skirmishers throw only
  once, so they lose their whole missile attack.
- **Terrain defense is the wrong piece to take away.** It does nothing on plains (no bonus
  there) and 20 points in forest, whatever the victim's mix. An ambush would then depend
  more on where the victim stood than on what it was.
- **Forcing the victim to fight Steady** adds about 4 points on average, but up to 33 in a
  few matchups. It also saves no prompt, since a human victim is caught in their own turn.
  So the victim keeps its stance.
- **A halved first volley** is the one number that lands in the aim (10–25 points against
  archers, nothing otherwise) on both terrains, with or without stances.
- **The +25% bonus** was weak (about 5 points), and it hit every mix alike.
- **For the AI's choice to spring:** an ambusher wins only where a normal attack nearly
  would. `AI.springAbove` should be checked against the preview with the ambush rule, not
  without it.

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
  - `resolveBattle` takes an `ambush` flag: the defender's first volley is multiplied
    by `COMBAT.ambushFirstVolley`.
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
- **The battle effect:** measured below; check it again with `npm run units` once built.
- **In whole games:** count ambushes per game, how often they're sprung and how often the
  ambusher wins. Rare is fine at first. Check in the browser that a player's ambush on an
  AI march opens the prompt and that both reports appear.

## Open questions

- **Staying put:** should the halted enemy walk on with its remaining movement, unaware,
  instead of seeing the ambusher? That is truer to a forest ambush, but the moving army would
  pass through a tile it should be stopped at.
- **The ambush's strength:** is the halved first volley enough? A quarter volley gives +27 against archers, if ambushes should matter more.
- **The size limit:** is 4 regiments right, or should it be by soldiers?
- **Watchtowers:** should they see hidden armies at all? They are cheap and never move.
- **Should cavalry armies see a little further into forest?** That would be a second counter
  besides scouts.
- **AI memory:** 5 turns, or until it next sees the tile empty?
