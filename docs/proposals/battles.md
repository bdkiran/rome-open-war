# Decision: battles — frontage

- **Status:** Proposed. Not implemented yet. **Battle stances are built** (`docs/DECISIONS.md`,
  Combat: battle stances); this doc keeps frontage and the sea-crossing rule.
- **Rejected: morale carried between battles** (2026-12-08). The player's call: morale is a
  per-battle thing, and each unit's break share (`UnitDef.morale`) already is that. A
  beaten army pays in soldiers (battle losses, the pursuit, scattered regiments), not in a
  second bar that lingers into later turns.
- **Built: units break one by one** (2026-12-09, `docs/DECISIONS.md`, Combat: units break on
  their own). Each unit runs at its own break point, a run shakes the rest, generals steady
  their side and shake it when they fall, and troops with nowhere to flee fight to the last.
  Frontage would now decide which units are on the line to break.
- **Stale numbers.** This doc was written before the combat rework of 2026-12-05 (the stat
  tree, per-unit break shares, missiles by range). Its benchmarks and starting numbers
  predate that and must be measured again before either step is agreed.
- **Decides:** whether battles get frontage by terrain with reserves, while staying
  auto-resolved.
- **Where it goes once agreed:** new entries under Combat in `docs/DECISIONS.md` with the
  measured numbers, and the Battles section of `README.md`.
- **Related:** battle stances (built), withdrawing (built), generals,
  [Culture traits](culture-traits.md). Supply and attrition was rejected
  (`docs/DECISIONS.md`, Movement), so nothing here depends on supply.

## Context

The player wants more interesting battles, **without a battle map**. Stances gave each
battle a choice. One idea is left:

- **Limited frontage:** the ground decides how many units fight at once. The rest wait in
  reserve, and attacking from more sides widens the front. A per-regiment front was tried
  and removed (#106 → #110, `docs/DECISIONS.md`, Armies and recruitment), so frontage per
  side has to be argued against that history.

Today:

- Each unit breaks on its own at its break share, less any shaking (units breaking, a general
  falling); a side that can't flee never breaks.
- Every regiment in a stack fights from the first round.

## Proposal (starting numbers, to be measured again)

### 1. Frontage, reserves and flanking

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

### 2. Small terrain rule

- Attacking across a sea crossing: the attacker deals ×0.75.
- Walls are unchanged; they already act like forts.

## How it would be built, in steps

1. **Frontage and reserves.** `battlefieldAt` returns the frontage (numbers in
   `data/terrain.ts`); the line is worked out from the regiments; `battleSides` counts
   attacker tiles for flanking; the battle panel shows line and reserve.
2. **The terrain rule:** the sea-crossing penalty.

Each step is merged and measured on its own with `npm run compare` (8 seeds, both modes)
and the stance benchmark, since frontage changes how much the stances matter.

## Open questions for review

- Frontage 6 / 4 / 3 and a city at 4 + walls: are these right?
- Is the sea-crossing penalty wanted? Sea crossings are the only way into Sicily, Africa
  and Britain.
