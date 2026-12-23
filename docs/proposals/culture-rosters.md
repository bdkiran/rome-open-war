# Decision: culture rosters

- **Status:** Proposed. Not implemented yet. Replaces the earlier culture-traits
  proposal (stat edges and cheaper buildings per culture) at the user's direction
  (2026-12-23): the same units for everyone, under each culture's own names and looks,
  with the differences made by how many of each a culture can raise.
- **Decides:** how cultures differ in the rules, what each culture's units are called
  and look like, and whose roster a conquered city trains.
- **Where it goes once agreed:** this replaces "Cultures are purely a look" and "No
  foreign-culture malus (it would make cultures more than a look)" in
  `docs/DECISIONS.md`; `README.md` gets a roster table.
- **Needs:** [Recruitment pools](recruitment-pools.md), built and tuned first.

## Context

Each faction has a culture: Roman, Hellenistic, Punic, Celtic or Thracian
(`src/data/cultures.ts`). Today it sets how the army figure looks on the map, and the
names generals draw. All sixteen factions train the same six units at the same rate, so
they feel alike, which the December playtest named.

The units themselves are tuned: two balance rounds fixed the six unit types and three
tiers so that no matchup flips under small nudges. Giving cultures their own stats would
reopen that for five rosters. Pools don't touch a single battle number: a Scythian
horseman fights exactly like a Roman one. Scythia simply has more of them.

## Choices already made (by the user, 2026-12-23)

| Question | Chosen |
|---|---|
| Different stats per culture | **No.** The six units and three tiers stay as they are for everyone. |
| How cultures differ | **By their pools**: which units a culture can raise plenty of, and which few. |
| How they look different | **Skins**: each culture's own name and figure for each unit and tier. |
| Which tiers a culture has | **Not always all three.** A culture may train only some tiers of a unit: only Advanced or Elite rewards the late game, only Basic the early game. |
| Skins, how far at first | **Names first**; the panel figures in each culture's kit follow as a later change. |

Carried over from the earlier proposal:

| Question | Chosen |
|---|---|
| Whose roster in a conquered city | **The owner's.** Rome trains Roman troops everywhere, so nothing is stored per city. |
| Faster cavalry for some cultures | **Rejected** (cavalry movement was cut from 18 to 16 on purpose). |

## Baseline (current code, 8 seeds, up to 100 turns, default rules, open / garrisoned)

| Culture | Factions | Cities at start | Cities at the end, median | What it trains (open) |
|---|---|---|---|---|
| Roman | Rome, Samnites | 7 | 0 / 0.5 (Rome doesn't play in sims) | militia 93%, swordsmen 3%, spearmen 3% |
| Hellenistic | Macedon, Greeks, Seleucids, Egypt, Pontus | 17 | 14 / 11.5 | militia 75%, swordsmen 17%, spearmen 6% |
| Punic | Carthage, Numidia | 8 | 10.5 / 12 | militia 70%, swordsmen 18%, spearmen 6% |
| Celtic | Gauls, Germania, Spain, Britannia | 16 | 18 / 19 | militia 81%, swordsmen 11%, spearmen 6% |
| Thracian | Thrace, Dacia, Scythia | 9 | 10 / 15 | militia 65%, swordsmen 21%, spearmen 9% |

Two games of 16 ended early on key cities (turns 55 and 62).

What this tells us:

- **Every culture trains the same army**: militia, then swordsmen, then spearmen. Cavalry,
  archers and skirmishers are 1–4% each, for everyone.
- **Celts already do best** and train the most militia, so their roster mustn't make
  militia easier still without a cost.
- **A strength in cavalry or archers shows only if the AI trains them.** Pools push it
  there when its favourite runs out; if that isn't enough, the AI's unit choice needs to
  weigh what its culture has ready.

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| How a strength shows | A bigger pool. A faster pool. Both. | **Both:** 3 regiments ready and one every 4 turns, against 2 and every 6. |
| How a weakness shows | A smaller, slower pool. Also fewer tiers. The unit not trained at all. | **A smaller, slower pool (1 ready, one every 12 turns), and usually one tier only.** "Can't train it at all" leaves a faction with no answer to the unit it counters; mercenaries fill the gap at twice the price. |
| How many of each | One strength, one weakness. Two and two. | **Two and two** of the six units, so a culture has a shape, with two left ordinary. |
| Mercenaries | The same everywhere. By the land's first culture. | **The same everywhere.** They're how any faction fills its gap, at twice the price. |
| Starting armies | Unchanged. Rebuilt from each roster. | **Unchanged**, so the opening balance doesn't move. A regiment its owner's roster lacks (a starting one, or a bribed army's) keeps fighting under the plain name and can't be retrained: the rule that retraining needs what training would. |

## Proposal (starting picks, to be measured)

B, A, E = Basic, Advanced, Elite, each still needing its building level. Bold = plenty,
*italic* = few, plain = ordinary.

| Unit | Roman | Hellenistic | Punic | Celtic | Thracian |
|---|---|---|---|---|---|
| Militia | ordinary | *few* | *few* | **plenty** | ordinary |
| Spearmen | A E | **B A E** | **B A** | *B* | *B* |
| Swordsmen | **B A E** | *A* | *B* | **B A** | A E |
| Skirmishers | **B** | B A | B A | B A | **B A E** |
| Archers | *A* | **A E** | B | *B* | *B* |
| Cavalry | *B* | A E | **B A E** | A E | **B A E** |

| Pool | Ready when full | A regiment every |
|---|---|---|
| Plenty | 3 regiments | 4 turns |
| Ordinary | 2 | 6 |
| Few | 1 | 12 |

(The ordinary row is whatever the recruitment-pools sweep settles on; the other two keep
their ratio to it.)

The shape this gives: Punic and Celtic factions have every basic unit and peak early.
Rome and the Hellenistic kingdoms wait for their best (Roman spearmen and Hellenistic
cavalry and archers start at Advanced) and peak late. Thracians sit between, with elite
riders and javelins but thin lines.

**Names.** Each culture names each unit at each tier it has, about 50 in all, in
`src/data/cultures.ts`. A sample, for the shape of it:

| | Roman | Hellenistic | Punic | Celtic | Thracian |
|---|---|---|---|---|---|
| Militia | Levy | Citizen levy | City levy | Tribesmen | Hill tribesmen |
| Swordsmen | Hastati, Principes, Veteran legionaries | Thorakitai | Iberian swordsmen | Warband, Sworn swords | Falxmen, Chosen falxmen |
| Spearmen | Triarii, Veteran triarii | Levy pikemen, Phalangites, Silver Shields | Libyan spearmen, Sacred Band | Spear levy | Spear levy |
| Cavalry | Equites | Companions, Royal Companions | Numidian riders, Punic horse, Noble horse | Noble horse, Chieftain's riders | Light riders, Lancers, Royal riders |

The full table gets drafted for your review as its own step; the names carry no rules.

## How it would be built

1. **`src/data/cultures.ts`**: `ROSTERS: Record<Culture, Record<UnitType, { pool:
   "plenty" | "ordinary" | "few"; tiers: Tier[]; names: Partial<Record<Tier, string>> }>>`,
   and the three pool sizes beside `POOLS` in `src/data/units.ts`.
2. **`systems/recruitment.ts`**: `poolSize`, `poolRefill`, `unitUnlocked`, `bestTier`,
   `trainableUnits` and `trainableOptions` take the owner's culture: a tier the roster
   lacks never unlocks, and a unit counts as trainable if any of its tiers is.
3. **Names**: one helper, `unitName(culture, unit, tier)`, used by every panel, report and
   log line that names a unit today. A regiment shows its **owner's** name for it.
4. **Figures** (`render/figures.ts`): the helmet, shield and weapon of each culture's
   kit on the six panel figures. Separate step; the game plays without it.
5. **AI**: first measure with no change. If cultures still train alike, `trainAgainst`
   and `leastRepresented` prefer, among equal choices, the unit with the most ready.
6. **UI**: the faction's row on the start screen and in the Overview says what it has
   plenty and few of, in one line.
7. **Tests**: `tests/recruitment.test.ts` (a tier the roster lacks can't be trained or
   retrained; pool sizes by culture; a captured city trains its new owner's roster).
8. **Tooling**: per-culture rows in `tools/compare.ts`: cities held, and what each
   culture trains.

## How we'll know it works

`npm run compare -- --base <pools branch> --seeds 8`, with and without `--garrison`:

| Metric | Target |
|---|---|
| What each culture trains | its "plenty" units are at least twice the share its "few" units are |
| Cities held, by culture (median) | none moves more than about 30% from the pools-only baseline; the Celtic lead doesn't widen |
| Battles, cities changing hands, factions fallen | within the spread between seeds |
| AI debt, invalid orders, stuck turns | none |

`npm run armies` isn't moved by this (no stat changes), which is the point.

## Consequences and risks

- **Rome is passive in sims**, so the Roman roster is judged by play and by the Samnites.
- **Thracian and Punic factions both lean on cavalry**, which the AI barely trains today.
  If step 5 doesn't change that, their strength is wasted and their weakness isn't.
- **Late peaks need the game to last.** Rome has no spearmen until a level-2 Barracks and
  the Hellenistic kingdoms no cavalry or archers until level-2 buildings. Check they
  aren't rolled over in the first third of the game, and that Punic and Celtic factions
  (no Elite infantry) aren't in the last.

## Open questions for review

- Is the roster table right, unit by unit?
- Should Carthage's hired armies show as a bigger mercenary supply in Punic land? I left
  mercenaries alone to keep one rule for everyone.
