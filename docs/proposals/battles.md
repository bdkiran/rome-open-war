# Decision: battles — frontage instead of terrain defense bonuses

- **Status:** Proposed. Not implemented yet. Stances and per-unit breaking are built
  (`docs/DECISIONS.md`, Combat); carried-over morale was rejected (same entry). This doc
  keeps frontage and the sea-crossing rule.
- **Stale numbers.** This doc was written before the combat rework of 2026-12-05 (the stat
  tree, per-unit break shares, missiles by range). Its benchmarks and starting numbers
  predate that and per-unit breaking, and must be measured again before either step is
  agreed. Frontage would now decide which units are on the line to break.
- **Decides:** whether frontage by terrain (with reserves) **replaces** the terrain defense
  bonuses, so the ground rewards whoever places their army well, attacker or defender;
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
better to tune and that **rewards placing an army well, not just defending**. Frontage
makes ground matter the way it should: a narrow pass lets a few good regiments hold a big
army, and open plains let the big army use its numbers. So each side has a reason to pick
its ground:

- **The smaller or better army** stands in forest, hills or mountains, where the enemy's
  numbers wait in reserve.
- **The bigger army** catches the enemy on plains, or comes at it from several tiles to
  widen its line.

Who attacks doesn't matter: a small elite army can attack into a pass as well as hold
one.

## Proposal (starting numbers, to be measured again)

### 1. Frontage replaces the terrain bonus

| Ground | Line (regiments, each side) | Replaces the defender's |
|---|---|---|
| Plains, desert | 10: the whole stack fights, as today | (no bonus today) |
| Hills | 5 | +11.25% |
| Forest | 4 | +7.5% |
| Mountains | 3 | +18.75% |
| Each extra tile the attackers come from (joint battles) | attackers +2 | — |

Starting numbers for rough ground, to be found by a sweep (below). The battle's tile sets
the line, as it sets the terrain bonus today.

**Open ground is the baseline (the player, 2026-12-09).** On plains and desert the line holds
a full stack, so no one waits in reserve and those battles play exactly as they do now.
The unit stats, stances and army numbers tuned in the morale retune stay valid. Frontage
only bites in hills, forest and mountains, the same battles the terrain bonus touches
today: one mechanism swapped for another, not a new layer on every battle.

- `TERRAIN[].defenseBonus` goes. Each terrain gets `frontage` instead.
- Regiments not on the line are in **reserve**. They take no melee blows and step in when a
  place frees up (a regiment broken or destroyed).
- **Formation is automatic:** melee regiments on the line, strongest first; archers and
  skirmishers in reserve. There's no override and nothing stored on the army. The battle
  panel shows who stands on the line and who waits.
- These sub-rules (who stands on the line, archers shooting from reserve, reserves counting
  toward breaking) are fixed, not dials, so they never enter a sweep.
- **Archers in reserve still shoot** in the volleys, over the line.
- **Breaking:** a unit counts its reserves in what it brought, so a unit mostly in reserve
  takes longer to reach its break point.
- **Cities and walls keep their percentages** (choice 2), because sieges are tuned around
  them: siege works already cut the walls, and generals' wall cuts take off their share.

### Choices

1. **Who the ground favors**
   - **a) The same line for both sides, as in the table (recommended).** Ground favors the
     smaller or better army, whoever attacks; the bigger army wants open ground or more
     sides. One dial per terrain, plus the extra-tile widening.
   - **b) A narrower line for the attacker** (e.g. hills 5 / 4). This keeps a defender's
     edge, but rewards sitting still more than choosing ground.
   - **c) Frontage, plus a smaller terrain bonus for the defender.** Two mechanics again.
2. **Does the attacker's own tile count?**
   - **a) No, only the battle's tile (recommended).** It's the plain rule, and the attacker
     already places itself by choosing whom to attack, where, and from how many tiles.
   - **b) Yes, the narrower of the two tiles sets the line.** Attacking out of a pass
     would narrow the fight too: more placement, but harder to read from the map.
3. **Cities and walls**
   - **a) Keep their percentages (recommended).** Sieges were just retuned around them.
   - **b) Frontage for cities too** (4 + 1 per wall level). One mechanic everywhere, but
     it means re-tuning siege works and the storm odds as well.

**What changes for the defender:** a defender no longer gets an edge just for standing on
rough ground. Against an equal or smaller army it gets none (3 against 3 in the hills:
+11.25% today, nothing then); against a bigger army it gets more than today, because most
of the enemy waits in reserve.

### 2. Small terrain rule

- Attacking across a sea crossing: the attacker deals ×0.75.
- Walls are unchanged; they already act like forts.

## How it would be built, in steps

1. **Frontage and reserves, the terrain bonus removed.**
   - `battlefieldAt` returns each side's line (from `data/terrain.ts`) in place of the
     terrain part of `defenseBonus`.
   - `resolveBattle` works the line out from the regiments and steps reserves in.
   - `battleSides` counts attacker tiles for the wider line.
   - The battle panel shows line and reserve; the army and tile panels show each tile's
     line in place of "+x% defense".
   - **The AI** places itself by the same rule: its battle estimates already go through
     `resolveBattle`, so a weaker army should seek narrow ground and a stronger one attack
     on open ground. Its terrain scoring (`ai.ts`, now the defense bonus) moves to the
     line, and the sweep checks it uses ground (how often the outnumbered side fights on
     rough ground, against today).
   - Then a sweep of three numbers (the hills, forest and mountains lines) and the
     extra-tile widening, with plains as the fixed reference. Scored on:
     - win rates on each rough terrain against plains for the same armies: big against
       small and small against big, attacking and defending;
     - plains battles unchanged (the same results as before, bit for bit);
     - the army report on each terrain (`npm run armies -- --terrain`, which gains hills and
       mountains): no single army best everywhere;
     - stance use;
     - whole games.
2. **The terrain rule:** the sea-crossing penalty.

Each step is merged and measured on its own with `npm run compare` (8 seeds, both modes)
and the stance benchmark, since frontage changes how much the stances matter on rough
ground. Built after balance round 2 (built; `docs/DECISIONS.md`, Combat): with plains untouched, that
round's unit tuning still holds, and this step only has to land the rough-ground lines.

The remaining risk is the AI rather than the numbers: it has to seek narrow ground when
outnumbered. The sweep measures that.

## Open questions for review

- The line numbers are starting points; the sweep finds them. How much should a narrow
  mountain line be worth to a small army against a full stack?
- Is the sea-crossing penalty wanted? Sea crossings are the only way into Sicily, Africa
  and Britain.
