# Decision: the AI spends its surplus

- **Status:** Proposed (2026-12-11). The player's call: diplomacy's richer economy stays
  (`docs/DECISIONS.md`, Diplomacy, "The income is kept"). What needs fixing is AI gold
  piling up unspent late in the game.
- **Decides:**
  - who an AI with no neighbour counts as one, so it has someone to build up against;
  - whether a built-out AI with gold to spare needs any other way to spend it.
- **Where it goes once agreed:** the AI entries in `docs/DECISIONS.md` (Diplomacy, the AI's
  war bar), with the measured numbers. Also "Your opponents" in `README.md` if the player
  would notice.
- **Related:** [AI defence](ai-defence.md): its reserve army (choice 4) is one way to spend
  a surplus, but that work is for poor factions too.

## Context

Measured on master `64482b5` against the last commit before diplomacy, 16 seeds:

- AI net income: +118% / +81% (normal / `--garrison`).
- What it's spent on: buildings +134% / +92%, troops −22% / −36%.
- AI regiments: unchanged.
- Cities at level 3 at the end: 19 → 39 of 56.
- All AI treasuries together at turn 100: ×3.8.
- Median AI treasury at turn 150: 852 → 3,221 (8 seeds; one game reached 145k).

## Findings

A diagnosis was run on 8 seeds, 100 turns: every round from turn 40, every AI faction holding
1,000+ gold, and what its own plan (`assess`) said that turn. That was 1,102 faction-rounds,
median 1,503 gold, 7 cities, 22 regiments (3 a city), and 0 regiments in the field.

| What the plan said | Share |
|---|---|
| A war target | 36% |
| Only a prospect (a neighbour to build up against) | 4% |
| **Neither, so no muster city and no field training** | **61%** |
| …of those, **no neighbour at all** | 61% of them (37% of all) |
| …of those, every neighbour an ally, a trade partner, or at peace with it for under 10 turns | 39% of them |
| Saving for a government building | 51%, but brief: a Senate costs 1,200, built the turn the treasury holds 1,300 |
| Muster city full (10 regiments) | 0% |

**The hoard is mostly isolation.** Factions with no neighbour hold **78%** of the gold of
rich AI factions at the end (8 seeds; 17 of the 32 factions holding 1,000+). They are Scythia (the largest
by far), Germania and, in some games, Egypt. These are the edge factions: no foreign
territory touches theirs, and no foreign city lies within `AI.threatRadius` (6 tiles), so
`neighboursOf` is empty. With no neighbour there is no war target and no prospect,
`muster` stays empty, and field training never starts. They build out their cities and
then save forever. The compare row "Living factions never at war all game" is 2 in every
seed; these are the two.

Before diplomacy every faction was at war with everyone, and `chooseTarget` picked the
cheapest city of any faction, distance included. An edge faction marched on distant
cities then. Diplomacy narrowed foes to neighbours, which is right for most factions but
leaves the edge ones with nobody.

The second case is treaty-locked: every neighbour is an ally, a trade partner, or at peace
with it for under 10 turns. That's diplomacy working: pacts are meant to keep peace, and
breaking faith cooldowns pass.

## Choices

| # | Question | Options | Recommended |
|---|---|---|---|
| 1 | Who an AI with no neighbour counts as one | **a)** Leave it (today): an edge faction stays at peace and saves. **b)** The nearest living faction counts as a neighbour, by distance between cities, however far. **c)** A wider radius for everyone (e.g. 9 or 12 tiles instead of 6). | **b)**, as AI behaviour only, with no new rule. It touches only factions that have nobody today. c) also makes every other faction see more neighbours, so more wars everywhere, which is a change to the war bar's balance and not what was found. |
| 2 | A built-out AI that still has gold to spare | **a)** Nothing new: measure after 1. **b)** Field regiments at home with any surplus over a threshold (e.g. 1,000 gold), up to a full stack, as a standing reserve. **c)** Retrain regiments to a higher tier with the surplus. | **a), then decide.** If 1 lets edge factions spend through war, the treasuries left are a few thousand in factions that are winning, which is fine. If not, b) is the [AI defence](ai-defence.md) reserve, and belongs in that design. |

### Picking the number (choice 1)

Variants, each on 8 seeds × 100 turns in both modes, plus 8 seeds × 150 turns:

| Variant | Who counts as a neighbour for a faction with none |
|---|---|
| A | Nobody (master) |
| B1 | The nearest living faction |
| B2 | The two nearest living factions |
| C9 | Everyone within 9 tiles (all factions, not only the isolated) |
| C12 | Everyone within 12 tiles (all factions) |

Measures (one new compare row: *AI gold held by factions with no neighbour, % at the end*):

| Measure | A (master) | B1 | B2 | C9 | C12 | Target |
|---|---|---|---|---|---|---|
| Living factions never at war all game | 2 | | | | | 0–1 |
| All AI treasuries together, turn 100 | 22.8k | | | | | well down, toward 6–10k |
| Median AI treasury, turn 100 / 150 | 1,809 / 3,221 | | | | | down |
| AI gold held by factions with no neighbour, % | 78% | | | | | under 30% |
| Factions fallen | 9 | | | | | within ±20% of A |
| Cities not with their first owner | 41 | | | | | within ±20% of A |
| Pairs at war at the end; wars started | 1; 46 | | | | | not doubled |
| Largest faction's cities, end; its lead | 19; 3 | | | | | not a runaway (lead ≤ 2× A's) |
| Cities at level 1 / 2 / 3, end | 3 / 16 / 39 | | | | | no worse |
| AI time per action | measured | | | | | at most +10% |
| Invalid orders, stuck turns, AI debt | none | | | | | none |

**Best:** the variant that meets the never-at-war and hoard targets with the smallest change
to factions fallen and wars started. If two tie, the plainer one (B1 over B2, B over C).

## How it would be built

- `ai/assess.ts`, `neighboursOf`: when the set comes out empty, add the nearest living
  faction (B1) or two (B2). Nearest is the shortest distance from any of its cities to
  theirs, the same measure `neighboursOf` already uses. Rebels never count. Everything that
  reads `neighboursOf` (prospects, war targets, diplomats' offers) then sees it.
- Reaching them is already handled: `chooseTarget` weighs distance, and boats
  (`ai/voyages.ts`) carry an army over the sea when that's quicker.
- No state change and no `SAVE_VERSION` bump.
- **Tests:** an AI faction with no foreign city within `AI.threatRadius` gets its nearest
  faction as a prospect; one with a neighbour gets nothing extra. `npm test`.

## Risks

- **An edge faction rolls up the map.** Scythia is rich by the time it acts, and a war with
  a far neighbour could end in a runaway. The largest-faction rows guard against this; the
  AI already gangs up on the leader.
- **Long marches that never arrive.** A target far away means armies on the road for many
  turns. Watch wars started against cities actually taken; if armies wander, the war bar
  could require the target to be within some number of turns' march.
