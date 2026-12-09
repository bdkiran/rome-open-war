# Decision: balance round 2 — robust stances and army guards

- **Status:** Proposed. Follows per-unit breaking (`docs/DECISIONS.md`, Combat: units break
  on their own), whose retune left these open.
- **Decides:** whether cavalry charging screened archers is a rule, how far a number may
  move before a stance pick flips, and the second retune of unit stats and formations
  against those plus the army report measured over several seeds.
- **Where it goes once agreed:** a Combat entry in `docs/DECISIONS.md` with the measured
  numbers; the unit and stance tables in `README.md`.
- **Related:** [Battles](battles.md) (frontage would change every number here, so if it's
  agreed first, this waits for it).

## Context

The retune for per-unit breaking passes every repo test, but left five things open:

| # | Open item | Today | Target |
|---|---|---|---|
| 2 | Line units' worth spread at 800 gold (4 seeds) | ×1.19 | ≤ ×1.15 |
| 3 | Best army found, full / 800 / 1,500 gold (average of 4 seeds; worst seed) | 78 / 72 / 75% (84%) | ≤ 80% on every seed |
| 4 | Cavalry attacking screened archers (3 cavalry + 1 spearmen against 3 archers + 1 spearmen) | picks Skirmish | Aggressive? (choice 1) |
| 5 | AI attacks in Skirmish, whole games | 12% (#118: 22%) | 10–70% (the stance goal); higher welcome |
| 6 | Stance picks on cliffs | cavalry Skirmish armor ×1.20: Skirmish best in 0 of 36 battles; ×1.21: 19 | no pick flips within ±5% of any number |

Why they were left open:

- **Single-seed guards.** The search judged the army report on one seed. Over 4 seeds its
  best candidate measured 0.01–0.02 worse in worth and about 5 points worse in best-army
  win chance than the search thought.
- **Cliffs.** The stance tables sit on knife edges. Rounding broke two checks, and both
  had to be fixed by hand. Item 4 flips on the spearmen's shield at 0.01 against 0.
- **Item 4 is a search check, not a repo test.** It was one of three "who it's for"
  checks the stance work agreed. The other two hold, and both are in the tests.

## Choices

1. **Is "cavalry charge shooters" a rule?**
   - **a) Yes (recommended).** It's the cavalry's job in the roster ("a charge and a bonus
     against men on foot run down shooters"). It becomes a repo test, like the other two
     checks.
   - **b) No.** Drop the check. Cavalry screening against arrows is also a fair choice.
2. **How to keep picks off cliffs**
   - **a) Robustness in the search (recommended).** A candidate scores against the worst
     of itself and 6 copies with every number nudged up to ±5% at random. Shipped numbers
     then hold under rounding and small later tweaks. No new rule.
   - **b) The AI stays Steady unless another stance's worst case is better by 3+ points.**
     This smooths the AI's picks but adds a rule, and Steady would take most battles
     (Skirmish use falls further).
   - **c) Leave it,** and fix rounding by hand each time.
3. **How the army report counts**
   - **a) The average of 4 seeds, and the worst seed's best army ≤ 80% (recommended).**
     It costs about 4× the guard time, so the guards run on the top 60 only, as now.
   - **b) One seed, as now.**

## The search (if 1a, 2a, 3a)

- **What's searched:** the same unit stats and formation numbers as the last retune, with
  prices, sizes, upkeep and morale fixed. It starts from today's numbers and the 6 last
  finalists.
- **The score:**
  - the stance goals;
  - three who-checks (cavalry now required);
  - roster cells;
  - every stance useful;
  - the robust worst-of-7;
  - the 4-seed guards: militia ≤ 0.37, spread ≤ ×1.15 at both golds, best army ≤ 80%.
- **The run:** same chain as before, overnight. The 6 best go to whole games over 24 seeds;
  then a before/after table, and you pick.

## How we'd measure

| Measure | Today | Target |
|---|---|---|
| Every repo test (with the cavalry check if 1a) | pass (no cavalry check) | pass |
| Picks unchanged with every number ±5% | no (cliffs at ±1%) | yes |
| Spread, 800 / 1,500 gold (4 seeds) | ×1.19 / ×1.16 | ≤ ×1.15 |
| Best army, worst of 4 seeds | 84% | ≤ 80% |
| Militia worth, 1,500 gold (4 seeds) | 0.36 | ≤ 0.37 |
| AI attacks in Skirmish / Aggressive | 12 / 65% | 10–70% each |
| Swing, all / line armies | 19 / 23, 33 / 33 | not lower |
| Cities not with first owner, open / garrisoned | 40 / 40 | ±20% |
| AI time per action | 113 / 115 | ≤ +25% |
| Invalid orders, stuck turns, debt | none | none |
