# Decision: battles — frontage instead of terrain defense bonuses

- **Status:** Proposed. Not implemented yet. Stances and per-unit breaking are built
  (`docs/DECISIONS.md`, Combat); carried-over morale was rejected (same entry). This doc
  keeps frontage and the sea-crossing rule.
- **Stale numbers.** This doc was written before the combat rework of 2026-12-05 (the stat
  tree, per-unit break shares, missiles by range). Its benchmarks and starting numbers
  predate that and per-unit breaking, and must be measured again before either step is
  agreed. Frontage would now decide which units are on the line to break.
- **Decides:** whether frontage by terrain (with reserves) **replaces** the terrain defense
  bonuses, with the defender's edge in rough ground coming from a narrower attacking line;
  battles stay auto-resolved.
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

- Rough ground gives the defender a flat bonus to what it deals and takes: forest +7.5%,
  hills +11.25%, mountains +18.75% (`TERRAIN[].defenseBonus`). It helps every defender the
  same, whatever the size of either army, and it's one number per terrain: there's little
  to tune but its size.
- Cities add +10%, and walls +15 / 30 / 50%, cut by siege works and generals' wall cuts.
- Every regiment in a stack fights from the first round, so on any ground the bigger stack
  brings all its weight.
- Each unit breaks on its own at its break share, less any shaking; a side that can't flee
  never breaks.

**The point (the player, 2026-12-09):** replace the terrain bonus with a mechanic that's
better to tune. Frontage gives two dials per terrain (each side's line) instead of one,
and makes ground matter the way it should: a narrow pass lets a few good regiments hold
a big army, and open plains let the big army use its numbers.

## Proposal (starting numbers, to be measured again)

### 1. Frontage replaces the terrain bonus

| Ground | Defender's line | Attacker's line | Replaces |
|---|---|---|---|
| Plains, desert | 6 | 6 | (no bonus today) |
| Forest | 5 | 4 | +7.5% |
| Hills | 5 | 4 | +11.25% |
| Mountains | 4 | 3 | +18.75% |
| Each extra tile the attackers come from (joint battles) | — | +2 | — |

Starting numbers, to be found by a sweep (below).

- `TERRAIN[].defenseBonus` goes. Each terrain gets `frontage: { defender, attacker }`
  instead.
- Regiments not on the line are in **reserve**. They take no melee blows and step in when a
  place frees up (a regiment broken or destroyed).
- **Formation is automatic:** melee regiments on the line, strongest first; archers and
  skirmishers in reserve. There's no override and nothing stored on the army. The battle
  panel shows who stands on the line and who waits.
- **Archers in reserve still shoot** in the volleys, over the line.
- **Breaking:** a unit counts its reserves in what it brought, so a unit mostly in reserve
  takes longer to reach its break point.
- **Cities and walls keep their percentages** (choice 2), because sieges are tuned around
  them: siege works already cut the walls, and generals' wall cuts take off their share.

### Choices

1. **The defender's edge in rough ground**
   - **a) A narrower attacking line, as in the table (recommended).** It's a plain rule
     with two dials per terrain.
   - **b) Same line for both,** with no defender edge outside cities. This is simpler,
     but holding a hill would mean nothing.
   - **c) Frontage, plus a smaller terrain bonus.** This keeps an edge for small armies
     (see below), but it means two mechanics again.
2. **Cities and walls**
   - **a) Keep their percentages (recommended).** Sieges were just retuned around them.
   - **b) Frontage for cities too** (defender 4 + 1 per wall level, attacker 3). One
     mechanic everywhere, but it means re-tuning siege works and the storm odds as well.
3. **Small armies.** The narrower line only helps a defender when the attacker has more
   regiments than its line holds. A 3-against-3 fight in the hills gets no edge, where
   today it gets +11.25%.
   - **a) Accept it (recommended):** ground favors the outnumbered, which is what holding a
     pass means.
   - **b) Take choice 1c.**

### 2. Small terrain rule

- Attacking across a sea crossing: the attacker deals ×0.75.
- Walls are unchanged; they already act like forts.

## How it would be built, in steps

1. **Frontage and reserves, the terrain bonus removed.**
   - `battlefieldAt` returns each side's line (from `data/terrain.ts`) in place of the
     terrain part of `defenseBonus`.
   - `resolveBattle` works the line out from the regiments and steps reserves in.
   - `battleSides` counts attacker tiles for the wider line.
   - The battle panel shows line and reserve; the army and tile panels drop "+x% defense"
     for terrain.
   - Then a sweep of the line numbers per terrain, scored on:
     - win rates on each terrain against today's for the same armies (the defender's edge
       roughly kept, unless we choose to change it);
     - the army report on each terrain (no single army best everywhere);
     - stance use;
     - whole games.
2. **The terrain rule:** the sea-crossing penalty.

Each step is merged and measured on its own with `npm run compare` (8 seeds, both modes)
and the stance benchmark, since frontage changes how much the stances matter.

## Open questions for review

- The line numbers are starting points; the sweep finds them. What should the defender's
  edge in mountains be worth, against today's +18.75%?
- Is the sea-crossing penalty wanted? Sea crossings are the only way into Sicily, Africa
  and Britain.
