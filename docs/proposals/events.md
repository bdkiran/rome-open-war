# Decision: events

- **Status:** Proposed. Not implemented yet.
- **Decides:** whether occasional random events happen (good and poor harvests, rebel
  armies rising), how often, how they're rolled, and what they do to public order.
- **Where it goes once agreed:** when it's built, an entry goes into `docs/DECISIONS.md`
  with the measured numbers, and `README.md` gets an Events section.

## Context

Today the only luck in the game is in battles. Given a seed and the players' orders,
everything else is certain, and long games settle into a pattern. A few events give
turning points and stories without becoming the main game. They must keep the rules that
can't break:
- Seeded RNG only (`core/rng.ts`).
- State changes only through `applyAction` (events run inside the end of a turn or the
  start of a round, both reached only through `endTurn`).
- Log entries through `addLog`.

Since this doc was first written, public order (#70) and the Rebels faction (#75) have
been built. Events now feed order, and rebel armies belong to the Rebels.

## Agreed in review

- **No offers.** A city offering to change sides is dropped. It would almost never fire
  (AI cities are never in Unrest and keep 3+ regiments), and sending a city back to its
  former owner goes against the rebels rule that a lost city costs a fight to retake.
- **No plague for now.** A plague striking at random isn't the right shape: it should come
  from cities growing too big (crowding near their capacity). That's a later proposal of
  its own. If it comes back, there's no paying to end it.
- **The pair is good harvest and poor harvest**, mirror images of each other.
- **Harvests move order slightly**, starting the turn they happen.
  If the public order rework ([public-order.md](public-order.md)) lands first, order is
  worked out fresh each turn, so a harvest is just one more fading line in it, and the
  timing against `processOrder` below no longer matters.
- **Rebel armies rise anywhere, at any time.** Not a horde from the map's edge: a Rebels
  army appears on a free land tile somewhere on the map, a round later marches on a city,
  and attacks.
- **A new rebel army waits a round.** It does nothing in the round it appears, so every
  faction gets a full turn to see it and get ready.
- **Rebel armies always occupy.** A city they take becomes a rebel city: no plunder, no
  enslaving or exterminating.
- **Rolls come from the scenario seed** (`--seed` in the tools), so each seed has its own
  harvests and risings.

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| How harvests move order | Change order directly. Change the order **target** for a while. | **Target, fading.** Order moves 10 a turn toward its target, so a direct change would be undone by `processOrder` the same turn. A target change, applied before `processOrder`, moves order that turn and keeps pulling it for a few turns, as conquest does. |
| How big | ±5. **±10.** ±15. | **±10, fading over 4 turns.** A short nudge: at the 10-a-turn step, order shifts about 5 points at most and is back within a few turns. A content AI city (target about 60) stays Content or turns Restless for a few turns. A poor harvest sets off a revolt only in a city already near Unrest. |
| What a poor harvest costs in gold | Nothing. The mirror of a good harvest (−20 gold per city level). | **The mirror, and it can put a faction in debt.** Debt is already a normal state: no training or hiring until gold is back above 0, armies intact. The AI raises taxes when in debt. |
| Harvests and sieges | No link. A poor harvest is likelier in a besieged city. | **Good harvests skip besieged cities. A poor harvest is twice as likely while besieged** (the fields are burned). |
| Where a rebel army rises | Any free land tile. A free land tile near a city. | **A free land tile 2–6 tiles from some city of a living faction**, not a city tile, no army on it or next to it. Anywhere on the map, but always within reach of a city, so it has something to march on, and never right on top of one. |
| How often | 2%, 3% or 5% a round. | **3% a round**, about 3 a game, with no cooldown: two can come close together. Run as variants (below). |
| When they start | From turn 5. From turn 30. | **From turn 5** (agreed), harvests too. |
| When a rebel army moves | Never (it only defends where it lands). A short **Rebels turn** at the start of each round. | **A Rebels turn at the start of each round**, where rebel cities already raise militia (`systems/turn.ts`). Each rebel army marches and attacks, and its sieges tick. Rebels still aren't `alive` and take no turn in the order. |
| What a rebel army goes after | The nearest city. The weakest city in reach. | **The nearest city by path, any owner but the Rebels**, attacking any army in its way. Simple, and the faction next to it can see it coming. |
| Walls | Rebel armies avoid walled cities. They besiege them. | **They besiege them** like anyone else (`processSieges` for the Rebels in their turn). |
| Who can be hit | Every faction. Every faction but Rome. | **Every faction**, Rome included. |

## Baseline (current code, 8 seeds, 100 turns, passive Rome; `--garrison` in brackets)

| Measure | Value |
|---|---|
| Cities | 57; about 5,700 city-turns a game |
| Median city at turn 100 (seed 1) | 17,400 people (5 cities over 40,000) |
| Median AI net income | 340 (426) gold a turn |
| Median AI treasury | 805 (695) |
| AI soldiers | 35,000 (33,700) |
| Cities not with their first owner | 35 (32) |
| Factions fallen | 4 (5) |
| Battles | 625 (578) |
| City levels 1 / 2 / 3 | 6 / 22 / 29 (7 / 21 / 29) |
| AI garrisons | 3 regiments median (`AI.baseGarrison` 2, more for order) |
| AI city-turns Restless / Unrest | 3% / 0% (3% / 0%) |
| Revolts, rebel cities at the end | 0 / 0 (0 / 0) |
| Luck today | Battles only (±90% per round) |
| AI debt, invalid orders | None |

What this tells us:

- Order has room for events: AI cities are almost always Content, with no revolts. A −10
  target dip won't set off revolts in well-held cities, but it will in neglected ones.
  That's the intent.
- Rebels exist in the code but never appear in AI games. Rebel armies would be the first
  rebels most games see.
- At 1% per city per turn for each harvest, from turn 5, a game would see about 50 good
  and 50 poor harvests.

## Proposal

These are starting numbers, to be tuned against the measurements.

| Event | Chance | Which | Effect |
|---|---|---|---|
| **Good harvest** | 1% per city per turn | Not besieged | +5% people (up to capacity), +20 gold per city level to its owner, order target +10 fading over 4 turns |
| **Poor harvest** | 1% per city per turn; ×2 while besieged | Any city | −5% people (never below 1,000), −20 gold per city level (debt allowed), order target −10 fading over 4 turns |
| **Rebel army** | 3% a round from turn 5 | A free land tile 2–6 tiles from a living faction's city | A Rebels army of basic units that grows with the turn: 1 militia regiment at turn 5, one more every 10 turns, up to 6 (see below). A round later it marches on the nearest city and attacks. |

No event before turn 5. Over a game the two harvests roughly cancel out (a good harvest
can't happen in a besieged city, a poor one is likelier there, so sieges tilt it slightly
toward loss). They add swings, not a trend.

**Order:** each city keeps one event modifier, `{ points, turn }`. Its share of the target
fades evenly to nothing over `fadeTurns`, like `ORDER.conquered`. A new harvest replaces
the old one. The order panel's tooltip lists it ("Poor harvest: −8").

**The rebel army:**
- **Grows with the game:** its size is `min(6, 1 + floor((turn − 5) / 10))` regiments,
  set when it rises.

  | Rises on turn | 5–14 | 15–24 | 25–34 | 35–44 | 45–54 | 55+ |
  |---|---|---|---|---|---|---|
  | Regiments | 1 | 2 | 3 | 4 | 5 | 6 |

- **A mixed army of basic units:** the first regiment is always militia. Each one after
  it is rolled (same stateless roll) from the basic tier only: militia 40%, spearmen 25%,
  archers 20%, cavalry 15%. So a late army might be 2 militia, 2 spearmen, an archer
  regiment and a cavalry regiment. Never advanced or elite. Regiments come full, at
  experience 0, with no general.

  An early rising is a nuisance a garrison beats. A late one, when factions field
  armies of 7 and more, is a real fight.
- **Rises:** on the round's roll, at a tile chosen from the same stateless roll. World
  news (`war`, `major`): "Rebels have risen near Apulum" (the nearest city).
- **Waits a round:** it does nothing in the round it rises.
- **The Rebels turn** (start of each round, after `raiseRebelMilitia`): first the rebel
  armies already on the map move, then the round's roll. That order is all it takes for
  a new army to wait: it rises at the end of the Rebels turn and next moves in the
  following one, so no marker is needed. Each Rebels army that isn't in a rebel city
  picks the nearest city it can reach by path (any owner but the Rebels). It moves with
  its full movement, and attacks if it ends next to its target or an army blocks the
  way: field battle, storm of an unwalled city, or a siege of a walled one.
  `processSieges(ctx, state, "rebels")` ticks its sieges. All of this goes through the
  existing system functions (`moveArmy`, `resolveBattle`, `besiege`), not actions, the
  same way `raiseRebelMilitia` does.
- **If its target falls to someone else first**, it keeps the target only if it can still
  win there. Otherwise it looks for the weakest city within 3 turns' march (any owner but
  the Rebels) and judges the fight with `previewBattle` (`systems/combat.ts`). If it would
  win (50% or better), it marches on that city. If it couldn't beat any of them, it stays
  where it stands, a threat on the map, and looks again each round.
- **Occupies what it takes:** the city becomes a rebel city, frozen like any other,
  raising militia up to `rebelRegiments(people)`. No plunder, no fate to choose.
  Neighbours can retake it.
- **Costs nothing:** the Rebels have no treasury and pay no upkeep. No faction's money is
  involved, so a rebel army can't put the AI in debt.
- **Ends** when it's destroyed, or when it takes a city and becomes that city's garrison.
- **The AI:** treats a rebel army like any enemy army. It's an army owned by someone else
  in sight, so `assess.ts` threats and relief already cover it. Check this in testing: if
  the AI ignores rebel armies, `assess.ts` needs to count Rebels armies as threats.

Expected per game: about 50 good harvests, 50 poor harvests and 2–3 rebel armies.

## How it would be built

1. **`src/data/events.ts`** (new): `EVENTS` holds every chance, effect, order modifier,
   the rebel army's growth (first size, regiments per turn, cap) and the weights of its basic units, where it may rise and from which turn, and the harvests'
   grace period.
2. **The roll:**
   - `core/rng.ts` gets a `mix(...numbers)` hash.
   - Harvests roll `createRng(mix(seed, turn, cityNumber, eventIndex))`, rebel armies
     `createRng(mix(seed, turn, REBEL_RISING))`.
   - The scenario seed is stored in state (a new `GameState.seed`, set in `setup.ts`
     from `scenario.seed`). `mapSeed` stays as it is.
   - Stateless, so rolls don't depend on how many battles came before or on the AI's
     order of actions. Battle luck (`rngState`) doesn't shift.
3. **`src/systems/events.ts`** (new):
   - `processEvents(ctx, state, factionId)` runs in `endFactionTurn` after
     `processSieges` and **before `processOrder`**, so the order change counts that turn.
     Harvests change people, gold and `city.eventOrder`.
   - `orderTarget` (`systems/order.ts`) adds the fading event modifier as one more line
     in its breakdown.
   - `rebelTurn(ctx, state)` runs at the start of the round in `turn.ts`: each existing
     rebel army's march, attack and siege first, then the rising roll, so a new army
     waits a round.
4. **No new actions, and nothing blocks ending a turn.** The AI needs no new decisions.
5. **Log:** `addLog` with kind `city` for harvests (the owner only), `war` and `major` for
   a rebel army rising, and the usual battle and capture entries for what it does.
6. **UI:**
   - Harvests show in the reports.
   - The order breakdown shows the event line.
   - Rebel armies are grey Rebels armies, already drawn.
7. **Tests:**
   - `tests/invariants.ts`: a city's event modifier is within its bounds.
   - New `tests/events.test.ts`:
     - The roll is stable for a seed and differs between seeds.
     - Both harvests apply, including their order change; order moves the same turn; a
       poor harvest can put a faction in debt.
     - No event before turn 5.
     - A rebel army's size follows the turn it rises (1 militia at turn 5, 6 regiments
       from turn 55), and every regiment is basic tier.
     - A rebel army whose target falls to someone else marches on a city it can beat
       within 3 turns, or stays put when there's none.
     - A rebel army rises on a legal tile and doesn't move or attack in the round it
       rises. Then it marches toward the nearest city, fights, besieges walls, and
       occupies a city it takes as a rebel city.
   - `simulation.test.ts`: the AI debt check fails on an AI in debt more than 10 rounds
     in a row (counted in `onRound`), not on one that happens to end in debt.
   - The determinism and JSON checks in `simulation.test.ts` cover the rest.
8. **Tooling** (`tools/compare.ts`): rows for good and poor harvests, rebel armies risen,
   cities they took, and rebel armies destroyed.

## Consequences and risks

- **AI debt.** A poor harvest can tip a faction with little gold into debt. That's a
  normal state (no training or hiring until it recovers), not a failure. `npm test`
  checks AI debt only at the end of the game, so a poor harvest on the last turns could
  fail a seed for luck alone. Change the check to fail on an AI **stuck in debt** (more
  than 10 turns in a row), which is what it's really for: an AI that can't manage its
  money. That also clears the known edge in DECISIONS (a fallen faction ending at −8).
  Rebel armies cost nobody upkeep.
- **Order.** The first source of revolts in AI games may be a poor harvest on top of high
  taxes. The AI already taxes away from unrest, but it doesn't foresee a dip. Watch the
  revolt count.
- **Early risings.** From turn 5 a rebel army is a single militia regiment, which any
  starting garrison (2–3 regiments) beats. It can still take an empty city, or pick off a
  lone scout or a weak army on the road.
- **A rebel army hitting a small faction.** A late, full-size army (6 regiments) beats a 3-regiment
  garrison. One that rises next to a one-city faction can knock it out. With risings anywhere and no
  cooldown, two can land on the same faction. The variants below size it.
- **Rebel cities piling up.** If rebel armies take cities and the AI is slow to retake
  them, frozen rebel cities sit on the map. Watch "Rebel cities at the end".
- **Noise.** Single games get noisier. Judge by the medians of 8 seeds. The stateless roll
  gives both versions the same event schedule only while cities and turns match.
- **The conquest balance test may change.** `tests/balance.test.ts` samples a real
  turn-50 game, so events change the mid-game it reads. The peacetime model in
  `tools/economy.ts` has no events and is unaffected.
- **The player can be hurt by luck.** No event before turn 5, and a rebel army always
  gives a round's warning.

## How we'll know it works

- `npm run build` is clean, and `npm test` passes: no invalid AI action, no AI stuck in debt, the
  same seed plays the same game twice, and the new invariants hold.
- `npm run compare -- --base master --seeds 8`, with and without `--garrison`, for three
  rebel-army variants side by side:

  | Variant | Growth | Largest | Chance a round |
  |---|---|---|---|
  | Light | +1 regiment every 15 turns | 4 | 2% |
  | Proposed | +1 regiment every 10 turns | 6 | 3% |
  | Strong | +1 regiment every 7 turns | 9 | 5% |

  All three start at 1 militia at turn 5.

  **Targets:**
  - 80–120 harvests a game, about as many good as poor.
  - 2–3 rebel armies a game (proposed). Each takes 0–1 cities, and most are destroyed
    within 20 turns.
  - Median AI income within ±5%.
  - Cities taken and factions fallen within ±15%.
  - Revolts at most a few a game; rebel cities at the end at most 2.
- `npm run levers` doesn't change. `tests/balance.test.ts` still passes.
- A browser check, on a seed and turn a script finds:
  - A poor harvest shows in the reports and the order breakdown.
  - A rebel army rises, waits a round, then marches and attacks a city.

## Open questions for review

- Plague from crowding, as its own proposal: what counts as too big (near capacity, over a
  size), and what it does.
