# Decision: battles — morale, frontage and army stances

- **Status:** Proposed. Not implemented yet.
- **Decides:** how battles get deeper while staying auto-resolved: morale separate from
  soldiers, frontage by terrain with reserves, and **army stances** set on the map (Normal,
  March, Fortify) that decide how an army moves and how it fights when caught.
- **Replaces:** the *battle stances* and *morale and frontage* proposals, and this
  proposal's earlier layers of formation, doctrine, automatically picked tactics and
  standing orders. Stances do their job with one setting per army. The measured findings
  from the battle stances work are kept below.
- **Where it goes once agreed:** new entries under Combat and Movement in
  `docs/DECISIONS.md` with the measured numbers, and the Battles and Movement sections of
  `README.md`.
- **Related:** [Withdrawing](withdraw.md) (its Hold / Withdraw setting folds into the
  stance; see Stances and withdrawing), [Ambushes](ambushes.md) (could become a fourth
  stance later), generals (a general's traits could make a stance cheaper or stronger),
  [Culture traits](culture-traits.md) (the culture flavour doctrine was meant to give).
  Supply and attrition was rejected (`docs/DECISIONS.md`, Movement), so nothing here
  depends on supply.

## Context

The player wants more interesting battles, **without a battle map**: battles stay
simulated (`resolveBattle` in `systems/combat.ts`), with a preview and a result. Two ideas
from frontline models of land combat carry most of the depth:

- **Two bars:** will to fight (morale) is separate from men. Running out of morale means
  retreat; running out of men means destruction.
- **Limited frontage:** the ground decides how many units fight at once. The rest wait in
  reserve, and attacking from more sides widens the front.

The rest of the depth comes from **what an army was doing when the battle found it**. An
earlier version of this proposal got there with formation, a faction doctrine, standing
orders and tactics worked out from all of them. That's four layers to build, balance and
explain, for choices the player makes once and then rarely sees. A **stance** is one
setting on each army, chosen on the map, with a plain trade: move fast and be caught weak,
or stand still and dig in.

Today:

- A side breaks when it has lost half its soldiers, so morale *is* casualties.
- Every regiment in a stack fights from the first round.
- A beaten army fights as well as ever the next turn.
- An army fights the same whether it just marched in or has waited on a hill for five
  turns.
- Once you click Fight, nothing you did beforehand changes how the battle is fought, apart
  from which regiments you sent and where.

## Choices already made

| Question | Chosen |
|---|---|
| Battle map? | **No.** Battles stay simulated, with the preview and the result screen. |
| A choice before each battle? | **No click before each battle.** The choice is the army's stance, set on the map beforehand. |
| Formation, doctrine, automatic tactics | **Dropped** in favour of stances. Formation stays automatic (see Frontage). |
| Supply, air | Out (supply was rejected; there's no air). |

## Baseline (current code, seed 1, 100 turns, passive Rome)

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
  army?" to "how big is it?", and stances add "was it caught on the march, or dug in?".

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| Morale | Break at half the soldiers, as now. Morale inside a battle only. **Morale that carries over** and recovers with rest. | **Carries over.** It makes pursuit, rest and worn armies matter, and gives March and Fortify something to act on. One number per regiment. |
| When a side loses | When its average morale hits 0. When **no regiment is left** on the line or in reserve. | **No regiment left.** Regiments drop out one by one and reserves step in. |
| Frontage | None. **A hard cap per tile.** A soft cap with a penalty. | **A hard cap.** It reads plainly ("hills: 4 on the line"). |
| Reserves joining | A dice roll each round. **As soon as a place frees up**, in order. | **In order.** Luck is already ±90% a round. |
| Which stances | Normal, March, Fortify. Those plus battle stances (Aggressive, Skirmish) from the earlier work. Those plus Raid and Ambush. | **Normal, March, Fortify.** Each is a clear trade every army can use. Battle stances can be added later on the measured findings below. Raiding was built once for the AI and found almost no chances (`docs/DECISIONS.md`, Movement); ambushes have their own proposal. |
| How fast March is | ×1.25. ×1.5. | **×1.5** (infantry 18, cavalry 24), with **no attacking**. Cavalry was cut from 18 to 16 so it couldn't strike from anywhere; a marching army can't strike at all, so that still holds. |
| What being caught on the march costs | Deals ×0.85. Starts with less morale. Fights alone. Can't withdraw. | **Starts at −30 morale, fights alone, and can't withdraw.** Before morale exists (step 3 built first), deals ×0.85 instead. |
| What Fortify costs | Half the turn's movement. All of it. | **Half**, and the army can't move again that turn. Moving later drops the stance and the digging in. |
| Can garrisons fortify | Yes. No. | **No.** Walls are a garrison's fortification. Storming should stay the main way to take a city (DECISIONS, Sieges), and frontage plus reserves already make it harder. |
| Separate attack and defense block stats | Yes. **Not yet.** | **Not yet.** It would disturb the unit triangle (DECISIONS, Combat). |
| Battles over several turns | **No, one go.** Yes. | **One go.** Morale that carries over gives the "long fight" feel. |

## Proposal

These are starting numbers, to be tuned. With morale at full and every army in Normal,
steps 1 and 2 should come close to today's results, so each step can be measured on its
own.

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
  panel shows who will stand on the line and who waits.
- Archers in reserve still shoot in the volleys, over the line.

### 3. Army stances

Each field army has one stance, shown on the Army card and as a mark on its banner.
Garrisons are always Normal.

| Stance | How to enter | Movement | In battle | Withdrawing |
|---|---|---|---|---|
| **Normal** (default) | Any time | As now (infantry 12, cavalry 16) | As now | Withdraws from stronger armies (withdraw proposal) |
| **March** | Only before the army moves that turn; lasts until changed | ×1.5 (infantry 18, cavalry 24) | **Can't attack**, lay siege or join a battle as a helper. If attacked: starts at −30 morale and fights alone (nearby armies on its side don't join) | **Can't withdraw** |
| **Fortify** | Costs half the turn's movement; no more moving that turn | 0 while fortified | Digs in: +5% defense for each of its owner's turns that it starts fortified, up to +15%. Recovers morale as in its own city (+35, not +20) | **Holds:** never withdraws |

- **Leaving a stance:** back to Normal any time. Leaving March caps each regiment's
  movement at its normal maximum; leaving Fortify loses the digging in.
- **Entering a city** (to garrison it or merge with its garrison) returns an army to
  Normal. A marching army can't merge into another army.
- **Marches over several turns** (right-click a distant tile) use the stance's movement,
  so a marching army's end-of-turn march goes 1.5 times as far.
- **No hiring mercenaries** while marching.
- Fortify's +5% stacks with terrain, as defense bonuses do (DECISIONS, Combat).

**Stances and withdrawing.** The withdraw proposal gives each army its own Hold / Withdraw
setting. With stances it isn't needed: **Normal** withdraws from stronger armies (chance
of victory under 40%), **Fortify** holds its ground, and **March** can't withdraw. That
makes March a real gamble (the withdraw proposal's chase table shows a close enemy, above
all cavalry, can catch an army that runs) and keeps one setting per army. If both are
agreed, the withdraw proposal is updated to match.

### 4. Small terrain rule

- Attacking across a sea crossing: the attacker deals ×0.75.
- Walls are unchanged; they already act like forts.

## Findings kept from the per-battle stances work

These were measured for per-battle stances (Steady, Aggressive, Skirmish) under today's rule
that a side breaks at half its soldiers. They matter if battle stances are added later (see
Choices to make), and must be measured again once morale is in.

- **Moving the break point dominates.** A stance with a 0.55 break point won 58–67% against
  every other stance, so morale rules must be watched for the same thing.
- **Skipping a whole volley broke the unit triangle.** A lone spearmen or militia regiment
  then beat archers. At ×0.75 for the second volley the triangle held in every matchup.
- **Counters (2,000 battles with luck, open ground):**
  - Steady beat Aggressive (61% against 36%).
  - Aggressive beat Skirmish against an archer-heavy army (55% against 12%).
  - Skirmish beat Steady when it had the archers (89% against 55%).
  - Even mixed armies came out at 41–57% in every pairing.
- **Pure melee wars got no new choice from those stances.** March and Fortify give every
  army a choice, whatever it's made of.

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
3. **Stances.**
   - `data/stances.ts`: March ×1.5 movement and −30 morale (×0.85 before morale), Fortify
     +5% a turn up to +15% and +35 recovery.
   - `Army.stance: "normal" | "march" | "fortify"` and `Army.fortifiedTurns: number`.
     **`SAVE_VERSION` goes up.**
   - A `setStance` action, checked against the entry rules above. Movement: at the start
     of its owner's turn a marching army's regiments refill to ×1.5; `attack`, sieges,
     merges and mercenary hiring refuse a marching army; `battleSides` leaves a marching
     army out as a helper and gives it none when attacked.
   - `estimateBattle` and `battleStrength` read the stance, so the preview and the AI see
     the same battle. The battle panel names it ("caught on the march", "dug in, +10%").
   - UI: a three-way stance switch on the Army card and a banner mark.
   - AI: **March** only when no enemy army it can see could reach the army next round and
     its target is more than a turn away; **Fortify** a field army that will wait where it
     is (holding a pass, or resting below 40 morale); otherwise Normal. It issues
     `setStance` only when the stance would change, so it can't loop.
4. **The terrain rule:** the sea-crossing penalty.

Throughout:

- All numbers go in `src/data/`.
- `tests/invariants.ts` gains checks that morale is within 0–100, that a garrison is
  always Normal, that `fortifiedTurns` is 0 unless fortified, and that no regiment of a
  non-marching army has more movement than its maximum.
- `tests/combat.test.ts` checks that the triangle holds regiment against regiment with
  each stance on either side.

## Consequences and risks

- **This is the largest change to combat since rounds**, which is why it's built in steps.
  Stances are the smallest of the three steps: one field, one action, a few checks.
- **Snowballing:** winners keep fighting while losers recover slowly. Recovery is the lever;
  Fortify gives a worn army a way to recover in the field, at the cost of standing still.
- **The AI on the march:** an AI that marches next to enemies is easy prey. The "no enemy
  could reach it next round" rule is there from the start, and `npm run compare` should
  count armies caught marching.
- **Faster wars:** March lets armies cross the map half as fast again. Watch cities taken
  and factions fallen.
- **Storming gets harder:** a city's frontage plus reserves lets a garrison hold out longer.
  Garrisons can't fortify, so this comes from frontage alone. Watch cities taken.
- **Chases get more one-sided,** since fled armies have 10 morale.
- **Reading the battle:** the preview and result must say what the stance did ("caught on
  the march: −30 morale").
- **Cost:** the preview's 200 battles carry more state. Measure the AI's time per action.

## How we'll know it works

- `npm run build` clean, and `npm test` passes after each step.
- `npm run compare -- --base master --seeds 8`, with and without `--garrison`, after each
  step. Add these rows to `tools/compare.ts`:
  - median field-army morale
  - battles with reserves
  - battles won by the smaller side
  - share of AI field-army turns in each stance
  - armies caught marching, and fortified armies attacked

**Targets:**

- Cities not with their first owner and factions fallen stay within ±20% of the baseline.
- The smaller side wins measurably more often.
- Fewer than 30% of battles are chases.
- AI armies use each stance (March and Fortify each in at least 10% of field-army turns),
  and fewer than 1 in 10 of AI marching turns end with the army attacked.
- AI time per action no more than 25% higher.

Playing checks:

- A 10-stack in mountains fights 3 at a time.
- An army that just fled is cheap to finish off, but after 3 turns in a city, or fortified
  in the field, it's back to full.
- An army caught on the march is shown at −30 morale in the preview and can't withdraw.
- An army fortified for 3 turns shows +15% in the preview.

## Open questions for review

- Are three stances enough, or should Aggressive and Skirmish battle stances come in a
  later step, on the findings above?
- March ×1.5 and −30 morale when caught: are these right?
- Should Fortify be open to garrisons after all (cities harder to storm)?
- Should the withdraw proposal's Hold / Withdraw setting fold into the stance, as proposed?
- Frontage 6 / 4 / 3 and a city at 4 + walls: are these right?
- Is the sea-crossing penalty wanted? Sea crossings are the only way into Sicily, Africa
  and Britain.
