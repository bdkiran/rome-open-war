# Decision: battles — morale and frontage

- **Status:** Proposed. Not implemented yet. **Battle stances are built** (`docs/DECISIONS.md`,
  Combat: battle stances); this doc keeps the two steps left, and the sea-crossing rule.
- **Stale numbers.** This doc was written before the combat rework of 2026-12-05 (the stat
  tree, per-unit break shares, missiles by range). Its benchmarks and starting numbers
  predate that and must be measured again before either step is agreed.
- **Decides:** whether battles get morale that carries over between battles, and
  frontage by terrain with reserves, while staying auto-resolved.
- **Where it goes once agreed:** new entries under Combat in `docs/DECISIONS.md` with the
  measured numbers, and the Battles section of `README.md`.
- **Related:** battle stances (built), withdrawing (built), generals,
  [Culture traits](culture-traits.md). Supply and attrition was rejected
  (`docs/DECISIONS.md`, Movement), so nothing here depends on supply.

## Context

The player wants more interesting battles, **without a battle map**. Stances gave each
battle a choice. Two ideas are left:

- **Two bars:** will to fight separate from men. Running out of it means retreat; running
  out of men means destruction. `morale` already names each unit's break share
  (`UnitDef.morale`), so carried-over morale needs another name (e.g. "spirit").
- **Limited frontage:** the ground decides how many units fight at once. The rest wait in
  reserve, and attacking from more sides widens the front. A per-regiment front was tried
  and removed (#106 → #110, `docs/DECISIONS.md`, Armies and recruitment), so frontage per
  side has to be argued against that history.

Today:

- A side breaks once its losses reach each regiment's break share times its soldiers.
- Every regiment in a stack fights from the first round.
- A beaten army fights as well as ever the next turn.

## Proposal (starting numbers, to be measured again)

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

### 3. Small terrain rule

- Attacking across a sea crossing: the attacker deals ×0.75.
- Walls are unchanged; they already act like forts.

## How it would be built, in steps

1. **Morale (under another name).** One number per regiment, set at setup and when
   trained, averaged by soldiers on merging; `resolveBattle` drops regiments from the line
   at 0; recovery in the start-of-turn step. **`SAVE_VERSION` goes up.**
2. **Frontage and reserves.** `battlefieldAt` returns the frontage (numbers in
   `data/terrain.ts`); the line is worked out from the regiments; `battleSides` counts
   attacker tiles for flanking; the battle panel shows line and reserve.
3. **The terrain rule:** the sea-crossing penalty.

Each step is merged and measured on its own with `npm run compare` (8 seeds, both modes)
and the stance benchmark, since both steps change how much the stances matter.

## Open questions for review

- Frontage 6 / 4 / 3 and a city at 4 + walls: are these right?
- Is the sea-crossing penalty wanted? Sea crossings are the only way into Sicily, Africa
  and Britain.
