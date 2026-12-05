# Decision: battles — morale, frontage and battle stances

- **Status:** Proposed. Not implemented yet.
- **Decides:** how battles get deeper while staying auto-resolved: morale separate from
  soldiers, frontage by terrain with reserves, and a **battle stance** (Steady, Aggressive
  or Skirmish) that each side picks when a battle starts.
- **Replaces:** the *battle stances* and *morale and frontage* proposals, and this
  proposal's earlier layers of formation, doctrine, automatically picked tactics and
  standing orders. One choice per battle does their job, and it's measured below.
- **Where it goes once agreed:** new entries under Combat in `docs/DECISIONS.md` with the
  measured numbers, and the Battles section of `README.md`.
- **Related:** withdrawing (built: `docs/DECISIONS.md`, Combat; the defender's stance
  joins its Fight / Withdraw prompt), generals (a general's traits could favour a stance),
  [Culture traits](culture-traits.md). Supply and attrition was rejected
  (`docs/DECISIONS.md`, Movement), so nothing here depends on supply.

## Context

The player wants more interesting battles, **without a battle map**: battles stay
simulated (`resolveBattle` in `systems/combat.ts`), with a preview and a result. Three
ideas carry the depth:

- **Two bars:** will to fight (morale) is separate from men. Running out of morale means
  retreat; running out of men means destruction.
- **Limited frontage:** the ground decides how many units fight at once. The rest wait in
  reserve, and attacking from more sides widens the front.
- **A stance per battle:** how the army fights this battle (hold the line, close fast, or
  keep its distance). Each stance makes one kind of soldier stronger, so the right pick
  depends on both armies, and each stance counters another.

An earlier version of this proposal worked the tactics out automatically from formation,
a faction doctrine and standing orders. That's four layers to build and explain, and the
player never chose anything in the battle itself. A stance is one choice, made where the
odds are shown.

Today:

- A side breaks when it has lost half its soldiers, so morale *is* casualties.
- Every regiment in a stack fights from the first round.
- A beaten army fights as well as ever the next turn.
- Once you click Fight, nothing you did beforehand changes how the battle is fought, apart
  from which regiments you sent.

## Choices already made

| Question | Chosen |
|---|---|
| Battle map? | **No.** Battles stay simulated, with the preview and the result screen. |
| How battles are shaped | **A stance picked when the battle starts.** No formation, doctrine or automatic tactics. Formation stays automatic (see Frontage). |
| Which stances | **Steady, Aggressive, Skirmish.** |
| Who picks, when | **The attacker in the battle panel. When an AI attacks the player, the AI's turn pauses and the player picks**, in the Fight / Withdraw prompt that withdrawing already added (see The defender's prompt). |
| Supply, air | Out (supply was rejected; there's no air). |

## Baseline (code before withdrawing, seed 1, 100 turns, passive Rome)

Measured before withdrawing was built (#98), which roughly halved the number of battles
(836 → 382 over 8 seeds). Measure again before step 1.


| Measure | Value |
|---|---|
| Battles | 396; 35% chases of fled remnants; 22% close (within 1.5 to 1); 19% end during the volleys |
| AI attacker won | 91% (it attacks at 1.2 times the defender's strength) |
| Median rounds | 5 overall, 6 excluding chases |
| Field armies, regiments each (counted every round) | 1: 408, 2: 132, 3: 213, 4: 26, 5: 27, 6: 7 |
| Garrisons, regiments each | 1: 77, 2: 2,466, 3: 1,655, 4: 1,114, 5: 143, 6+: 31 |
| Ground under field armies | plains 354, hills 240, forest 147, mountains 62, desert 10 |
| AI armies | about 45% militia, 25% spearmen, 25% archers, 5% cavalry |

What this tells us:

- AI armies are small, so frontage mostly binds joint battles, big garrisons in rough ground,
  and the player's large stacks. That's intended: a 10-regiment stack shouldn't win just by
  being big.
- Archers are common and a fifth of battles end in the volleys, so tactics for the opening
  phase matter.
- The AI wins nearly every battle it picks. Morale that carries over adds "how fresh is that
  army?" to "how big is it?", and stances add "did you read the enemy's army?".

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| Morale | Break at half the soldiers, as now. Morale inside a battle only. **Morale that carries over** and recovers with rest. | **Carries over.** It makes pursuit, rest and worn armies matter. One number per regiment. |
| When a side loses | When its average morale hits 0. When **no regiment is left** on the line or in reserve. | **No regiment left.** Regiments drop out one by one and reserves step in. |
| Frontage | None. **A hard cap per tile.** A soft cap with a penalty. | **A hard cap.** It reads plainly ("hills: 4 on the line"). |
| Reserves joining | A dice roll each round. **As soon as a place frees up**, in order. | **In order.** Luck is already ±90% a round. |
| What a stance acts on | The whole battle (volleys, a first-round shock, the melee). **One unit special each**: charge, anti-cavalry, volleys. | **One special each.** Measured: with whole-battle effects attackers picked Skirmish in only 5% of even fights and Steady in 69%; tied to units, every stance is a real pick (see Benchmarks). |
| How strong | The measured set (Aggressive ×1.15 / ×1.25, Skirmish ×0.85). A milder set (×1.1 / ×1.15, ×0.9, anti-cavalry ×1.33). | **The measured set.** Stances swing an even fight by 31 points on average; the milder set cuts that to 23 but leaves Skirmish picked by attackers in only 12% of fights. The milder set is the fallback if picks feel like guesswork. |
| Seeing the other side's stance | Visible. **Hidden until the battle.** | **Hidden.** Whoever sees the other's pick just counters it. The panel shows each stance's odds as a range over the enemy's three replies instead. |
| Aggressive: no escape | None. While either side is Aggressive, the loser's rout losses ×1.25. | **None at first.** Measured: it changes only casualties (a beaten army loses 79% instead of 73%), never who wins. Add it if Aggressive needs a cost. |
| Garrisons | Prompted like any army. Always Steady. | **Prompted, any stance.** A garrison can't flee, so Skirmish only buys its archers' extra volley. |
| Joint battles | One stance per side. Each army its own. | **One per side**: the attacker's pick, and the defender's answer for every defending army. |
| Separate attack and defense block stats | Yes. **Not yet.** | **Not yet.** It would disturb the unit triangle (DECISIONS, Combat). |
| Battles over several turns | **No, one go.** Yes. | **One go.** Morale that carries over gives the "long fight" feel. |

## Proposal

These are starting numbers, to be tuned. With morale at full and both sides Steady, steps
1 and 2 should come close to today's results, so each step can be measured on its own.

### 1. Morale

| Rule | Starting number |
|---|---|
| Morale per regiment | 0–100, stored on `Regiment` |
| Morale damage | 3 morale per 1% of the regiment's soldiers lost, on top of the soldiers |
| Leaves the line | At 0 morale. It takes no more blows and waits behind the line |
| A side loses | When no regiment is left on the line and none in reserve can step in |
| Losers | Flee as today, and arrive with 10 morale |
| Recovery, start of the owner's turn | +20 in the field, +35 in own city, +10 while besieged |
| Better troops | Morale damage ÷ the tier's multiplier (1 / 1.3 / 1.6), and −5% per experience level |

At full morale a regiment leaves the line after losing about a third of its soldiers.
That's close to today's average, but one regiment at a time.

### 2. Frontage, reserves and flanking

| Ground | Regiments on the line per side |
|---|---|
| Plains, desert | 6 |
| Forest, hills | 4 |
| Mountains | 3 |
| City (defender) | 4, +1 per wall level |
| Each extra tile the attackers come from (joint battles) | +2 for the attackers |

- Regiments not on the line are in reserve. They take no melee blows and step in when a
  place frees up.
- **Formation is automatic:** melee regiments on the line, strongest first; archers and
  skirmishers in reserve. There's no override and nothing stored on the army. The battle
  panel shows who stands on the line and who waits.
- Archers in reserve still shoot in the volleys, over the line.

### 3. Battle stances

Each side picks one stance per battle. **Steady is today's rules, unchanged.**

| Stance | Strengthens | Volleys | Melee | If beaten |
|---|---|---|---|---|
| **Steady**: hold the line (default) | **Anti-cavalry ×1.5** (spearmen 60 → 90). Its spearmen blunt the enemy's Aggressive charge bonus, fully at 25% spearmen or more | as now | as now | as now |
| **Aggressive**: close fast | **Charge ×1.5** (cavalry 20 → 30, bodyguard 30 → 45; attacking, open ground, first melee round, as now) | the second volley counts ×0.75, for both sides | deals ×1.15, takes ×1.25 | as now |
| **Skirmish**: keep your distance | **Archers shoot a third volley, at half strength**, unless the enemy is Aggressive | its archers only | deals ×0.85, takes ×0.85 | rout losses and cavalry pursuit ×0.5 |

- Multipliers act on losses dealt, like the defense bonus. The break point, luck and the
  defense bonus are untouched.
- Skirmishers keep their single javelin throw in every stance: a second throw let a
  skirmisher regiment beat spearmen (24% → 72%) and swordsmen (22% → 65%).
- Who each stance is for: cavalry attacking archers or militia wants **Aggressive**;
  spearmen facing cavalry want **Steady**; archers facing slow infantry want **Skirmish**;
  an army expecting to lose wants **Skirmish** for the cheaper defeat.

**The attacker** picks in the battle panel. Each stance button shows its win chance as a
range, worst to best, over the defender's three possible answers ("Aggressive 58–61%").

**The defender's prompt.** When an AI attacks one of the player's armies, the AI's turn
already pauses on a Fight / Withdraw prompt if the army could withdraw. That prompt gains
the three stance buttons, each with its odds as a range, and it now opens for **every**
attack on the player's armies: an army that can't withdraw (a garrison in its own city, an
army that already withdrew) gets the stances and Fight only. To keep AI turns quick:

- Steady is pre-selected, so one click answers.
- "Same for the rest of this turn" answers any further attack this AI turn with the same
  stance.
- A setting lets the AI rule answer for the player, for those who'd rather not be asked.
- The rest works as the withdraw prompt does today: the camera, the playback of the march,
  and a save made mid-prompt reopening on it.

**The AI** picks the stance with the best worst case, from calm battles (no luck) against
each of the other side's three stances: the same rule attacking and defending, from what
it can see. It never sees the player's pick. An AI defender first decides whether to
withdraw (its chance of holding under 40%, as now), then picks its stance; it answers at
once, so AI-vs-AI battles never wait. Rebels attack outside `applyAction`, so their
battles are fought with both sides Steady and no prompt.

### 4. Small terrain rule

- Attacking across a sea crossing: the attacker deals ×0.75.
- Walls are unchanged; they already act like forts.

## Benchmarks

Measured with the game's own battle code plus the stances (a scratch harness that matches
`resolveBattle` exactly, 4,900 of 4,900 battles, when both sides are Steady). Seven
4-regiment armies of basic troops (militia and spearmen, mostly spearmen, swordsmen,
archer-heavy, mixed, cavalry, skirmishers), each attacking each other on plains, with the
defender sized so Steady against Steady is an even fight; 1,000 battles per stance pairing.
No generals, morale or frontage. "Pick" is each side's best worst case.

| Version | Unit triangle kept (regiment against regiment, plains and forest) | Attacker's pick: Steady / Aggressive / Skirmish | Defender's pick | Average swing in odds |
|---|---|---|---|---|
| Whole-battle effects (the earlier design) | 333 of 342 | 69% / 26% / 5% | 64% / 26% / 10% | 33 points |
| One special each, extra volley for all ranged units | 334 of 342 | 36% / 33% / 31% | 19% / 33% / 48% | 41 points |
| **As proposed** (archers only, third volley at half) | **340 of 342** | **57% / 24% / 19%** | **26% / 24% / 50%** | **31 points** |
| Milder (×1.1 / ×1.15, ×0.9, anti-cavalry ×1.33) | 340 of 342 | 62% / 26% / 12% | 43% / 24% / 33% | 23 points |

As proposed, in key matchups (attacker's win %, rows the attacker's stance, columns the
defender's):

| Matchup | | Steady | Aggressive | Skirmish |
|---|---|---|---|---|
| Cavalry attacks archer-heavy | Steady | 51 | 68 | 34 |
| | Aggressive | 58 | 65 | 56 |
| | Skirmish | 52 | 69 | 34 |
| Cavalry attacks mostly spearmen | Steady | 36 | 67 | 54 |
| | Aggressive | 31 | 58 | 47 |
| | Skirmish | 32 | 65 | 52 |

What it shows:

- **Each stance is picked somewhere**, within the 10–70% target on both sides.
- **The one triangle break left:** skirmishers against archers in forest, 66% → 47% when
  the archers are Skirmish.
- **Spearmen are the defensive stance:** a mostly-spearmen army on Steady holds cavalry to
  36% (51% today).
- **Aggressive cavalry against archers** is the attacker's best pick (at least 56% whatever
  the archers answer), but it comes from the melee trade and the thinner second volley, not
  the charge. **The charge is a weak lever:** ×2 instead of ×1.5 adds about 3 points,
  since it's 20 attack for one round.
- **Skirmish makes a defeat cheaper:** an outnumbered army beaten by cavalry loses 61% of
  its soldiers, against 72% on Steady.

Earlier findings that still hold:

- **Moving the break point dominates.** A stance with a 0.55 break point won 58–67% against
  every other stance, so no stance changes when an army breaks.
- **Skipping a whole volley broke the unit triangle.** A lone spearmen or militia regiment
  then beat archers. At ×0.75 for the second volley the triangle holds.

## How it would be built, in steps

Each step is merged and measured on its own.

1. **Morale.**
   - `Regiment.morale` is set at setup and when a regiment is trained. Merging averages
     it by soldiers.
   - `resolveBattle` pools morale per `Kind`, and a side loses when no regiment is left.
   - Recovery runs in the start-of-turn step (`systems/turn.ts`, `systems/armies.ts`).
   - `Troops.morale?` defaults to full, so existing combat tests keep working.
2. **Frontage and reserves.**
   - `battlefieldAt` returns the frontage, and the numbers live in `data/terrain.ts`.
   - The line is worked out in `resolveBattle` from the regiments (automatic formation);
     nothing new is stored.
   - `battleSides` counts distinct attacker tiles for flanking.
   - UI: line and reserve shown in the battle panel.
3. **Battle stances.**
   - `data/combat.ts`: `STANCES` (anti-cavalry, charge, melee dealt and taken, the
     volley rules, rout factor). `Stance` is a string union in `core/state.ts`.
   - `resolveBattle`, `routLosses`, `estimateBattle` and `battleStrength` take both
     sides' stances, defaulting to Steady, so every existing combat test stays exact.
     `BattleReport` gets both stances.
   - Built on withdrawing's pause (`GameState.pendingAttack`, `answerAttack`,
     `game/controller.ts`): `attack` gains a `stance`, stored on `PendingAttack`, and
     `answerAttack` gains the defender's `stance`. Every attack is staged and waits for
     an answer, not only one the defence could withdraw from; `answerAttack` refuses
     Withdraw when the defence can't (`canWithdraw`). The controller already answers for
     AI defenders and waits for the player. **`SAVE_VERSION` goes up.**
   - `ai/ai.ts`: a stance in every attack and in every `answerAttack`, by the
     best-worst-case rule. That's 9 calm battles per option instead of 1: measure the
     AI's time.
   - UI: three stance buttons with odds ranges in the battle panel and in the defender's
     prompt (9 × 200 preview battles; cut to 100 each if it's slow), the prompt opening
     for every attack on the player's armies, the "same for the rest of this turn" box
     and the setting, and both stances in the battle result.
4. **The terrain rule:** the sea-crossing penalty.

Throughout:

- All numbers go in `src/data/`.
- `tests/invariants.ts` gains checks that morale is within 0–100 and that every stance
  in a `BattleReport` or `PendingAttack` is valid.
- `tests/combat.test.ts` checks that the triangle holds regiment against regiment in every
  stance pairing (the known forest exception aside), and each "who it's for" line above.
- `tests/controller.test.ts` checks that an attack the player can't withdraw from still
  waits for the player's stance.

## Consequences and risks

- **This is the largest change to combat since rounds**, which is why it's built in steps.
- **The game stops more often during AI turns:** every attack on the player's armies, not
  only those it could withdraw from. Pre-selected Steady, "same for the rest of this turn"
  and the setting are there for it; count prompts per game in the simulation (withdrawing
  didn't measure how often the player sees its prompt).
- **Hidden picks are guesses.** With a 31-point average swing, a wrong guess costs a lot.
  The ranges in the panel show how much is at stake; the milder set is the fallback.
- **Snowballing:** winners keep fighting while losers recover slowly. Recovery is the lever,
  and the AI should rest armies below 40 morale.
- **Storming gets harder:** a city's frontage plus reserves lets a garrison hold out longer.
  Storming should stay the main way to take a city (DECISIONS, Sieges), so watch cities
  taken.
- **Chases get more one-sided,** since fled armies have 10 morale; Skirmish softens it.
- **The AI's 1.2 margin now includes its best stance**, so it may attack a little more
  often.
- **Cost:** stances multiply the preview's and the AI's battles by up to 9.

## How we'll know it works

- `npm run build` clean, and `npm test` passes after each step.
- `npm run units` with each stance pairing: the triangle holds.
- `npm run compare -- --base master --seeds 8`, with and without `--garrison`, after each
  step. Add these rows to `tools/compare.ts`:
  - median field-army morale
  - battles with reserves
  - battles won by the smaller side
  - how often each stance is used, attacking and defending
  - prompts the player would have seen (AI attacks on the player faction's armies)

**Targets:**

- Cities not with their first owner and factions fallen stay within ±20% of the baseline.
- The smaller side wins measurably more often.
- Fewer than 30% of battles are chases.
- Each stance is used in at least 10% of AI battles that aren't chases, and none in more
  than 70%.
- AI time per action no more than 25% higher.

Playing checks:

- A 10-stack in mountains fights 3 at a time.
- An army that just fled is cheap to finish off, but after 3 turns in a city it's back to
  full.
- The panel's ranges change with the armies: cavalry against archers shows Aggressive
  best; spearmen against cavalry show Steady best.
- When attacked, the prompt appears once, and "same for the rest of this turn" stops it
  for that turn.

## Open questions for review

- Should garrisons be prompted too, or always fight Steady to keep the prompts down?
- Is a 31-point swing right with hidden picks, or should the milder set be the start?
- Should Aggressive cavalry get a stronger, longer-lasting edge (the charge alone barely
  moves the odds)?
- Aggressive's "no escape" rout cost: in from the start, or only if Aggressive needs a cost?
- Frontage 6 / 4 / 3 and a city at 4 + walls: are these right?
- Is the sea-crossing penalty wanted? Sea crossings are the only way into Sicily, Africa
  and Britain.
