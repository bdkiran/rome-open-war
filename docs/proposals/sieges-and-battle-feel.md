# Decision: sieges and battle feel after per-unit breaking

- **Status:** Proposed. **A playtest comes first:** each item below has a "leave it"
  choice, and the playtest decides between it and the levers.
- **Decides:**
  - whether storming garrisons should stay near-hopeless;
  - whether longer battles are fine;
  - how hard a general's fall should hit.
- **Where it goes once agreed:** Combat and Sieges entries in `docs/DECISIONS.md`; the
  Battles and Sieges sections of `README.md`.
- **Related:** balance round 2 (built; `docs/DECISIONS.md`, Combat) (unit stats move there, and so do
  the storm odds below, so re-measure after it).

## Context

Per-unit breaking (`docs/DECISIONS.md`, Combat: units break on their own) made trapped
troops fight to the last, raised break points ×1.4 and gave generals a fall that shakes
their side. What it did, measured (1,200-gold garrisons behind level-1 walls, stormed with
equal gold; whole games over 24 seeds):

| Measure | Before (new rules, #118 stats) | Now |
|---|---|---|
| Swordsmen storm a militia garrison | 36% | 5% |
| Swordsmen storm a spearmen garrison | 96% | 65% |
| Mixed attackers storm a mixed garrison | 1% | 0% |
| Cities not with first owner, open / garrisoned (#118, old rules) | 42 / 41 | 40 / 40 |
| Median rounds per battle (#118, old rules) | 3 | 6 |
| Generals killed per battle / a fall changes the winner | 5% / never (#118) | 5% / 2.5% |

This is what was asked for: militia are a real garrison, and garrisons fight to the
death. Cities still change hands about as often, because sieges starve them out. Not
measured yet: how often the AI storms instead of waiting, and how many soldiers it loses
doing it.

## Choices

### 7. Storming

- **a) Leave it (recommended until the playtest).** Walls and a garrison that fights to
  the death should mean a siege, not a storm. That's the intent.
- **b) Siege works breach the walls faster.** Works already cut the walls' bonus
  (`SIEGE.wallWeakeningPerWork`). Raise that, so a long siege leaves a garrison with only
  the city's +10%. It's a number, not a new rule.
- **c) Starving garrisons fight worse.** In the last turn of supplies a besieged garrison
  can break again (its men are starving). This adds a rule, so it's not recommended.

Measure first, from whole games:
- how often the AI storms;
- its storm win rate;
- soldiers lost storming, as a share of all its losses;
- turns from the start of a siege to the city's fall.

If the AI throws armies at walls, fix that in the AI's storm check, not in the rules.

### 8. Battle length

- **a) Leave it (recommended).** 6 rounds instead of 3 only matters if the battle panel
  or the AI turns feel slower. AI time per action is up 7–13%.
- **b) Shorten rounds:** raise the kill rate so a battle takes about 4 rounds. This
  changes every battle number, so it would go through balance round 2 (built; `docs/DECISIONS.md`, Combat).

### 9. A general's fall

- **a) 25%, as now (recommended until the playtest).** It changes the winner in 2.5% of
  his battles.
- **b) 40%: "shaken hard".** It changes the winner in about 2.8% of his battles (measured
  in the general sweep), and his loss is felt more when it happens.

## Playtest checklist

- **Storming:** storm a militia-garrisoned city with a full field army. Does losing feel
  fair, and is siege the obvious answer?
- **Holding a siege:** is the time a siege takes, and the relief armies that come, fine?
- **Battle panel:** do the odds and losses for an assault read right? It shows "they
  fight to the last".
- **Pacing:** do the AI's turns feel slower? Do battle reports feel long?
- **Generals:** when your general falls, do you notice?
