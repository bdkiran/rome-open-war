# Decision: skirmishers, a javelin line with shields and real melee

- **Status:** Proposed. Not implemented yet. Measured on a prototype; ready to build.
- **Decides:** a skirmisher unit: where it sits in the matchup cycle, how javelins
  differ from arrows, the shields and cavalry edge it needs to fit, its price, and
  where it's trained.
- **Where it goes once agreed:** the Combat and Armies entries in `docs/DECISIONS.md`,
  and the Units table and the Battles section in `README.md`.
- **Related:** [Battles](battles.md) (frontage would decide who throws), [Culture
  traits](culture-traits.md) (a culture's unit edge could be its skirmishers).

## Context

Units have two kinds of attack (`src/data/units.ts`, `systems/combat.ts`):

- **Ranged:** in the volley rounds before the lines meet (`COMBAT.volleys`, 2). It
  deals `ranged ÷ arrowDivisor` per soldier and ignores armor. It's divided by the
  target's tier, horsemen take it only in the first volley at half effect, and
  swordsmen's shields halve it (`arrowsTaken`).
- **Attack:** melee, every round after the volleys: `attack ÷ target's armor`, plus
  charge, anti-cavalry and the bonuses against particular units (`bonusAgainst`).

Only archers have ranged today (ranged 60, attack 10, armor 10). A skirmisher is the
other mix: a few javelins thrown before contact, then real melee behind a shield.

## Choices

| # | Question | Options | Recommended |
|---|---|---|---|
| 1 | Place in the cycle | Beat archers and militia; lose to spearmen, swordsmen and cavalry. | **This one.** A flexible middle unit that hunts archers and screens against militia, not a second hard counter. Archers keep their job against spearmen. |
| 2 | Javelins | **a)** One volley: a new per-unit `volleys` (archers 2, skirmishers 1). Thrown in the first volley, so horsemen take it like arrows. **b)** Two volleys, like arrows. | **a)**: javelins are a single throw. It also keeps them from being a second kind of archer. |
| 3 | Missiles and armor | Javelins ignore armor, like arrows. Shields (`arrowsTaken`) apply to every missile. | **As arrows.** One missile rule, so swordsmen's shields halve javelins too. |
| 4 | Shields | **a)** Skirmishers carry shields that halve missiles (`arrowsTaken: 0.5`). **b)** No shields. | **a)**: without them no stats beat archers (see *Why stats alone can't do it*). It also fits "some shields and armor". |
| 5 | Cavalry's edge | **a)** Cavalry +30 against skirmishers (`bonusAgainst`), as against swordsmen. **b)** None. | **a)**: skirmishers with real melee otherwise beat cavalry. |
| 6 | Who trains them | **a)** The Archery range trains archers and skirmishers, as the Barracks trains spearmen and swordsmen. **b)** A building of their own. | **a)**: same pattern as the Barracks, no new building or AI build slot. |
| 7 | Cost | **a)** 1.35 gold a soldier, 216 a regiment, the same as archers. **b)** 1.1 gold a soldier, 176 a regiment. | **a)**: at 1.1, equal gold buys enough skirmishers to beat archers 96% and cavalry 70%. At 1.35 the equal-gold table keeps the cycle (see *Proposed stats*). |
| 8 | Starting armies and mercenaries | None in starting armies. Hireable like any unit, from the shared supply. | **This one.** As with swordsmen. |
| 9 | Look | The SVG figure in `render/figures.ts`: a light tunic, a small round shield and a bundle of javelins. | No 3D change: one army figure stands for every unit. |

## Why stats alone can't do it

I swept skirmisher stats (regiment 140–180, attack 20–35, armor 15–25, ranged 20–60,
one or two volleys): 288 combinations, none fit the role. Two walls:

- **Archers.** Arrows ignore armor, and archers throw two volleys to the skirmishers'
  one. Without shields, skirmishers beat archers at best 46% (ranged 60, two volleys,
  which makes them archers). With shields halving arrows, almost every combination beats
  archers 60–85%.
- **Cavalry.** Skirmishers good enough to beat militia (attack 25, armor 20) also beat
  cavalry (62%), since cavalry's armor is only 20. The cavalry edge is needed, as for
  swordsmen.

With both, a narrow band fits. Beating militia and still losing to swordsmen is the
tight pair: militia are big regiments, swordsmen halve the javelins.

## Proposed stats

**160 soldiers, attack 25, armor 20, ranged 35 (one volley), shields halving
missiles; cavalry +30 against skirmishers.** Movement 12, like other foot.

One regiment against one, plains, basic tier, the skirmishers' chance averaged over
attacking and defending (2,000 battles each way):

| | Militia | Spearmen | Swordsmen | Archers | Cavalry |
|---|---|---|---|---|---|
| **Skirmishers** | 57% | 36% | 38% | 78% | 28% |

In forest they're about the same (57 / 36 / 39 / 77 / 32).

**Price.** Equal gold, 1,000 a side, plains, skirmishers attacking:

| Gold a soldier | vs Spearmen | vs Swordsmen | vs Archers | vs Cavalry |
|---|---|---|---|---|
| 1.1 (176 a regiment) | 22% | 58% | 96% | 70% |
| **1.35 (216 a regiment)** | **1%** | **10%** | **75%** | **30%** |

At 1.1 they beat cavalry and swordsmen on equal gold, so they'd be the best buy. At
1.35 the equal-gold table matches the regiment one.

**Cavalry's edge** is the lever, as for swordsmen. The skirmishers' chance against
cavalry, averaged over attacking and defending:

| Cavalry +X against skirmishers | Plains | Forest |
|---|---|---|
| None | 58% | 61% |
| Light: +20 | 36% | 39% |
| **Proposed: +30** | **29%** | **32%** |
| Strong: +40 | 22% | 26% |

+30 matches the swordsmen rule. Other matchups don't move with it.

## Full games (prototype)

The prototype had everything above apart from the figure art. It ran 8 seeds, 100
turns, `--garrison`, against master as it is now (with swordsmen). The skirmishers'
share is what's left after the other units' medians, so it's rough.

| | master | 1.1 gold | **1.35 gold** |
|---|---|---|---|
| Militia, % of AI regiments | 19 | 19 | 18 |
| Spearmen, % | 27 | 26 | 25 |
| Swordsmen, % | 18 | 15 | 16 |
| Skirmishers, % (rough) | — | ~12 | ~15 |
| Archers, % | 23 | 23 | 22 |
| Cavalry, % | 6 | 5 | 4 |
| Median AI net income | 547 | 444 | 571 |
| Cities not with first owner | 36 | 36 | 35 |
| Factions fallen | 6 | 5 | 5 |
| Battles | 652 | 652 | 666 |

No invalid AI orders, stuck turns or AI debt. The AI trains skirmishers without any AI
change: the Archery range offers them, and its strength check picks them against
archer-heavy and militia-heavy enemies. Archers keep their share. Cavalry slip from 6%
to 4%, worth watching.

## How it would be built

Measured on a prototype branch; these are the changes it needed.

- **Data** (`src/data/units.ts`):
  - `UnitType` gains `"skirmishers"`; `UNIT_TYPES` lists it after swordsmen.
  - `UnitDef` and `UnitStats` gain `volleys` (archers 2, every other unit 0).
  - `UNITS.skirmishers` as above, `building: "archeryRange"`. Cavalry's
    `bonusAgainst` gains `skirmishers: 30`.
  - The Archery range's `purpose` names both units.
- **Combat** (`systems/combat.ts`): in `blow`, a unit deals ranged only while
  `round < from.stats.volleys`. Nothing else: shields and bonuses are already
  per-unit.
- **AI:** none. The Archery range trains both, and `trainAgainst` picks.
- **UI:** the figure in `render/figures.ts` (`drawFootSoldier`); the specials line in
  `render/format.ts` should show "Javelins 35 (1 volley)" for skirmishers.
- **Tests:** the conquest balance test may need a decision (see *Tests*).
- **Docs:** README Units table, the Battles section ("javelins: one volley"), the
  mercenaries table; `compare` gains a skirmishers share row.

## Tests

On the prototype, these and every other test pass, apart from one: the conquest
balance test "rarely pays most for exterminating in the long run" came out at 28%
against its 25% limit. DECISIONS (Combat) records how that test swings with any change
to the dice: it has been relaxed twice. Implementing should re-run it and decide with
the player whether to relax it again or look at it.

The new tests:

- `tests/combat.test.ts`:
  - the counter list gains `["skirmishers", "archers"]`, `["spearmen", "skirmishers"]`,
    `["swordsmen", "skirmishers"]` and `["cavalry", "skirmishers"]` (each attacking and
    defending, open and rough ground, no dice);
  - skirmishers beat a militia regiment on open ground, attacking or defending;
  - javelins come in the first volley only: against 100,000 militia, which break them
    in the first melee round, they deal at least one volley of javelins and no more than
    one volley plus one melee round;
  - skirmishers carry shields (`arrowsTaken` 0.5).
- `tests/recruitment.test.ts`: an Archery range at level 2 offers skirmishers at tiers
  1–2 beside archers.
- `tests/aiTraining.test.ts`: "never militia with a unit building" now checks that
  the pick isn't militia (it was "always archers": with an Archery range the AI may
  pick skirmishers).

```ts
// tests/combat.test.ts
describe("skirmishers", () => {
  it("beat a militia regiment on open ground, attacking or defending", () => {
    assert.equal(wins(regiment("skirmishers"), regiment("militia")), true, "attacking");
    assert.equal(wins(regiment("militia"), regiment("skirmishers")), false, "defending");
  });

  it("throw their javelins in the first volley only", () => {
    // Against a crowd that breaks them in the first melee round, all they deal is
    // one volley of javelins and at most one round of melee: a second volley
    // would double the javelins.
    const s = regimentSize("skirmishers");
    const javelins = s * COMBAT.killRate * (UNITS.skirmishers.ranged / COMBAT.arrowDivisor);
    const melee = s * COMBAT.killRate * (UNITS.skirmishers.attack / UNITS.militia.armor);
    const r = resolveBattle(regiment("skirmishers"), [{ unit: "militia", soldiers: 100000 }], ROUGH, null);
    assert.ok(r.defenderLosses >= javelins * 0.99, `${r.defenderLosses} against ${javelins}`);
    assert.ok(r.defenderLosses <= javelins + melee, `${r.defenderLosses} against ${javelins + melee}`);
  });

  it("carry shields that halve arrows", () => {
    assert.equal(UNITS.skirmishers.arrowsTaken, 0.5);
  });
});
```

## How we'd measure it

- `npm run units`: the regiment and equal-gold tables above, re-run.
- `npm run compare -- --base master --seeds 8 --garrison`, and once without
  `--garrison`: each unit's share (none above about 40%), cavalry's share, battles,
  factions fallen, AI income.
- `npm run levers` isn't needed: no economic rule changes.
