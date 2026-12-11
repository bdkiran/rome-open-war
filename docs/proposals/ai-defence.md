# Decision: how the AI defends its cities

- **Status:** Built (2026-12-11) with 1b, 2a, 3a, 4b, 5a; measured in `docs/DECISIONS.md`
  ("The AI's generals ride out; a reserve"). Proposed 2026-12-10. The player's view: the AI should defend better, by
  rallying to save a city or by garrisoning its border towns more. It shouldn't get a
  quick patch now. This doc collects what was measured, so the fix can be designed as a
  whole.
- **Decides:**
  - whether a general leaves a garrison that can't hold;
  - how the AI sizes a threatened garrison;
  - whether it keeps a reserve army that rides to threatened cities;
  - what it does about attackers it can't see.
- **Where it goes once agreed:** the AI entries in `docs/DECISIONS.md` ("The AI defends its
  cities", AI priorities), with the measured numbers. Also the "Your opponents" section of
  `README.md`.
- **Related:**
  - [Sieges and battle feel](sieges-and-battle-feel.md): item 7 asks how often the AI
    storms. That's answered below.
  - [Diplomacy](diplomacy.md): it changes who counts as a threat.
  - [Generals as characters](generals-as-characters.md): characters are worth more if
    they live.

## Context

Generals got two hit points (PR #121), but their lives grew only from about 8 turns to 9.
The reason: 90% of generals who die are inside a garrison that is stormed. When a garrison
is stormed, it has nowhere to flee, so it fights to the last. The rout and the wound don't
save its general. Generals rarely die in field battles: 7% of deaths. Another 3% die in
battles fought to the death outside a city.

So the question is not how battles kill generals. The question is why AI cities fall to
storms so easily.

## What the AI does today

- **Garrison size** (`assess` in `ai/assess.ts`): the most of three needs, capped at 10
  regiments.
  - The base: 2 regiments, 3 in the capital, 1 in an interior city.
  - Enough soldiers to keep order.
  - `AI.garrisonPerThreat` 0.8 regiments for each enemy regiment within
    `AI.threatRadius` 6 tiles. Only field armies count: enemy armies standing in their
    own cities don't. The count is made on the fogged view.
- **Relief** (`findRelief`): only for a city under siege. A relief force gathers at the
  nearest own city and attacks the besiegers at `AI.reliefMargin` 1.0.
- **Sallies:** a besieged garrison attacks at `AI.sallyMargin` 1.0, and at worse odds
  when its supplies run out.
- Nothing reacts to a city that is threatened but not yet besieged.

## Findings

Measured on 8 games (seeds 1–4, 100 turns, with and without `--garrison`), on the
`generals-live-longer` branch. The diagnosis scripts used `simulate()`'s `onAction` hook.

**What kills generals** (all general deaths):

| Where | Share |
|---|---|
| In a garrison that was stormed | 90% |
| Beaten in the field | 7% |
| Fighting to the death outside a city | 3% |

**Storms:**

| Measure | Value |
|---|---|
| Assaults on garrisoned cities | 1,595 |
| Won by the attacker | 1,274 (80%) |
| Assaults on a city already under siege | 59 (4%) |
| Attacking soldiers per defending soldier, median | 2.5 |
| Garrisons that fell with a general inside: their size | mostly 1–3 regiments |

When the two sides spend equal gold, storming almost never works: swordsmen take a militia
garrison 5% of the time (Sieges and battle feel). Storms succeed in real games because the
attacker brings about 2.5 times the soldiers. And storms, not sieges, take the cities: few
cities are besieged first.

**The owner's last turn before the city fell** (1,241 cities taken by assault):

| Measure | All cities | With a general |
|---|---|---|
| Attackers 2–6 tiles away | 67% | 71% |
| Attackers next to the city | 4% | 6% |
| Attackers farther away, or not traceable (merged or split on the way) | 29% | 22% |
| Attackers the owner could actually see (fog) | 51% | — |
| Garrison soldiers, median | 248 | 246 |
| Attacking soldiers, median | 720 | 736 |
| Own field soldiers within 4 tiles, median | 0 | 0 |
| Garrison plus field soldiers within 4 tiles would match the attackers | 33% | 23% |
| Garrison regiments the AI's own plan wanted, median | 3 | — |
| Garrison regiments it had, median | 2 | — |
| Had fewer than its plan wanted / short by 2 or more | 45% / 34% | — |
| A regiment was queued in that city | 34% | — |
| The owner's gold, median / under 100 | 105 / 48% | — |
| Share of the owner's regiments in the field rather than in cities, median | 31% | — |
| Cities the owner held, median | 5 | — |

What this says:

1. **The AI often doesn't see the blow coming.** Half the time the attackers are hidden by
   fog at the end of the owner's last turn. So its plan wanted 3 regiments, not the 6 that
   0.8 per enemy regiment would ask against about 7 regiments.
2. **It can't pay for even that plan.** Nearly half the owners have under 100 gold, and
   45% of the doomed garrisons were below the AI's own target.
3. **Its troops are spread thin.** About 70% of its regiments sit in cities, 2–3 per city.
   An enemy army of about 7 regiments can take any one of them, and there's no field
   army nearby to help.
4. **Relief almost never applies.** Only 4% of the cities that fell were under siege first.
5. **Rallying alone saves at most a quarter of these cities** (23–33%). That's how often
   every soldier within 4 tiles would even match the attackers.

Underneath all of this: an attacker who gathers his army beats a defender who spreads his.
The AI does exactly that to its neighbours, and that's how factions fall. Any fix has to
keep conquest going. The last-standing and key-cities victories need factions to fall.

### Measured again after diplomacy (2026-12-11)

The same measures on master (`64482b5`: diplomacy, boats and generals' stats) against the
last commit before diplomacy (`0ecbff5`), 8 seeds, 100 turns, normal / `--garrison`:

| Measure | Before diplomacy | Master |
|---|---|---|
| Fallen generals' lifetime, median | 11 / 13 turns | 16 / 16 |
| Generals' deaths in a stormed garrison | 84 / 84% | 77 / 78% |
| Assaults on AI garrisons won by the attacker | 81 / 81% | 85 / 84% |
| Assaults on a city already under siege | 3 / 5% | 6 / 6% |
| Attackers per defender, median | 1.8 / 1.8 | 1.9 / 1.8 |
| Fallen cities: attacker seen on the owner's last turn | 61 / 63% | 73 / 70% |
| Fallen cities: owner's gold, median; under 100 | 99, 50% / 109, 46% | 112, 45% / 101, 49% |
| Fallen cities: own field soldiers within 4 tiles, median | 0 / 0 | 0 / 0 |
| Fallen cities: garrison plus field within 4 tiles would match | 30 / 31% | 28 / 32% |

What changed: fewer battles (wars are short), so generals live longer, and allies share
sight, so the owner sees the blow coming more often. Findings 2 to 5 stand: the cities
that fall belong to broke owners, spread thin, with no field army near. Finding 1 is weaker,
which leaves choice 2 (remembering unseen armies) even less needed.

The factions with gold to spare aren't the ones losing cities. Since diplomacy, AI
treasuries pile up late (median 1,809 at turn 100, against 820 before; see
`docs/DECISIONS.md`, Diplomacy), but in the factions that are winning. A reserve (choice
4) has to work for a poor faction too.

## Choices

| # | Question | Options | Recommended |
|---|---|---|---|
| 1 | A general in a garrison that can't hold | a) Stays (today). b) Rides out before the enemy arrives. | **b.** At the start of its turn, the AI checks a garrison with a general that faces a visible threat it can't match (`estimateBattle` with the garrison trapped). The general's regiment leaves for the nearest own city that isn't threatened, or joins a nearby field army. If neither is in reach, he stays. This is AI behaviour only, with no new rule. The city still falls, but he lives. It targets 90% of general deaths, and the player can do the same. |
| 2 | Attackers the AI can't see | a) Leave it: fog is fair, and the player has the same fog (today). b) The AI remembers armies it saw in the last few turns. c) The AI builds watchtowers on threatened borders more often. | **a for now.** b needs memory stored in the game state, which means a `SAVE_VERSION` bump and new state to keep in step. c already exists as a choice. Revisit if 3 and 4 aren't enough. |
| 3 | How big a threatened garrison should be | a) 0.8 per enemy regiment, as today. b) Count the threat by strength (`battleStrength` against the garrison, with the walls) rather than by regiment count. c) Raise `garrisonPerThreat`. | **a until 4 is measured.** The plan is already short because the AI is broke and can't see, not because the number is low. A bigger target would pull troops from attacks and from the reserve in 4. |
| 4 | A reserve that rides to threatened cities | a) None (today). b) A faction with 4+ cities keeps one field army near the middle of its land. When an enemy army it can see comes within a few tiles of one of its cities, the reserve marches there if it can arrive first and the city plus the reserve would match the threat. c) Extend relief from besieged cities to threatened ones, using any field army. | **b, after 1.** It answers the spreading-thin problem directly. A garrison buys a turn, and the reserve arrives. c reuses existing code, but the measure shows there's usually no field army nearby to send. The reserve's size comes out of the garrisons that 3 already caps. |
| 5 | Where the gold comes from | a) Nothing changes: the reserve competes with attacks. b) The reserve counts toward the upkeep headroom like a garrison. | **a.** Keep it plain: the AI already balances attack and defence through `chooseTarget` and `launchMargin`. Measure whether attacks slow down. |

When to build:
- Choice 1 can be built any time.
- Choices 3 and 4 should come after [Diplomacy](diplomacy.md). With peace, a threat is any
  army that could attack, including those of factions at peace (surprise attacks). The
  threat count has to be designed for that world, not for today's war with everyone.

## How it would be built

- **Choice 1:** in `ai/ai.ts`, a step after relief and before musters.
  - For each own garrison with a general, compare `estimateBattle` against the strongest
    visible enemy army within reach of the city.
  - If the garrison loses, move the general's regiment toward the nearest safe own city or
    field army. Use the normal march orders, so every action stays valid.
  - New numbers in `src/data/ai.ts`: `AI.abandonMargin` (the odds at which a garrison
    counts as lost), and how many tiles the safe city or army may be.
- **Choice 4:** `assess` gains a `reserve` target.
  - The muster city: the own city closest to the faction's other cities.
  - The rally city: the threatened city the reserve can reach before the threat.
  - `ai.ts` keeps one field army out of `chooseTarget` launches while the faction holds
    `AI.reserveCities` or more cities.
  - New numbers: `AI.reserveCities` (4), `AI.reserveRegiments`, and `AI.rallyRadius`
    (about 3 tiles).
- **Tests:**
  - A general in a garrison facing a visible army three times its size rides out when a
    safe city is in reach, and stays when none is.
  - The reserve marches to a threatened city and not to an unthreatened one.
  - `npm test` (no invalid AI actions, no debt).

## How we'd measure it

Run `npm run compare -- --base master --seeds 8` and `-- --garrison`, plus the diagnosis
scripts above, before and after.

| Measure | Today | Target |
|---|---|---|
| General lifetime, turns (median) | 9 / 9 | clearly up |
| Generals killed in stormed garrisons | 90% of deaths | down |
| Assaults won | 80% | lower, but cities still fall |
| Cities not with their first owner, open / garrisoned | measured on the base | within ±20% |
| Factions fallen | measured on the base | within ±20% |
| Doomed garrisons with field help within 4 tiles (choice 4) | median 0 soldiers | up |
| AI gold, median; AI in debt | measured on the base; never | about the same; never |
| AI time per action | measured on the base | at most +25% |
| Invalid orders, stuck turns | none | none |

## Risks

- **Turtling.** If defence works too well, wars stall and fewer factions fall. The ±20%
  bands on cities taken and factions fallen guard against this.
- **The player exploits the reserve.** A feint draws the reserve away from the real
  target. That's fine; it's a choice the player can make. The reserve should only answer
  armies it can see, so it can't be pulled across the map by nothing.
- **A general who rides out every time** makes it easier to take a city. This is the
  intent: the city falls, and the general survives to take it back.
