# Design decisions

Why the game works the way it does. The current rules are in `README.md` and
the current numbers in `src/data/`; this file is the reasoning behind them,
including what was tried and rejected, so it isn't tried again by accident.
Newest thinking wins: where an entry was later changed, the later entry says
so.

## Map

- **One map: the Roman world, 218 BC.** A random-map generator existed early
  on and was removed. The map is generated offline from Natural Earth
  coastlines by `tools/build_europe_map.py` into `europeTerrain.ts` (79×70
  hexes).
- **No one-hex land corridors.** The generator widens any strip of land one
  hex wide between two stretches of water: they made armies file through
  single choke points.
- **Sicily is a round island**: the generator draws it as a disc of 37 hexes
  (`ROUND_ISLANDS`) instead of its coastline, which at this scale came out
  as a thin strip too small to share between three cities (Rome's Messana,
  the Greeks' Syracusae, Carthage's Lilybaeum). Land touching the disc is
  turned to sea, so the Strait of Messina stays open.
  It was 19 hexes (radius 2) until the player saw Messana and Lilybaeum on
  the wrong sides: spacing pushed Lilybaeum away from Carthago (4 tiles,
  across the sea) into the east, and Messana, placed last, into the west.
  Now Lilybaeum keeps its site (`keepSite`, for a city whose only close
  neighbour is across the sea) and the disc has radius 3, so all three
  cities sit near their real sites with land to reach level 3. With
  Lilybaeum out of the way Capua slid south and crowded Tarentum, so Capua
  is pinned to the tile spacing gave it before (1.35° east of its site).
  The player prefers playable over exact geography.
- **The Hellespont, Propontis and Bosporus are carved as sea**
  (`STRAITS` in the generator): at this scale they closed, joining Europe
  to Asia, and spacing from Tylis pushed Byzantion onto the Asian side.
  Byzantion keeps a site on the European shore (west of its real one), with
  crossings at the Bosporus and the Hellespont beside it.
- **Sea crossings** (Pillars of Hercules, Messina, Sicily–Africa, the
  Channel, Corsica–Sardinia, Corsica–Italy, Sardinia–Africa, Bosporus,
  Hellespont) are ordinary steps in the
  topology (`links()`), so every city is reachable by land.
  A crossing never lands on a city tile: Sicily–Africa once joined
  Lilybaeum to Carthago directly, so an army in one could besiege the other
  across the sea. `tests/map.test.ts` checks no two cities touch.
- **Crossing the sea by boat only (direction; step 1 built).** The player wants the sea
  crossed only by boats trained in ports, so the crossings are to go (boats are built,
  see Armies and recruitment; removing the crossings is step 2). A sail order with no ship on the map (an army in a port
  jumps to a shore in range) was set aside for boats as pieces on the water.
- **Every starting city can reach level 3**, still true with the new city
  list (see below). Tarsus's land held only 14,000
  people (the Senate needs 15,000) because the Taurus band buried it in
  mountains. The generator now draws the Cilician plain (`PLAINS`), which
  lifts it to 18,700 and Antiochia to 40,300; `tests/map.test.ts` keeps every
  city at least 10% above the Senate's need. Raising sea or mountain capacity
  instead was rejected: it would have shifted the economy of 20–30 cities.
- **Fixed territory.** Each city claims land within 3 tiles at the start and
  it never changes. Cities never claim sea, but sea tiles in reach count as
  fishing grounds (capacity and growth), because coastal cities were
  otherwise tiny. Reach is counted in steps to adjacent tiles: a sea
  crossing doesn't bring land across it into reach (Carthago was claiming
  Sicily through the Sicily–Africa crossing). Sight (fog of war) counts the
  same steps, so cities and armies no longer see across a crossing.
  Except the far shore itself: whoever sees one end of a crossing sees the
  other. Without it an army on the far shore was invisible yet next door, so
  the player couldn't attack it and a move across failed with no reason shown.
- **Bigger territories, cities spread apart.** With a 2-tile radius only 16%
  of the land belonged to any city. The radius is now 3, and a city closer
  than 7 tiles to one already placed moves up to 4 steps over land (never
  across the sea) to keep their land apart; where it can't, it goes as far
  from its neighbours as it can and the land is split by nearest city. The
  player wanted cities moved rather than sharing, and cities of unequal
  size. Median land per city went from 13 tiles to about 24.
- **Regions fill the gaps, for the map only.** Territory covered 38% of the
  land, leaving empty space between factions. Giving every land tile to the
  nearest city for real would have raised the world's carrying capacity
  2.3x and handed it to the empty map edges (Scythians 6x, Dacians 5x,
  Germani 4x, Numidia 3x, Rome and the Greeks 1.07x), with whole-map sight
  and road networks for them. The player chose to draw regions (every land
  tile walkable from a territory, `state.regions`) with borders and a faint
  tint, while income, growth, buildings and sight still count the
  3-tile territory alone (roads now follow regions: see Roads). Battles there are named after the region's city.
- **Scouts are a separate kind of unit, not regiments.** The player wanted a
  single rider who doesn't block armies, moves faster than cavalry and never
  dies, trained in a level 2 city, at 100 gold and 2 a turn. Keeping them out
  of `state.armies` means battles, zones of control, sieges, garrisons and the
  AI's army logic need no exceptions. Since one can't die and upkeep never ends,
  Dismiss ends it. The AI moves each at most once a turn: chasing a changing
  target cost 2,500 extra actions a game. Sight 5 and movement 20 are proposals.
  A faction in debt, or whose income doesn't cover its upkeep, dismisses its
  scouts, as they'd otherwise cost it for ever. In 24 seeds, 100 turns (21 scouts
  a game): more conquest and less development, with ranges overlapping: median AI
  income −6%, treasury −14%, cities not with their first owner +14%, level-1
  cities 32 (was 27), level-3 cities 1 (was 2), watchtowers −32%; factions fallen
  unchanged. The cost of scouts is far too small to explain it, so better sight
  probably does; that isn't proven. Known edge: in 1 of 48 games a faction fell
  while in debt (−19, its last city besieged, mostly army upkeep), against 0 of 48
  before; no living faction ended in debt.
  - **Later: scouts and diplomats travel over several turns** (`systems/travel.ts`), as
    armies march: the player sends them far and was ordering every turn by hand. It was
    left out at first, not ruled out. Only the player uses it: the AI still moves its
    agents a turn at a time, so its games don't change.
- **`cityTiles` remembers its result** per territory object. It scanned the whole
  map on every AI action and was 28% of game time; games now run in 30 s (36
  before scouts), and the numbers don't change.
- **Watchtowers cost 150 and scouts 4 gold a turn.** The player found scouts far
  better value, and they were: over 100 turns a scout cost the same as a tower
  (300 gold) and saw 91 tiles against 37, moving and unkillable. Now a tower gives
  0.25 tiles per gold; a scout 0.30 over 50 turns and 0.18 over 100. This drops the
  rule that a tower costs more than any first-level building. Raising the scout's
  price to 150 as well was tried and rejected: AI scouts halved. A gold threshold for
  building towers ahead of the army was tuned first and dropped: 500 gold gave 22
  towers, 600 gave 19, 700 gave 13, 800 gave 7, so it was too touchy to mean anything.
- **Watchtowers make new sight.** Only armies could see past a city, so
  most of a region sat in fog. A tower is built at once on any land tile of
  your region (not a city) for 300 gold and sees 3 tiles. The player chose:
  never destroyed (an enemy army standing on it sees through it instead,
  and the owner is blinded until it leaves), taken with the city whose
  region it's in (its owner is worked out from the region, never stored),
  no limit, no upkeep, no build time. So the price, above any first-level
  building, is the only brake. The AI builds one per border city, nearest
  the closest foreign city, after its buildings. In 4 seeds (with and
  without `--garrison`): 28–40 towers a game, median AI income and
  factions fallen unchanged, no invalid orders or AI debt, but level-3
  cities fell from 13 to 7–8 a game (gold that went on towers didn't go
  on the Senate).
  - **Later: towers see 4 tiles** (61 tiles, was 3 and 37). The player found 3 too
    short: one more than an infantry army. Still one less than a scout's 5, but at
    150 gold a tower is now 0.41 tiles per gold against a scout's 0.30 over 50 turns.
- **Per-tile resources were halved** to match (capacity of every terrain
  and the sea, mine gold 1/2/3 per tile, farms and port gold 0.25/0.5/0.75
  per tile), so a typical city's totals stay near what they were. In
  peacetime the world earns 541k gold by turn 100 (was 470k) across 59
  cities (was 43), about 9.2k a city (was 10.9k). In 8 AI games: median AI
  income 275 a turn (was 345, with several factions down to 2 cities),
  cities at level 3 8 (was 2), cities taken 172 (was 197), factions fallen
  11 (was 13), no invalid orders or debt. With the AI's siege commitment
  (merged alongside): cities taken 304, factions fallen 15, level-3 cities
  23, median AI income 391 a turn. Whole games are slower to simulate
  (`npm test` about 3.5 minutes, was 1).
- **The city list is the player's**: 15 factions with 2 to 6 cities each (57 cities)
  (Rome held 7 in Italy and Sicily, until it was split: see Factions). Parthia and Armenia were left out:
  their cities are beyond the map's eastern edge; Seleucia sits on the edge.
  The player chose plain historical names for factions and regions.
  Two empty stretches were filled: Numidia gained a third city and Dacia gained
  Bastarnia to its north-east. Numidia's was first Siga, on the coast between Tingis and
  Cirta, which left the south empty; it became Gaetulia, on the high plateaus south of
  the Atlas (land for 25,000 people; no other city moved). Germania's Damme moved east to the
  Vistula (renamed Gutones) and Scythia's Sarmatia moved north into the forest-steppe,
  so the north-east isn't empty; the player chose moving those over adding cities.
- **Crowded cities were moved or dropped** so every city can still reach
  level 3 (the player chose that over letting small cities top out at 2).
  With halved capacity, ten crowded or edge cities had too little land.
  Five moved up to 1.5° from their real sites (Seleucia, Sidon, Ariminum,
  Memphis, Mediolanum); three with no such site were dropped (Thessalonica
  beside Pella, Thermon in crowded Greece, Thebae, which could only fit in
  Sinai).
- **No cities on islands out of reach.** Palma (Mallorca), Rhodos and
  Salamis (Cyprus) had no sea crossing, so their factions could never be
  beaten and the game couldn't end; the player chose to remove them.
  Sparta's moved site had landed on a cut-off scrap of land, and no
  reachable site within 1.5° gave it room to grow, so it went too.
  `tests/map.test.ts` checks every city can be reached from every other.

## Factions

- **Rome was split in two** (the player's call): it started with all seven
  Italian cities (24,000 people, 3,120 soldiers, +84 gold a turn, against +73
  for the next biggest) and was too strong. The player keeps Roma, Arretium,
  Ariminum and Capua (+50, like the Britons); the Samnite League, an AI with
  Roman soldiers, holds Tarentum, Croton and Messana (+39, like most AIs).
  A faction more changes the order cities are placed in (capitals first, then
  one per faction per round), so the Samnite cities, Syracusae and Bylazora
  are pinned where they stood before; ties for land go to the city placed
  first, which left Capua short of room for level 3, so Capua moved one tile
  north-west (0.9° from its real site, closer than before). Measured over 4
  seeds, 100 turns, against master (normal / `--garrison`): battles +21% /
  +29% (Italy is a front from turn 1), AI income −1% / −6%, level-3 cities
  14 / 15 (was 17 / 15), factions fallen 3 / 3 (unchanged), no invalid
  orders or AI debt. The passive test player now falls in all 4 normal games;
  the Samnites end with 2 to 7 cities.
- 16 factions, 2 to 6 cities each. Colours were chosen against each faction's *neighbours*
  (e.g. the Germanic Tribes' first dark green vanished into forest; Thrace
  moved to lavender to stay clear of it).
- The scoreboard uses short names so the people/soldiers/gold columns fit.

## Movement

- **Terrain costs are close together on purpose.** The player twice found
  movement too slow, especially in mountains. Costs: plains 2, rough ground 3,
  mountains 4; infantry 12 points (6/4/3 tiles), cavalry 16 (8/5/4).
  Making mountains cost the same as hills was tried and rejected: it barely
  shortened real routes (armies take the passes) and erased the difference.
  Cavalry was cut from 18 to 16 so they couldn't strike from anywhere.
- **No supply or attrition for field armies.** Losing soldiers away from friendly
  land (in enemy land, desert or mountains) was proposed to make where an army marches
  matter and slow big empires. The player doesn't like it; it won't be built. Only a
  besieged garrison loses soldiers each turn (Sieges).
- **Roads are physical: a road between every two bordering cities.** They used to
  speed a city's whole land (Tracks: rough ground like plains; Roads: mountains too;
  Paved: every tile 1). Now each pair of cities whose land borders gets a road, the
  cheapest path between them through their own land, laid out at the start
  (`GameState.roads`, 45 roads of 5–9 tiles). A city's Roads building opens the half in
  its own land: every tile of it costs 1.5 / 1 / 0.5, whatever the terrain; off the
  road, terrain costs as usual. The player chose movement on roads only, over keeping
  the whole-land bonus or having both. Halves stay exact, so costs needn't be whole
  any more. Roads still help every army, enemies included. All tile costs go through
  `enterCost` (systems/pathfinding.ts).
- **Cities border when their regions touch, not their claimed land.** Roads used to join
  only cities whose 3-tile territories touched, so neighbours had to stand exactly 7
  tiles apart, and cities the map showed side by side weren't linked (9 had no
  neighbour once the empty north-east and Algeria were filled). The player called that
  rule arbitrary: what the map draws is what counts. A road now runs through the two
  cities' regions, and each city paves the half in its region, outer land included.
  Only island Carales has no neighbour. 93 roads (was 45), 5–30 tiles, median 9; 27%
  of road tiles are outer land. The rule that cities joined by a road trade only by
  land stayed. In 4 AI games each, against before both changes (and with
  `--garrison`): land routes at the end 28 (was 16) / 30 (16), sea routes 11 (15) /
  13 (22), trade 22% (23%) / 26% (27%) of AI city gold, median AI income 347 (334) /
  510 (401), cities with roads 43 (35) / 43 (37), factions fallen 4 (3) / 4 (3); no
  invalid orders or debt.
- **Zone of control:** entering a tile next to an enemy army ends the move;
  the army can still attack. Armies can't slip past each other.
- **A move runs into what it couldn't see.** A move is checked against what
  the faction sees; if a hidden army blocks the way, the army follows its
  planned path and halts in that army's zone of control (or before its tile),
  which reveals it. Such moves used to fail outright, so the player couldn't
  walk up to find out what was there. An attack that needs a march moves
  first and opens the battle panel from there, so the odds are judged on what
  the army sees once it arrives. Withdrawing then leaves the army where it
  marched: committing to the approach before seeing the odds is the point.
  The AI plans on the real state, so it never runs into this.
- **Marches** (right-click a distant tile) move at the *end* of the owner's
  turn with the movement left, so the army is still usable during the turn. A
  march is only cancelled when the army couldn't step even with full movement
  (two bugs here: cancelling at 0 points, then at 1 point).
- **Left click selects, right click orders** (moves, attacks, marches), to
  stop accidental moves. A city's garrison is not pre-selected: the player
  picks which regiments march out. Field armies are selected whole.

## Combat

- **Units break on their own; breaks shake the rest; generals steady their side; trapped
  troops fight to the last** (`resolveBattle` in `systems/combat.ts`; `UnitDef.morale`,
  `COMBAT.breakShock` 0.25, `COMBAT.moraleCap` 0.95, `GENERALS.moraleBonus` 0.1 /
  `fallPerRound` 0.0098 / `deathShock` 0.25). The player's design (2026-12-08): a whole side
  breaking at once made a militia screen as good as anyone at holding the line; they wanted
  each unit to run on its own, a run to shake the others, a general to steady his men and
  shake them hard if he falls, and garrisons that can't flee to fight to the death. All in
  one change, balanced together. Morale stays per battle: carrying it between battles was
  rejected (the player's call, 2026-12-08: a beaten army pays in soldiers, from its losses,
  the pursuit and scattered regiments, not in a second bar that lingers into later turns).
  - **The rules.** A unit is every regiment of one type on a side (a trapped army's
    regiments apart from the rest); it breaks at its morale share of what it brought, less
    any shaking, and leaves the line. Each break shakes every unit still fighting by
    `breakShock` × the broken unit's share of the side, which can break them in turn. A
    general on the line adds `moraleBonus`; each round (with dice only) he may fall, his
    bodyguard with him, shaking every unit by `deathShock`. Break points never pass
    `moraleCap`, or an elite unit with a general (90% + 10%) fought to the last man. A side
    with no way to flee (`escapes`: a stormed or besieged garrison, an army with nowhere to
    go, a garrison facing a revolt) never breaks; it fights until it has no one left or the
    enemy breaks. The AI's estimates, `battleStrength` and the battle panel price that in.
  - **Break points ×1.4** (militia 30%, line 70%, advanced 80%, elite 90%; bodyguard 80%,
    from 90%: at +10% from his general a bodyguard at 100% was never broken, only cut down,
    so most generals died with their last rider and the per-round fall had to be a third). With today's break points, units breaking one by
    one made single-type armies best (83% at 1,500 gold); ×1.4 means one unit's break rarely
    takes the rest.
  - **Shake 0.25 over 0.5, militia 30% over 25 / 35%** (6 rule sets, 24 seeds each, army
    report and units): 0.5 cascaded too easily (best armies all one unit again); at 0.25 a
    half-militia side running costs the rest 12.5%. Militia at 30% kept their worth per 100
    gold at 1,500 gold at 0.33 (35%: 0.40). With the trapped rule off, militia garrisons
    lost to equal-gold spearmen 39% of the time; on, 0%.
  - **Generals**: bonus +5 / 10 / 15% × shake 15 / 25 / 40%, `fallPerRound` recalibrated each
    time to ~5% of generals killed per battle (it was 5% after the battle). +10% and 25%: a
    general is worth about 7 points of win chance, and his fall changes the winner in 2.5% of
    his battles (40%: 2.8%).
  - **Unit stats and formations retuned under the new rules** (all battle stats and
    formation numbers at once; prices, sizes and upkeep fixed): 4,000 random sets, the best
    400 re-measured, refined from 14 starts, the best 60 run through the army report, then
    refined again with the report's limits in the score (militia ≤ 0.37, line spread ≤ ×1.15,
    best army ≤ 80%), 12 finalists re-measured, 6 in whole games over 24 seeds. All 6 were
    clean and within noise of each other in whole games. The player chose candidate 1: the
    only one that kept every stance some army's best pick and passed every check.
    **Every candidate took the shields off spearmen** (0.3 → 0; Skirmish adds 0.33): it's
    the only way the search found to let archers beat spearmen again with break points ×1.4.
    Archers 8 / 12.5, missiles 65; swordsmen 40 / 27.5; skirmishers 14 / 18.5, javelins 28.5,
    shields 0.8; cavalry 52 / 20, charge 19, +34 against infantry; spearmen 21 / 22.5;
    militia 9 / 12 (rounded from the search, 9.5 / 12.5 measured 0.385 per 100 gold over 4 seeds; 9 / 12
    measured 0.363, the rest within the seeds' scatter). Rounding left cavalry Steady best in 1 of 36 battles: cavalry's
    Skirmish armor sat on a cliff (×1.20: Skirmish never best; ×1.21: best in 19), so it went
    to ×1.25 and Aggressive armor to ×0.8 (Steady / Aggressive / Skirmish 9 / 7 / 20).
  - **Result** (against the same stats under the new rules, then against PR #118's stats
    under the old rules where it matters). Stance checks: the archers-beat-spearmen cells
    (failing: 60 / 81 and 43 / 20) pass; Steady archers best 0 → 6 of 36; swing 20 / 21 → 19
    / 23 all armies, 37 / 35 → 33 / 33 line armies. Army report, averaged over 4 seeds: best
    army 78 / 72 / 75% (full / 800 / 1,500; one seed of 4 reached 84% in full stacks), line
    units' worth spread ×1.19 / ×1.16 (×1.22 / ×1.17 before the retune), militia worth per
    100 gold at 1,500 gold 0.36 (PR #118: 0.37). Generals killed 5.0% per battle, a fall
    changes the winner in 2.5%. Garrisons of 1,200 gold behind level-1 walls, stormed with
    equal gold: swordsmen take a militia garrison 36% → 5% of the time (under the old
    rules), spearmen garrisons 96% → 65%, mixed ones 35% → 9%; cities still change hands
    about as often (sieges starve them). Whole games (24 seeds, 100 turns, open /
    garrisoned, against PR #118): cities not with their first owner 42 → 40 / 41 → 40,
    factions fallen 9 → 8 / 9 → 7, battles 284 → 318 / 236 → 278, rounds per battle 3 → 6
    (median), AI militia 28 → 27% / 31 → 30%, AI time per action +7 / +13%, no invalid
    orders, stuck turns or debt.
  - **Not settled:** the line spread at 800 gold (×1.19) is past its guard, and single seeds
    still find an army past 80%; the army report scatters by about that much between near-
    identical stat sets and between seeds, so the search's single-seed guards were
    optimistic. Cavalry attacking screened archers now pick Skirmish, not Aggressive (a
    near-tie: the spearmen's shield at 0.01 instead of 0 flips it back). Real AI battles
    use Skirmish less (22 → 12% of attacks) and Aggressive more (54 → 65%).
- **Stances are how the lines meet, not stat changes (2026-12-30).** `STANCE_RULES` in
  `data/combat.ts` replaces the per-unit table (`FORMATIONS`, about 25 numbers; the entries
  below). The user found stances didn't matter, and asked for them to be about more than
  stats now that how many men strike is a rule. Steady was nearly always right. Now each
  beats one other (10% more dealt in melee), Aggressive lets more of your extra men strike
  and costs everyone a round of missiles, Skirmish gives everyone one more, and a Steady
  line stops both of Aggressive's.
  Measured on 49 army matchups made even at Steady (before → after, attacker's chance):
  one stance nearly always right in 43 → 8; Steady against Aggressive 61% → 63%, Aggressive
  against Skirmish 66% → 70%, Skirmish against Steady 24% → 60%. With 25% more men, the
  worst pick against the best still wins 66% (was 59%). No regiment matchup changes winner
  when both pick well.
  - **The lines alone weren't enough:** with no edge for the counter, one stance was still
    nearly always right in 35 of 49. At a 20% edge a wrong guess made a 25% bigger army a
    coin flip.
  - **Tried and dropped:** both sides dealing 30% less in melee under Skirmish, and only a
    tenth of a soldier's blows from extra men against Steady: together 13% of battles in
    whole games hit the 30-round limit. Aggressive costing a Steady side's archers a round:
    spearmen then beat archers.
  - **Size barely changes the best pick:** Steady cancels most of what going wide gives.
  - **Whole games** (12 even seeds, 100 turns): cities changing hands 103 → 105, factions
    fallen 8.3 → 8.3, winner's losses 37% → 35%, loser's 73% → 75%, limit reached in 2% of
    battles before and after.
  - **The AI rolls its stance** (`stanceShares`, `pickStance`), by how often each should be
    used so that no answer beats it for long. With the best worst case it had always taken
    (the entry on each unit's own formation, below), it was Steady in 82% of its picks and
    Skirmish in 2%, so the player's choice was hardly tested. Now 56 / 22 / 22% (12 games).
    In even battles the player wins 51 / 45 / 44% always picking Steady / Aggressive /
    Skirmish. The roll comes from the game's seed and dice without using them up, apart for
    each side, so replaying the same moment gives the same pick. Whole games (Steady-heavy
    AI → mixed): cities changing hands 105 → 108, factions fallen 8.3 → 7.8, winner's losses
    35% → 34%, loser's 75% → 82%.
- **Stances tuned by search; unit stats tuned around them** (`FORMATIONS` in `data/combat.ts`,
  `UNITS` in `data/units.ts`; replaces the formation numbers in the entry below). The agreed
  goal: picking a stance is a real decision, the best one depends on your army and on what
  the enemy is likely to bring, no stance is always right, and stances never turn a bad army
  into a good one. Measured as: the AI picks each stance in 10–70% of its close battles; the
  swing between best and worst stance is 20–35 points for line armies (militia under 30%);
  no clear regiment matchup changes winner when both sides pick their best stance; three
  "who it's for" checks (cavalry attacking screened archers go Aggressive, spearmen
  defending against cavalry stay Steady, archers attacking swordsmen go Skirmish); and every
  unit's every stance is its best pick in at least 4 of 36 battles (four regiments against
  four of each unit, open, forest and city, attacking and defending, sized for an even
  Steady fight).
  - **Formation tables alone** (35,000 random tables, refined from 30 starts, the best 40
    re-measured with 1,000 battles a cell, 14 finalists in whole games over 24 seeds): every
    table, the one first shipped included, left a formation no army ever picks. Skirmish
    spearmen were never best in any table: with no shields of their own, a shield bonus big
    enough to matter (+0.45) made cavalry stop charging screened archers, and +0.6 let
    spearmen beat archers in forest. Formations couldn't fix it; the stats under them could.
    Swing across the AI's real armies is capped near 20 points whatever the table: militia
    are ~60% of the soldiers in its close battles, and they take no formation. That's the
    army mix, not the formations, so it's left as found. The player picked table 7 of the
    finalists (no flips, all checks, the most even stance use per unit).
  - **Unit stats around table 7** (battle stats only: prices, regiment sizes and upkeep
    fixed, as the player asked; militia within 8–13). 15,000 stat sets, refined, the best
    re-measured, also held to the roster's must-beat / must-lose cells (above, "The stat
    tree"). 39 of the best 40 met every battle target; the army report (with each side in
    the AI's stance) then failed most of them, because the search kept making militia better
    value (worth per 100 gold at 1,500 gold 0.41–0.44, against 0.37) and archer-heavy armies
    too strong. 3 of 300 passed every guard; with 3 near misses they went to whole games, all
    within noise of each other. The player chose the one passing every guard on the final
    run: spearmen get shields 0.3 (so Skirmish adds to something) and +85 against mounted,
    armor 23; archers 12.5 / 12 and missiles 62 so they still beat spearmen; swordsmen 44 /
    31, piercing 0.4; skirmishers 16 / 18, javelins 34, shields 0.75; cavalry 56 / 27, charge
    24; militia 8.5 / 12. The formation numbers sit on knife edges: rounding table 7 to the
    nearest 0.05 left Aggressive archers and Skirmish cavalry never picked, so each value was
    rounded up or down to whichever kept every target.
  - **Result** (against table 7 on the old stats): formations never picked 1 → 0 (spearmen's
    picks Steady / Aggressive / Skirmish 12 / 24 / 0 → 6 / 24 / 6 of 36); swing 19 / 18 →
    20 / 18 all armies, 35 / 35 → 35 / 34 line armies; no flips, every roster cell held, all
    three checks. Army report: best army 78 / 74 / 71% → 82 / 73 / 68% (full / 800 / 1,500
    gold), line units' worth per 100 gold within ×1.07 / ×1.11 → ×1.14 / ×1.16, militia
    0.37 → 0.37. Whole games (24 seeds, 100 turns, open / garrisoned, against the code
    before stances): cities not with their first owner 41 → 42 / 41 → 41, factions fallen
    9 → 9 / 9 → 9, AI militia 27 → 28% / 27 → 31% (table 7 on the old stats: 29 / 28%), AI
    time per action +6 / +2% against table 7, no invalid orders, stuck turns or debt.
  - **The AI's choice of unit counts both sides** (`regimentStrengthAgainst` in
    `ai/assess.ts`). It rated a regiment by its own quick strength against the enemy's mix,
    which never sees what the enemy does back: with spearmen's shields, cavalry (7% against
    a spearmen regiment) rated above archers (76%), and a test caught it. A regiment is now
    rated by its strength over the enemy's strength against it, per enemy soldier. In whole
    games this brought AI militia back from 30 / 34% to 28 / 31% and AI income up.
  - **Superseded** by the retune under per-unit breaking (above, "Units break on their own"),
    which replaced these stats and took on what was left open here: the full-stack best army
    (82%), the ×1.16 worth spread and militia's value.
- **The battle screens show no odds (the user's call, 2026-12-28).** The panel gave a
  chance for each stance, strength scores and a table of likely losses, so the player knew
  who'd win before fighting. Now two armies face each other (general, men, who
  joins), with what gives the defender an edge; the siege screen lost its odds too. The
  result leads with "Close victory" or "Crushing defeat" (`VERDICT` in `data/combat.ts`)
  and the men lost, and nothing more: troop figures and the round-by-round account were
  tried and cut as bloat. The AI still judges by the odds
  (`estimateBattle`). Don't put a chance, a strength score or a balance bar back.
  - **Still open: battles are lopsided,** so counting men mostly tells who wins. A mixed
    army 25% bigger wins 95% of the time and one 50% bigger always; the loser loses 70 to
    80% of its men. Stances move the odds 21 points between equal armies and 1 at 50%
    bigger (the user kept them).
- **Battle stances: each unit's own formation** (`FORMATIONS` in `data/combat.ts`,
  `inFormation` and `bestStance` in `systems/combat.ts`; the battles proposal, step 3, built
  first). Playtesting found battles "just a number", and the player's first wish was to make
  units matter. Each side picks Steady, Aggressive or Skirmish when a battle starts, hidden
  from the other, and each unit takes its own formation under it (the player's design over
  one set of multipliers for the whole army): a trade of existing stats, so the army's
  makeup decides which stance pays. Steady is the battle as before (no modifiers, which
  keeps every battle with both sides Steady exactly as it was); militia take no formation
  (filler). Built ahead of morale and frontage because it's the one step the player sees and
  chooses. Every attack on another faction's army now waits for the defender's stance,
  garrisons included (Fight only where it can't withdraw); Rebels fight Steady unasked. The
  AI picks the stance with the best worst case over the nine pairings, fought without
  luck, from what it can see; whether to attack is still judged with both sides Steady, so
  its time per action didn't grow. `SAVE_VERSION` 5.
  - **Measured first** with a scratch benchmark that matched `resolveBattle` on 2,000 of
    2,000 battles (seven 4-regiment army types against each other, plains and forest,
    defenders sized for an even Steady fight, 1,000 battles per pairing). Whole-army
    multipliers (the proposal's set: Aggressive ×1.15 / ×1.25, Skirmish ×0.85, a ×1.5
    charge) swung the odds by only 16 points: battles last a median 3 rounds since the
    rework, so melee multipliers have little time to act. **The charge is a dead lever**
    (×1.5 and ×2 gave the same picks) and halving a Skirmish army's rout losses saved 2
    points of soldiers, so both were dropped. A first per-unit table let Skirmish win most
    fights (picked 55–61%, Steady 5–8%): swordsmen with shields +0.5 were nearly immune to
    arrows (8% → 70% against archers in forest), cavalry's Skirmish armor cost only the
    charge, and archers' Aggressive range 1 was a pure loss. The second pass (shields +0.3,
    attack ×0.7 for swordsmen; cavalry attack ×0.8; archers' one round ×1.8) at 3/4 strength
    kept all 57 clear regiment matchups when both sides pick their best stance (55 of 57
    in every pairing), picks 13 / 40 / 46% attacking and 8 / 49 / 43% defending
    (Steady / Aggressive / Skirmish), a 16-point swing. The player chose 3/4.
  - **Whole games** (8 seeds, 100 turns, open / garrisoned, against the code before):
    attackers' stance in battles that aren't chases Steady 27 / 25%, Aggressive 47 / 49%,
    Skirmish 26 / 27%; defenders' 39 / 37%, 46 / 46%, 15 / 16%. Battles won by the side
    with fewer soldiers 22 → 26% / 24 → 24%. Cities not with their first owner 41 → 42 /
    40 → 41, factions fallen 9 → 9 / 9 → 9, AI time per action +3 / −3%. Battles 297 → 248
    / 251 → 288 and AI income 504 → 366 / 299 → 529 moved in opposite directions in the two
    modes, within the spread between seeds. The passive player would have been asked 4
    times a game (its garrisons; it had never been asked before). No invalid orders, stuck
    turns or debt.
  - **Not settled:** Steady is the AI's pick in only a quarter of attacks, and cavalry
    prefer Skirmish (its armor) over Aggressive against archers; both cells are the first
    to revisit. The benchmark armies aren't the AI's, so judge further tuning by whole
    games.
- **The stat tree and a two-tier roster** (replacing the named-unit bonuses
  below). The old matchup table grew out of the first three-unit triangle,
  with a bonus against one named unit wedging in each new unit (swordsmen +30
  against spearmen, cavalry +30 against swordsmen and skirmishers), and
  balancing kept fighting it. The player asked for a stat tree like other
  strategy games', where counters fall out of a few general stats:
  `armorPiercing` (a share of attack that strikes as if the target wore armor
  10, so worth more the heavier the target's armor), `bonusVsMounted` /
  `bonusVsInfantry` (against a class, never a named unit), `charge`,
  `missiles` + `range` (more range, more shots: the missile phase lasts as
  long as the longest range in the battle, so a battle with no missile troops
  starts in melee) and `shield` (the share of missiles blocked). The old
  values carried over couldn't reproduce the old table: piercing can't single
  out spearmen when they and swordsmen share armor 30. So the player chose a
  new roster, modelled on the gold-unit / cheap-counter split: three **power
  units** (swordsmen break the cheap lines, archers shoot down infantry,
  cavalry run down shooters) and two **cheap counters**, poor at everything
  but their target (spearmen stop cavalry, skirmishers stop archers). Values,
  swept against "must beat" (≥ 70% one against one, attacking) and "must lose
  to" (≤ 30%): swordsmen 40/30, piercing 0.3, no shields (so archers beat
  them); spearmen 20/25, +70 against mounted; skirmishers 15/15, javelins 30,
  range 1, shields 0.7, 160 gold; archers missiles 60, range 2; cavalry armor
  25, +30 against infantry. Cheap counters first had all-round stats (spearmen
  30/30, skirmishers 20/20) and won as pure armies at equal gold (86% / 74%);
  making them specialists fixed it. Result: every target met; worth per 100
  gold at 1,500 gold 0.59–0.68 for every line unit; in full stacks the power
  units lead per regiment slot (0.69–0.74) and skirmishers trail (0.48), as a
  cheap counter should. In whole games (8 seeds, both modes) no invalid
  orders, stuck turns or debt; battles are shorter (median 5 → 3 rounds: the
  two empty volley rounds are gone); the AI's mix spreads out (cavalry 3 → 8%,
  skirmishers 6 → 9%, spearmen 28 → 21%). Not settled: AI income came out
  lower (median 534 → 396, ranges overlapping), as in every run on this branch
  so far; and at elite tier, militia beside a few elite swordsmen still make
  the best armies the search finds.
- **Units are stats; battles are fought in rounds.** This replaced a
  rock-paper-scissors table (×1.5 for the advantaged side, one roll decides),
  because the player wanted units to be a combination of attack, armor and
  so on. Each unit has attack, armor, and one special: ranged (archers),
  charge (cavalry, attacking on open ground only, never against a city),
  anti-cavalry (spearmen). Two volley rounds, then melee rounds (attack ÷
  armor) until a side has lost half its soldiers and breaks; the loser
  then flees (see below).
- **Swordsmen: a fourth line unit, and bonuses against particular units.**
  Swords beat spears, spears beat cavalry, cavalry beat swords and archers,
  and archers beat spears and militia. Stats alone couldn't fit it: in a sweep
  (140–180 soldiers, attack 20–50, armor 15–50) swordsmen strong enough to
  beat spearmen also beat cavalry, and with a bonus against spearmen only,
  those that lost to cavalry lost to militia too. So each unit has a
  `bonusAgainst` (flat melee attack, multiplied by tier like any stat):
  swordsmen +30 against spearmen, cavalry +30 against swordsmen. A cavalry
  charge instead (one round, open ground only) barely moved the result.
  Arrows ignore armor, so archers shredded swordsmen (8% wins); shields halve
  arrows against them (`arrowsTaken: 0.5`), which makes the two about even.
  Swordsmen are 140 soldiers, attack 35, armor 30, priced like archers (189 a
  regiment). Regiment against regiment on plains they beat spearmen 83%,
  archers 50% and militia 60%, and lose to cavalry (28%). On equal gold they
  only match spearmen (46%), which are cheaper; the price is the next lever if
  that matters. Cavalry +20 / +30 / +40 gave the same AI unit mix over 8
  seeds; +30 was kept for the regiment matchups. No faction starts with them.
- **Skirmishers: a javelin line with shields and real melee.** A flexible middle
  unit: they beat archers and militia and lose to spearmen, swordsmen and cavalry
  (archers keep their job against spearmen). Javelins are missiles like arrows
  (they ignore armor, horsemen take them only in the first volley at half effect,
  shields halve them) but are thrown **once**: each unit has `volleys` (archers 2,
  skirmishers 1, others 0), so they aren't a second kind of archer. Stats alone
  couldn't fit the role: a sweep of 288 combinations (140–180 soldiers, attack
  20–35, armor 15–25, ranged 20–60, one or two volleys) found none. Without shields
  they beat archers at best 46% (and then they were archers); skirmishers good
  enough to beat militia also beat cavalry (62%). So they carry shields
  (`arrowsTaken: 0.5`) and cavalry get +30 against them, as against swordsmen
  (+20 / +30 / +40 gave the skirmishers 36 / 29 / 22% against cavalry). 160
  soldiers, attack 25, armor 20, javelins 35, movement 12. Regiment against regiment
  on plains, attacking: militia 58%, spearmen 37%, swordsmen 40%, archers 78%,
  cavalry 32%. Priced like archers (216 a regiment): at 1.1 gold a soldier they beat
  swordsmen (58%) and cavalry (70%) on equal gold and would be the best buy; at 1.35
  equal gold gives spearmen 1%, swordsmen 11%, archers 78%, cavalry 32%. Measured
  against master: see Armies and recruitment.
- **The stats were fitted to the old matchups** (regiment against regiment,
  attacking) so balance didn't jump: spearmen against cavalry 2.25 → 2.22,
  archers against spearmen 1.33 → 1.38, cavalry against archers 1.13 → 1.36,
  spearmen against militia 1.23 → 1.22. Arrows **ignore armor**: without
  that, no set of stats let archers beat spearmen and lose to cavalry.
  Arrows hit horsemen only in the first volley, at half effect, since they
  close fast. A militia regiment about matches a cavalry one now (it used to
  beat it).
- **Tiers multiply every stat**, so an elite regiment fights exactly like
  1.6 times as many basic soldiers. The defense bonus works the same way:
  the defender deals ×(1 + bonus) and takes ÷(1 + bonus), so +50% walls make
  a garrison fight like one 1.5 times its size, as before. Arrows are divided
  by the target's tier for the same reason.
- **A side breaks partway through a round** when its losses reach the break
  point. Judging at the end of the round let a side overshoot and skewed
  close fights.
- **Extra men strike less (2026-12-28).** The user found battles super lopsided. Every soldier
  struck every round, so a bigger army hit harder *and* lasted longer: strength grew with
  the square of numbers. Now each soldier beyond the enemy's number adds only
  `COMBAT.extraMen` (0.25) of his melee blows, regiments together; missiles are untouched.
  Mixed basic armies, no terrain (attacker's soldiers, chance to win / share the winner loses):

  | `extraMen` | 1.25 to 1 | 1.5 to 1 | 2 to 1 | Men needed to storm stone walls | Elite is worth |
  |---|---|---|---|---|---|
  | 1 (before) | 94% / 34% | 100% / 23% | 100% / 13% | ×1.56 | ×1.67 |
  | 0.5 | 94% / 40% | 100% / 28% | 100% / 15% | ×1.74 | ×1.83 |
  | **0.25** | **90% / 42%** | **99% / 30%** | **100% / 19%** | **×1.92** | **×2.03** |
  | 0 | 86% / 47% | 97% / 36% | 100% / 25% | ×2.41 | ×2.55 |

  - **Why not 0,** the user's first pick: the fewer defenders were left in a last stand, the
    fewer attackers struck, so 48% of battles in whole games hit the 30-round limit (2% at
    0.25, under 0.1% before), and elites outgrew their ×2.1 price.
  - **Whole games** (12 even seeds, 100 turns, before → after): the winner's losses in battles
    of over 500 a side 29% → 37%, the loser's 82% → 73%, median rounds 6 → 10, cities
    changing hands 112 → 103, factions fallen 8.1 → 8.3, largest faction 20 → 19 cities. No
    invalid orders or stuck turns.
  - **Knock-ons:** quality and bonuses count for more, so militia are worth less in a field
    army (0.31 → 0.10 per 100 gold at 1,500 gold), archers and skirmishers a little less
    than other line units, and walls hold better.
  - **Not solved:** 25% more men still win 9 times in 10, and the loser still loses about 70%
    (morale). Making troops break sooner made wins cheap again; more luck only brought upsets.
- **Luck is per round and large** (±90% on each side's blows each round):
  luck averages out over rounds, and this gives about the same odds as
  before (a side 10% stronger wins 76% of the time, was 77%; 25% stronger
  93%, was 97%). The AI's odds are an estimate from 200 battles
  fought with dice seeded from the game state, so the same situation always
  gives the same odds. (The battle panel showed them too, until 2026-12-28.)
- **The AI's strength measure** (`battleStrength`) fights the battle once
  with no luck and reads each side's losses back through the square law (close enough since
  extra men strike less: a ratio of 1.1 to 1.2 still wins 89% in the field), so
  its ratio means what the old one did (attack at 1.2). A formula averaging
  the stats over a typical battle misjudged short fights (archers can break
  militia in the volleys alone); it's still used to choose what to train
  (`sideStrength`), per regiment against the enemy's actual mix.
- **Big wins are cheap now.** The winner loses only what it took before the
  enemy broke: about 40% in an even fight, 20% at 1.5 to 1 (it was 60% and
  40%). In 100-turn games, AI winners lose a median 10–15% (was about 27%),
  and more armies survive (about a third more regiments alive at turn 100).
- **Beaten armies flee** instead of being wiped out: up to 3 tiles, to
  their nearest own city in reach or else away from the enemy, never past
  enemy armies or cities. The player chose fleeing with a "back against the
  wall" exception: with nowhere to go, an army fights to the death, as does a
  garrison defending its city (its walls are a dead end) and a besieged
  garrison whose sally fails. An army that attacked from its own city falls
  back inside. Rout losses are 10% of the survivors plus half a soldier per
  surviving enemy horseman (the player wanted cavalry to matter in the
  chase). A harsher 20% and 1 per horseman took more cities (219 against
  199 in one comparison of 8 test games) with the same number of regiments
  alive; the milder one was kept as agreed. Fleeing never uses a sea
  crossing.
- **Routed regiments under a tenth of their size scatter.** Without it, a
  remnant of a few soldiers lost nothing to the rout (10% of 2 rounds to 0)
  and fled forever: battles went from about 900 to over 5,000 in 8 test
  games, half of them against 2 soldiers. With it, about 2,000 battles,
  mostly chases of fled armies (median defender about 170 soldiers);
  cities taken 219 (was 201 with wipe-outs), factions fallen 12 (was 11),
  regiments alive at turn 100 1,382 (was 1,416).
- **The conquest balance test was relaxed to 15% / 10%, then 20% / 15%** (exterminating
  best long-term at 50 / 100 turns). Fleeing armies changed the turn-50
  game it samples, and exterminating came out best for 12% / 7% of cities
  with no change to the economy. The player chose to relax the limits.
  Generals shifted it again, to 16% / 13%, with no economic change; the
  player chose to relax the limits to 20% / 15%.
- **The AI looks before storming.** It used to march up to a city out of
  sight and storm it in one order, and most of its battles were such blind
  storms against hidden garrisons. Under the new combat they failed more
  often (cities taken fell from 295 to 165 over 8 test games), so it now
  marches up first and decides once it sees the garrison: 201 taken, and 11
  factions fallen (was 9). With more armies alive and marching, AI turns and
  `npm test` are about three times slower (pathfinding, not combat).
- **Defense bonuses are additive and small:** city +10%, walls +15/30/50%,
  terrain forest +10%, hills +15%, mountains +25%. They were softened twice;
  walls are now the main source of a city's strength.
- **Battles pull in every army within one tile of either side**
  (`battleSides`): attackers bring regiments that can still move, defenders
  bring everything. Losing side loses every army that fought. Nobody joins
  from across a sea crossing (an army waiting on one shore was pulled into
  battles on the other); the two armies fighting can still face each other
  across one.
- **Attacking costs 6 movement, not all of it.** An army that attacked from a
  city was stuck there until next turn, and the player disliked it. Infantry can
  attack twice a turn and cavalry three times if they don't move: the player was
  happy for winners to chase down survivors, so nothing else limits it. Taking a
  city or fleeing still ends a move.
- **An army that's attacked may withdraw** (`COMBAT.withdrawTiles`, `withdrawal` in
  `systems/combat.ts`; the withdrawing proposal, #95/#96). Only the attacker chose whether
  a battle happened, and generals died young, mostly with their armies (a fallen
  general's median lifetime 8 turns). It falls back 3 tiles the way a rout flees, losing
  nothing, once until its owner's next turn (`Army.withdrew`, cleared with its movement).
  Not a garrison in its own city, nor a defence a garrison joins, nor besiegers
  (`holdsSiege`): at first besiegers could withdraw, which broke the siege, and the AI
  marched straight back and laid it again with supplies and works reset, every round. A
  garrison that sallied kept a siege from ever ending (the Britons laid siege to Eburacum
  about 50 times in one game, and 14–18 cities a game were besieged 10+ times by one
  faction). The attacker keeps its movement and may follow. When the AI attacks
  the player, its turn pauses on a Fight / Withdraw prompt (`GameState.pendingAttack`,
  the `answerAttack` action, the one action from a faction whose turn it isn't); the
  AI withdraws when its chance of holding is under 40% (`AI.withdrawBelow`). Rebels attack
  outside `applyAction`, so their attacks are always fought.
  - **Distance measured** (8 seeds, 100 turns, open / garrisoned, against master; the AI
    at 40%): withdrawals caught and fought the same round 41 / 45% at 2 tiles, 24 / 23%
    at 3, 21 / 20% at 4, 18 / 21% at 5. 3 was kept: 2 let most attackers catch up, and
    3–5 barely differ. At 3: battles 836 → 382 / 818 → 351 (most withdrawals replace a
    battle), armies destroyed outright 190 → 171 / 204 → 159, a fallen general's lifetime
    8 → 11 / 8 → 12 turns, generals risen −36% (they're earned in battle), regiments alive
    219 → 270 / 226 → 274; cities not with their first owner 35 → 36 / 33 → 37 and
    factions fallen 6 → 6 / 4 → 5, within the spread between seeds, so wars don't stall:
    garrisons can't withdraw. AI income moved within its seed ranges. No invalid orders
    or stuck turns. The simulation's passive player keeps only garrisons, so how often a
    player sees the prompt isn't measured. The AI's 40% wasn't swept.
  - **After besiegers lost the right to withdraw** (same runs): withdrawals 369 / 337 a
    game (about 900 before: most had been besiegers leaving and coming back), caught
    26 / 30%, battles 836 → 675 / 818 → 689, armies destroyed outright −12 / −13%, a
    fallen general's lifetime 8 → 10 / 8 → 11 turns, AI treasury +22 / +49%. Factions
    fallen 6 → 7 / 4 → 7: in the garrisoned games that's past master's spread (2–5), so
    wars end sooner there. Sieges laid and cities besieged 10+ times by one faction
    went back to master's level. The garrisoned `npm test` game, where the Britons had
    stayed in debt from turn 61 besieging Eburacum, passes again.
  - **An army that fled a lost battle can't withdraw either** until its owner's next
    turn (the rout sets `Army.withdrew`). Besiegers beaten by a sally lost the siege,
    so they could then withdraw from the winner's follow-up attack, and any beaten
    army could slip a second pursuer the same way. Measured as above (open /
    garrisoned): withdrawals 369 → 213 / 337 → 186 a game (many had been routed armies
    slipping away), battles 677 / 696 (master 836 / 818), armies destroyed outright
    −3 / −12% against master, factions fallen 7 / 6 (master 6 / 4, spread 3–7 / 2–5).
    "Caught the same round" now also counts routed armies caught, so it reads 70 / 77%.
    Later split into `Army.fled` (no withdrawal) and `Army.withdrew` (no withdrawal, and
    the movement cost below), and the compare tool counts the two apart again.
  - **Withdrawing costs movement on the army's next turn** (`COMBAT.withdrawMovement`, a
    quarter, applied in `refreshMovement`). A withdrawn army was no less of a threat: it
    fell back 3 tiles and on its own turn marched straight back and attacked (2 plains
    steps cost 4 of an infantryman's 12). With a quarter (3 for infantry, 4 for cavalry)
    it can't come back to attack across open ground, but it can still step away; on good
    roads it still can. Swept at 0, 0.25 and 0.5 (8 seeds, 100 turns, open / garrisoned,
    against no cost): the three barely differ, and all moved the totals within the spread
    between seeds. At 0.25: withdrawals 213 → 266 / 186 → 292 (armies caught short come
    under attack again and withdraw again), a quarter of withdrawals caught the same round,
    battles 677 → 735 / 696 → 691, armies destroyed outright unchanged, factions fallen
    7 → 5 / 6 → 5 (back inside master's spread), AI treasury +9 / +2%. Re-sieges stayed at
    master's level. 0.5 doesn't stop the come-back on plains (6 movement: 4 to return, 2 to
    attack); 0 freezes a chased army in place. `SAVE_VERSION` 4.
- **Beaten and withdrawing armies head home; cut off, they can't hide in the winner's land**
  (`fleeTile`). Play felt like chasing remnants: a rout or withdrawal ran to the tile
  farthest from the attacker, often deeper into the winner's land, where it lingered. Now
  it makes for its own city in reach, else the tile nearer its nearest own city (straight
  hex distance) that's farthest from the enemy; with no tile nearer home, it goes as far
  from the enemy as it can but never stops in the winner's territory, and with nowhere
  left it fights to the death (or can't withdraw). No new numbers.
- **Battered AI field armies go home to refill** (`AI.regroupBelow` 0.5, in `retreatAction`):
  under half their regiments' full strength, wherever they stand, they march to the nearest
  city with room, where retraining refills them; launches leave such regiments at home.
  Applied only outside the AI's own land at first, armies bounced at the border.
  Swept with A + B in place (8 seeds, 100 turns, open / garrisoned, against the code
  before this change):

  | | before | off | 0.4 | 0.5 | 0.6 |
  |---|---|---|---|---|---|
  | Battles against a remnant (< 1/4 of attackers) | 259 / 219 | 224 / 219 | 202 / 202 | 203 / 201 | 201 / 202 |
  | AI army-turns battered (< 1/2) in another's land | 124 / 182 | 100 / 123 | 58 / 105 | 50 / 79 | 39 / 76 |
  | Flights and withdrawals ending farther from home | 158 / 181 | 23 / 25 | 21 / 20 | 19 / 20 | 23 / 22 |
  | Battles | 645 / 558 | 576 / 573 | 581 / 537 | 557 / 525 | 561 / 547 |
  | Withdrawals | 192 / 211 | 151 / 154 | 118 / 113 | 112 / 105 | 94 / 99 |
  | Armies destroyed outright | 194 / 180 | 176 / 181 | 172 / 177 | 171 / 165 | 176 / 163 |
  | Fallen general's lifetime | 8 / 9 | 8 / 9 | 7 / 7 | 7 / 8 | 8 / 8 |
  | Factions fallen | 5 / 6 | 6 / 4 | 5 / 6 | 6 / 7 | 6 / 5 |
  | AI net income | 308 / 519 | 409 / 392 | 321 / 549 | 417 / 621 | 367 / 559 |

  0.5 was chosen: it ties 0.4 on remnant battles with fewer battered armies abroad; 0.6 left
  an AI faction in debt in one game. Fewer armies were destroyed outright (fewer chases), wars
  didn't stall, and AI turns got faster (44 s a game, was 79). The simulation's player is
  passive, so the player's own chases aren't measured.
- **The AI gathers straggling field armies** (`gatherAction`, after attacking, before
  retreating). It had no rule for it: field armies combined only by chance, and a lost joint
  battle left 2–3 stragglers side by side (each beaten army flees on its own) that marched
  on and were beaten one by one. Now a field army that can reach another of its own this
  turn, with room for both, moves onto it, the smaller onto the larger; besiegers stay put.
  No new numbers. 8 seeds, 100 turns, open / garrisoned:

  | | before both | regroup only | regroup + gather |
  |---|---|---|---|
  | AI field-army-turns with another of theirs within 2 | 81 / 121 | 28 / 73 | 21 / 42 |
  | AI field armies at the end | 19 / 22 | 18 / 15 | 11 / 12 |
  | Battles against a remnant | 259 / 219 | 203 / 201 | 194 / 205 |
  | AI army-turns battered in another's land | 124 / 182 | 50 / 79 | 33 / 77 |
  | Battles | 645 / 558 | 557 / 525 | 516 / 530 |
  | Withdrawals | 192 / 211 | 112 / 105 | 82 / 93 |
  | Factions fallen | 5 (3–6) / 6 (4–7) | 6 / 7 | 6 (3–7) / 6 (3–9) |
  | Cities not with first owner | 36 / 36 | 37 / 37 | 36 / 35 |
  | AI net income | 308 / 519 | 417 / 621 | 459 / 516 |
  | Fallen general's lifetime | 8 / 9 | 7 / 8 | 8 / 7 |

  No AI debt, invalid orders or stuck turns.
- **Marching into your own army to attack keeps that army in the fight.** The
  march merged them, and only the chosen regiments fought, so a relief army
  routed through a besieged city left its garrison out. Attacks now avoid a
  besieged city of your own when another tile will do, as a beaten army can't
  flee from inside one.
- **Besieged garrisons are shut in**: they can't move, march or lay siege,
  can only attack their besiegers (from their own walls), and only join
  battles against them. Letting them walk out left the city empty for free.
- **Besieged cities are sealed: no army marches in, its own side's included.**
  The player saw an army standing beside its besieged city walk in and merge.
  The AI did it about 6 times a game (8 seeds): relief forces walking in
  instead of fighting (46 of 54), and outmatched or battered armies retreating
  into the nearest city. Shut in, they could only sally. Sealing is the plain
  rule (the player's choice over an AI-only fix): relief must beat the
  besiegers from outside, as a siege means. Retreats and flight skip besieged
  cities (flight already did), and attacks no longer route through one.

- **Balance round 2: stances that hold under small changes (2026-12-12).** From the
  balance round 2 proposal, with choices 1a, 2a and 3a. The last retune left the stance
  picks on cliffs (a ×1.20 against ×1.21 cavalry armor flipped 19 battles), cavalry
  charging screened archers picked Skirmish, and the army guards judged one seed.
  - **Choices.** Cavalry charging shooters is a rule: 3 cavalry + 1 spearmen attacking
    3 archers + 1 spearmen pick Aggressive (a repo test now). A candidate scored against
    the worst of itself and 6 copies with every searched number nudged up to ±5%
    (pick-based checks: who each stance is for, the roster contract, matchup flips, the
    AI's picks). The army guards average 4 seeds, and the best army counts on its worst
    seed.
  - **The search.** Fresh battles from master (16 games, 1,968 contested), the same unit
    stats and formation numbers as the last retune (prices, sizes, upkeep and morale
    fixed), a few ranges widened where today's numbers sat on an edge. 6,000 random
    tables plus today's and the 6 last finalists, a rescore, a refine, 4-seed guards on the
    top 60, a guarded refine, then whole games for the 6 best over 24 seeds. The pick,
    c1, was the only finalist under every guard; it was rounded to plain numbers (unit
    stats to 0.5, shields and armor-piercing to 0.01, formations to 0.01) and measured
    again.
  - **Measured**, today → shipped (stance measures on the final battle sets; whole games
    24 seeds × 100 turns, normal / `--garrison`):

    | Measure | Today | Shipped | Target |
    |---|---|---|---|
    | Who-checks (cavalry, spearmen, archers) | 2 of 3 | 3 of 3 | 3 |
    | Nudged copies (±5%) breaking a check | at ±1% | 3 of 30 | none |
    | Spread of line units' worth, 800 / 1,500 gold (4 seeds) | ×1.19 / ×1.15 | ×1.15 / ×1.12 | ≤ ×1.15 |
    | Best army found, full / 800 / 1,500 (average; worst seed) | 78/72/75 (84/75/80) | 82/75/73 (84/78/78) | ≤ 80 worst |
    | Militia worth at 1,500 gold | 0.36 | 0.28 | ≤ 0.37 |
    | AI attacks Steady / Aggressive / Skirmish, whole games | 31/55/15 / 26/60/14% | 51/34/17 / 52/33/15% | 10–70 each |
    | Swing, all armies (attack/defence) and line armies, final sets | 17/21, 35/39 | 14/17, 32/34 | not lower |
    | Cities not with first owner | 40 / 39 | 40 / 40 | ±20% |
    | Factions fallen | 9 / 9 | 9 / 8 | |
    | AI cavalry / spearmen / swordsmen, % of regiments | 2/12/27 / 3/14/28 | 3/15/25 / 4/15/22 | |
    | AI ms per action | 226 / 225 | 222 / 215 | ≤ +25% |

    Not met: the full-stack best army on its worst seed (84%, as today: that figure
    jumps a few points with changes under 1%, so the search's 80% became 85% at two
    decimals), stance picks still flip in 3 of 30 nudged copies (cavalry against
    archers twice, cavalry beating archers once), and swing fell 2–4 points as the
    search pulled line-army swing into its 20–35 band. Eight numbers ended on the edge
    of their range (Aggressive swordsmen's armor and armor-piercing, cavalry's charge
    and its Aggressive charge, skirmishers' attack, militia's armor, swordsmen's attack,
    Aggressive archers' missiles). No invalid AI orders, stuck turns or debt beyond a
    dip at a game's end (master's too).
  - **Side effect.** Militia armor is now 8, under `COMBAT.piercingArmor` 10 ("the
    lightest armor"): piercing strikes a lighter target at its own armor, so it is a
    plain blow against militia, as before.

## Sieges

- Clicking an enemy city lays siege and opens the siege screen (Continue /
  Storm / Withdraw). An empty city in sight is simply taken.
- **Supplies are a countdown to surrender**, not starvation: 3/4/5 turns by
  city level, +1 for capitals. Attrition (garrison −5%, people −1% a turn) and
  the countdown both start on the first full turn, not the turn the siege is
  laid: the player's call, so a city showing 3 turns holds out for 3 full turns.
  Being shut in, with no gold, growth or training, still starts at once. When
  supplies run out the city surrenders and its garrison is destroyed. The old "starve then lose 25% a turn" model felt too abrupt.
- **A faction that falls ends its sieges.** Sieges are checked at the end of
  the besieger's turn, and a fallen faction has none, so a city it was
  besieging stayed shut in for ever, with no one outside to sally against: no
  gold, no training, while its armies still drew upkeep. Found when the Rome
  split put a test game's Thrace in debt (its last city, Porolissum, besieged
  by a Dacia that had fallen 30 turns before). `tests/invariants.ts` now
  checks that no city is besieged by a fallen faction.
- **A besieger marches in the moment the garrison dies**, whoever's turn it is,
  with no choice offered: there's no reason to stay outside. The empty city used
  to wait for the besieger's next turn, and another faction could walk in and
  take it. A faction can therefore lose its last city on its own turn.
- **A beaten siege ends at once, and an ended siege refills the city.**
  The siege used to be checked only at the end of the besieger's turn, and
  only for an army next to the city: a storm lost on the city's last turn
  of supplies still ended in surrender and the garrison's destruction, and a
  new siege picked up the old one's supplies (cities restocked one turn a
  turn). Now losing a battle at or next to the city breaks the siege
  (`breakSieges`), and a lifted, broken or captured city's supplies are
  refilled at once. The player reported both as bugs. Knock-on, accepted:
  the AI lays sieges whatever the garrison's strength, and
  garrisons sallying out and winning used to cost a siege nothing (the
  besieger walked back before its turn ended). Now they break it and the
  city restocks, so AI sieges almost never end in surrender (1 of 448 in 8
  test games, against 64 of 202 before): cities taken 210 (was 304),
  factions fallen 11 (was 15). The player chose to leave it: storming, not
  starving a city out, should be the main way to take one. Making the AI
  besiege only when it could survive a sally was tried and didn't help
  (243–265 cities taken, 5–6 factions fallen).
- **Siege works at 1 point per 1,000 soldiers a turn** (was 500): every walled city
  fell to a storm on the first turn it could, so a siege left no time to relieve the
  city or sally. A full stack (1,400–2,200 soldiers) now needs 1 turn for a palisade,
  1–2 for stone walls and 2 for great walls; a half stack 2, 3 and 4. A slower rate
  would make small armies outlast the city's supplies, turning starvation into the main
  way to take a city, against the earlier choice. A "no storm before the siege's second
  turn" rule was offered and not taken.
  - **Measured** (8 seeds, 100 turns, open / garrisoned, all three changes together):
    siege turns before a storm 2 / 2 (were 1 / 1.3), walled storms 4 / 3 a game (6 / 4),
    sieges walked away from 3 / 3 (2 / 1), surrenders 1 / 2 (1 / 0). Alone, 1/1000 left
    cities changing hands and factions fallen unchanged; 1/1500 cut walled storms to 1–2
    a game for no gain.
- **The AI defends its cities**: raises war taxes, trains a relief force in
  the nearest free city, marches every field army there, attacks besiegers at
  even odds, and its garrison sallies at even odds, at 0.6 when two turns
  from surrender, and at any odds on its last turn ("last stand").

- **AI priorities**, one action at a time from a fresh look at the game:
  merge damaged regiments; attack at good odds (10% stronger, counting joined
  armies; garrisons only with regiments they can spare unless besieged);
  gather field armies that can reach each other; retreat field armies from stronger enemies (and battered ones home to refill); launch surplus regiments from
  the muster city (nearest the target) once they'd survive a sally; advance
  on the target and besiege it; defend (replenish and size garrisons to
  nearby enemy field armies); build; train field regiments that counter the
  target's defenders, keeping upkeep under 75% of income. The target is the
  enemy city cheapest to take (fewest defenders, short distance), reachable
  over land and not besieged by someone else.

- **The AI commits to a siege.** It never laid one: its target was the
  enemy city that looked cheapest, and the garrison it saw on arrival
  (hidden by fog until then) made another city look cheaper, so its armies
  walked off the turn they arrived (0 sieges in a 100-turn game). Now a city
  it's besieging, or one its field armies stand next to, stays its target.
  In 8 test games: 60+ sieges a game, factions fallen 36 (was 13), cities
  taken 250 (was 197), level-3 cities 27 (was 2: with less dithering the AI
  spends more on growth), AI income 558 a turn (was 345). `npm test` runs
  in about 45 s instead of 100, with armies no longer marching back and forth.
- **Walled cities need siege works before a storm.** The player didn't like a
  big army walking up and storming on arrival. A garrisoned walled city can only
  be stormed by its besieger, with as many whole points of works as its wall
  level. Soldiers next to the city build 1 point per 500 a turn (horsemen half),
  up to 5, and each whole point takes 20% off the walls' bonus, so there's a
  reason to wait past the minimum. The cost is time only, and all works are lost
  when the siege ends, so sallies and relief forces matter more. Unwalled and
  empty cities can still be taken at once, so early wars keep moving. The rule
  sits in `attackableFrom`, which the AI and the player both go through, so the
  AI needed no new code. Over 8 seeds, against the AI change below, without /
  with `--garrison`: cities not with their first owner 23 to 24 / 23 to 23,
  factions fallen 2 to 3 / 2 to 3, level-3 cities 11 to 12 / 10 to 12, income +3%
  / +2%. Sieges of walled cities halved (55 to 27 / 52 to 22); why wasn't
  measured. Walled storms are rare, which keeps their numbers thin (3 to 1 / 4 to
  1 a game): 1.0-1.3 siege turns first and 1.4 works at the storm, short of the
  2-3 turns hoped for. Walled sieges walked away from: 1 a game.
- **AI armies now gather where they can train real troops.** Field regiments
  could only be trained in the city nearest the target, usually a small border
  town: under 2,000 people that blocked field training on about 20% of AI turns,
  while income quadrupled and regiments per city stayed flat. Only that city
  launched armies too, so regiments left behind when the target changed never
  left. Now the muster is the nearest city with a unit building and the people
  to train (or the nearest, if none has both), any city with 3 to spare launches,
  and while upkeep is under 15% of income a field regiment comes before buildings
  other than government (`AI.armyUpkeepShare`). Mustering in the nearest big city
  of any kind was tried and rejected: it turned big cities' people into militia
  (66% of regiments) and cost 33% of AI income. A share of 0.35 cut income 70%,
  put factions in debt and fell 6 factions a game; 0.2 made 4. Measured over 8
  seeds, master to now: soldiers +9%, regiments +12%, militia 53% to 39% of
  regiments, cities not with their first owner 21 to 23, factions fallen 2 to 2,
  net income -29% (upkeep 11% to 16% of income, and more war), level-3 cities 15
  to 11 (one more than the 3 we meant to allow), watchtowers 13 to 24 (they stay
  ahead of the army, and got more gold). Regiments remained 98% basic tier.
- **The AI gangs up on the leader** (`targetWeight` 0.5 for the leader in
  `data/difficulty.ts`, once `AI.leaderTargetWeight`;
  `AI.leaderCities` 6; the AI half of the late-game pressure proposal).
  The playtest found games decided early: the AI took the cheapest city
  whoever owned it, and only 5–8% of its attacks and sieges hit the faction
  with the most cities. Now a city of the leader (strictly the most cities,
  6+) scores half its cost in `chooseTarget`; committed targets still come
  first. The proposal's leader was "3+ key cities", but no faction held more
  than 2 in any run, so it would never fire.
  - **Measured in normal games** (8 seeds, open / garrisoned, the leader always
    an AI): attacks on the faction with most cities 7 / 6% → 9 / 8% at ×0.5
    (and at ×0.75 and ×0.25), the largest faction at the end 12 / 14 → 13 / 12
    cities, within the spread between seeds; cities changing hands and factions
    fallen within the spread, no debt. Most factions can't reach a far-off
    leader, so in AI-only games the rule barely shows.
  - **Measured with a runaway player** (`compare --runaway`: the AI plays Rome
    from full 10-regiment armies and 3× gold, a stand-in for a strong human; the
    simulation's passive player can never lead), 8 seeds:

    | | No rule | ×0.5 (chosen) | ×0.25 |
    |---|---|---|---|
    | AI attacks and sieges on the player | 14% | 24% | 21% |
    | Largest faction's cities, turn 30 / end | 16 / 19 | 12 / 13 | 13 / 13 |
    | Its lead over the second, end | 7 | 3 | 3 |
    | Games won early | at least half (median turn 53) | under half | under half |

    Without it a runaway player wins outright in at least half the games; at
    ×0.5 it stays on top (95 of 100 rounds as leader) but is held to about 13
    cities. ×0.25 did no better. With upkeep ×1.5 merged in, the conquest balance
    test read exterminating best for 26% of cities after 100 turns (limit 25%); the
    player finds those limits arbitrary, so both are now "under half": exterminating
    mustn't become the usual choice. The player wanted pressure that makes an army
    worth paying for (see upkeep): this is it, aimed at whoever is ahead.
- **AI garrisons don't march out to look; the AI keeps two scouts** (`AI.baseScouts`
  1 → 2). The playtest found the AI never a threat mid-game. Launching at 6
  regiments, at launch margin 2.0, or weighing a tile as 20 or 10 soldiers instead
  of 40 changed nothing (launching at 6 made it more passive), so we probed where
  its regiments go (8 seeds, open / garrisoned / runaway): 88% sit in garrisons, a
  city can spare the 4 a launch needs in only 7% of rounds, and the trickle came
  from looking. A garrison marched its 1-3 spare regiments up to any enemy city it
  couldn't see, about 350 times a game (twice as often as real launches); 76% of
  those groups then besieged with 1-3 regiments, and since a siege is a committed
  target, they decided where the AI went to war. Now only field armies march up
  to look (the player's rule: look with scouts, or come with an army), and spare
  regiments stay home until they make up a launch. Two base scouts, since scouts
  now do the looking; a scout per 3 cities as well, and `distanceWeight` 20, were
  tried on top and changed nothing measurable.

  | Open / garrisoned / runaway | Before | Garrisons don't look | ...and 2 scouts (chosen) |
  |---|---|---|---|
  | Departures of 1-3 regiments from cities, a game | 181 / 175 / 162 | 38 / 35 / 32 | 40 / 31 / 28 |
  | Launches of 4+, a game | 80 / 81 / 84 | 108 / 110 / 84 | 107 / 104 / 91 |
  | Regiments per AI field army, median | 2.5 / 3 / 3 | 4 / 4 / 4 | 4 / 4 / 4 |
  | AI attacks and sieges on the player, % | 1 / 5 / 27 | 1 / 6 / 35 | 2 / 6 / 32 |
  | Battles | 471 / 433 / 451 | 287 / 259 / 261 | 271 / 259 / 268 |
  | Cities not with first owner, turn 30 | 18 / 17 / 22 | 23 / 20 / 20 | 23 / 20 / 20 |
  | Cities not with first owner, end | 37 / 35 / 34 | 33 / 35 / 30 | 34 / 34 / 29 |
  | Factions fallen | 6 / 5 / 5 | 5 / 4 / 3 | 6 / 3 / 3 |
  | AI armies battered in others' land, army-turns | 43 / 51 / 47 | 23 / 25 / 28 | 17 / 19 / 26 |
  | Scouts | 16 / 17 / 14 | 16 / 15 / 14 | 25 / 25 / 22 |

  No invalid orders, stuck turns or debt. Fewer, bigger fights: the little ones are
  gone, fewer armies die abroad, and the AI ends with about 10% more soldiers. Still
  90% of AI regiments are garrison, so it rarely builds more than one campaign army:
  what each city keeps at home is the next limit on pressure.
- **Every faction starts with a scout** (`STARTING_SCOUTS` 1, in its capital). With
  garrisons no longer marching out to look, the AI needs eyes from turn 1, before it
  has a Market to train scouts. Over 8 seeds against the change above, open /
  garrisoned: AI treasury at turn 10 129 → 108 / 129 → 108 (the scout's upkeep),
  battles 271 → 251 / 259 → 238, cities not with first owner at the end 34 / 34
  both, factions fallen 6 → 4 / 3 → 3, AI income -4% / -8%, all within the spread
  between seeds; no invalid orders, stuck turns or debt. With a runaway player it
  won before the last turn in at least half the games (median turn 31), where before
  it won in under half, so battles there fell 268 → 96: a strong player who sees
  from turn 1 snowballs sooner.
- **Spare regiments march to the muster city; inland cities keep 1 regiment**
  (`AI.interiorGarrison` 1). Still 90% of AI regiments sat in cities. Not for order:
  over 8 seeds (open / garrisoned / runaway alike), garrison regiments were 61% the
  flat minimum (2 a city, 3 in the capital), 21% stranded (1-3 beyond a city's need,
  outside the muster city, too few to launch), 10-11% a field army being raised at
  the muster city, 7% against enemy armies near and 0.2% for order: soldiers for
  order are needed only below 30, which takes a fresh conquest. Half of AI
  city-rounds were in cities with no foreign city within 6 tiles, holding 3.0
  regiments. Over half the stranded regiments came from the muster city moving
  (16% of rounds; the target moves in 31%). Now spare regiments too few to launch
  march to the muster city, hopping only between our own cities they reach in a
  turn (a small group in the open is a field army, which marches at the target),
  and a city with no foreign city within `AI.threatRadius` keeps 1 regiment
  (capitals keep 3; never 0, since an empty city hires at once). Each alone did
  little: marching had few spares to move, and with thinner garrisons alone the
  freed regiments just stayed (stranded 22% to 30%). An inland capital at 2 added
  nothing clear.

  | Open / garrisoned / runaway | Before | Spares march | Inland 1 | Both (chosen) |
  |---|---|---|---|---|
  | AI regiments in the field, % | 9 / 11 / 10 | 11 / 13 / 11 | 13 / 14 / 13 | 14 / 17 / 15 |
  | Garrison regiments per city | 3.5 | 3.2 | 3.1 | 2.8 |
  | Player's cities at the end, garrisoned / runaway | 3 / 13 | 1 / 12 | 1 / 14 | 0 / 2 |
  | Battles | 251 / 238 / 96 | 242 / 233 / 239 | 281 / 249 / 206 | 318 / 282 / 296 |
  | Cities not with first owner, end | 34 / 34 / 26 | 38 / 37 / 31 | 37 / 37 / 33 | 40 / 39 / 36 |
  | Factions fallen | 4 / 3 / 4 | 6 / 6 / 4 | 6 / 4 / 6 | 8 / 8 / 7 |
  | Largest faction's cities, end | 11 / 12 / 14 | 14 / 13 / 13 | 12 / 12 / 16 | 15 / 16 / 16 |
  | AI net income | 471 / 398 / 94 | 527 / 452 / 356 | 501 / 400 / 285 | 494 / 467 / 336 |

  No revolts or Unrest, low taxes in 1% of city-turns, rebels unchanged, no debt,
  invalid orders or stuck turns. The runaway player no longer wins early in most
  games, and usually collapses (its median end is 2 cities, range 0-16). AI soldiers
  fall about 20% (more fighting), and the map consolidates faster: more factions
  fall and the biggest ends bigger. A quarter of garrison regiments are still
  stranded, in cities too far from the muster city to hop.
  - **An AI in debt with upkeep above income disbands** its costliest regiment, one
    at a time, those beyond its cities' needs first (never a general, not while
    relieving a besieged city). With this change the `npm test` game's Thrace, down
    to one city, hired a mercenary while besieged and then stayed in debt from turn
    30: raising taxes was all the AI could do, and nothing cut upkeep. It now
    disbands the mercenary and is out of debt in 3 turns.
- **Spare regiments march to the muster city across open ground.** Hopping only
  between our own cities left a quarter of garrison regiments stranded (20% of all
  AI regiments), in cities too far from the muster city to hop. Now a spare group
  takes the shortest way there, and any field army under `AI.minLaunchRegiments`
  (spares on the way, or what's left of a beaten army) regroups in the muster city
  instead of marching at the target, and doesn't march up to look at a city it
  can't see. A siege it holds, it keeps. Measured with 8 seeds; the turn-100 rows
  played with only the last-standing win, since with key cities on an AI faction
  now wins in most games, around turn 60-80 (on master no one holds more than 3):

  | Open / garrisoned / runaway | Before | Open ground (chosen) | + 2 watchtowers a border city | + `armyUpkeepShare` 0.2 / 0.25 / 0.3 |
  |---|---|---|---|---|
  | AI regiments in the field, % | 15 / 17 / 15 | 31 / 32 / 31 | 31 / 32 / 33 | 31-33 each |
  | Stranded garrison regiments, % | 20 / 18 / 20 | 3 / 3 / 3 | 3 / 3 / 3 | 3 |
  | Regiments lost in groups under 4, a game | 51 / 43 / 47 | 23 / 18 / 19 | 22 / 23 / 22 | 16-30 |
  | AI field armies | 9 / 10 / 9 | 14 / 13 / 13 | 15 / 14 / 14 | 13-15 |
  | AI net income | 513 / 543 / 490 | 769 / 560 / 452 | 522 / 710 / 443 | 399-698 |
  | Level-3 cities | 33 / 32 / 32 | 30 / 28 / 30 | 28 / 26 / 29 | 28-31 |
  | Factions fallen | 8 / 8 / 7 | 10 / 9 / 8 | 10 / 10 / 9 | 8-10 |
  | Largest faction's cities, end | 15 / 16 / 16 | 17 / 18 / 19 | 21 / 20 / 18 | 16-21 |
  | Most key cities held by one faction | 3 / 2 / 2 | 4 / 4 / 4 | 4 / 4 / 3 | 3-4 |

  Spares reach the muster city in a median of 1 round and few are caught on the way
  (on master the small groups lost were mostly beaten remnants), so more watchtowers
  for safe passage bought nothing but towers. A bigger army budget changed nothing
  measurable either: with 500 gold in hand also required, the share rarely binds.
  Both rejected. No revolts, Unrest, debt, invalid orders or stuck turns.
- **The AI occupies.** The three fates are balanced for gold, each winning over its
  own horizon, but occupy was out of the AI's reach by rule and it exterminated under
  300 gold, so it razed most of what it took. Allowing for how long cities are really
  held (443 captures: 24% lost within 10 turns, 37% within 25, 46% within 50), occupying
  was best for 239 of 440 cities, enslaving 198, exterminating 3. Now it exterminates
  under 100 gold, enslaves a city with enemy armies near (the gold and people are safe
  if it's retaken) and otherwise occupies. Per game: 34 occupied, 12 enslaved, 2
  exterminated (one report game before: 0 / 18 / 23). Over 8 seeds, against the launch
  change below, without / with `--garrison`: cities not with their first owner 21 to
  24 / 19 to 24, net income 370 to 351 / 360 to 404, level-1 cities 18 to 10, level-3
  cities 17 to 18 / 15 to 16, factions fallen 2 to 2 / 1 to 2.
- **The AI launches at 4 regiments, and attacks and launches at closer odds.**
  `minLaunchRegiments` 3 to 4, `attackMargin` 1.2 to 1.1, `launchMargin` 1.4 to 1.25.
  The margins alone did little (close battles 31% to 35%, attackers still winning 93%:
  a stronger side rarely loses, whatever margin it picks its fights at). The bigger
  launch did most of the rest: armies wait to be worth sending, so fewer die piecemeal.
  Over 8 seeds with the experience change below, without / with `--garrison`: net income
  295 to 370 / 274 to 360, soldiers +16% / +15%, level-3 cities 11 to 17 / 10 to 15,
  battles 439 to 290 / 402 to 280, cities not with their first owner 24 to 21 / 21 to 19,
  factions fallen 3 to 2 / 2 to 1. Wars are slower, which the player should judge.
- **The AI stops choosing militia where it has a unit building, and values tier.**
  After turn 25, about 68 militia regiments a game came from cities with a unit
  building, since big regiments looked strongest, and in the last 25 turns only 8 of
  113 regiments trained were advanced. Now those cities choose among line units,
  judged at their best tier (militia stay the fallback in an emergency), and each
  unit-building level counts as 4 tiles nearer when choosing a muster
  (`AI.musterTilesPerTier`). The army also only goes ahead of buildings with 500 gold
  in hand (`AI.armyFirstGold`), so it takes the surplus. Over 8 seeds, with the tower
  and scout prices above, without / with `--garrison`: militia 39% to 24% / 41% to
  26% of regiments, basic tier 97% to 85% / 96% to 89%, net income 268 to 301 / 311 to
  320, soldiers -10% / -2%, watchtowers 23 to 17 / 25 to 17, factions fallen 3 to 2 /
  3 to 2, level-3 cities 12 to 12 / 12 to 10. Old regiments still never upgrade
  (on purpose: see "Retraining never raises a regiment's tier").
- **An army can't stage an attack from inside one of its own besieged
  cities** (except on the besiegers): marching in shuts it in. This was
  allowed by mistake and only showed once the AI laid sieges.

## Armies and recruitment

- **Disbanding: soldiers go home to the city whose land they stand in.** A trained
  regiment cost upkeep until it died, so a faction that lost cities but kept its armies
  couldn't cut its costs (more common since withdrawing keeps beaten armies alive).
  Training takes a person per soldier; disbanding gives them back, so in peace it also
  turns an army into people who grow and pay taxes. Only in your own territory (soldiers
  shouldn't vanish into foreign land, and an army needn't march into a city first), into
  the city that claims the tile (already on every claimed tile, and plain on the map),
  whole regiments, mercenaries too. No refund: gold back would make training and
  disbanding a way to store gold. Not in a besieged city (shut in, people too), never a
  general's bodyguard. All the soldiers come back even past what the city can feed: it
  shrinks back as it already does. A dismissed scout at home adds its one person, the
  same rule. The AI doesn't disband (the proposal had it disband to stay out of debt; left out
  at the player's choice).
  - **Later: Disband is on the unit's own details, not in the bottom bar** (the player's
    call), so it's one regiment at a time, seen in full before it goes.

- **Mercenaries: gold into regiments at once, hired in the land.** A city trains one
  regiment a turn and each soldier costs a person, so gold couldn't become an army quickly
  (the old backlog item "late-game spending"). Mercenaries are the other way to spend,
  leaving the queue and its one-a-turn rule alone. They're hired out in the territories,
  not in cities: every city's territory holds 440 soldiers for hire (two regiments of
  militia, three of cavalry), whoever owns it, refilling 40 a round. An army standing
  anywhere in a territory (or an empty city of its owner) hires from it, so a campaign can
  be reinforced far from home, and repeated hiring drains a territory instead of being
  capped per turn. Only basic regiments, of any unit, buildings or not (unit buildings
  stay the only way to better tiers). They take no people, cost ×2 gold and ×2 upkeep,
  can't move on the turn they're hired (so gold can't buy a surprise attack), merge only
  with mercenaries, and are never retrained in a city: an army tops them up from the
  territory it stands in, at the hire price, which drains the same supply. No desertion:
  debt only stops new hires, as it stops training (a first version had the dearest
  mercenary regiment desert each turn in debt; the player didn't want it). The AI hires
  for a relief force or an empty or threatened garrison that training can't meet, from
  the city's own territory, and tops up mercenary regiments at half strength or less,
  keeping 100 gold back. Over 8 seeds × 100 turns (without / with `--garrison`): 35 / 32
  hires a game, about 1,900 / 2,000 soldiers topped up, 17 / 19 still serving at the end,
  no AI debt; AI net income −11% / −11% and treasuries −11% / −3% (their upkeep and
  top-ups), AI soldiers +8% / +1%, cities taken +4% / 0%, battles +3% / +3%, city levels
  unchanged. Levers within noise.
  - **Later: hired mercenaries march on with the army they join.** Hired with no
    movement, they made the army's own moves odd: the default selection left them
    behind, and a march order waited a turn. Now a hire takes the movement left of the
    army's freshest regiment (no more than its own unit's) and its pin. This drops the
    "no surprise attack" rule above: gold can now reinforce an army just before it
    attacks. Hired into an empty city there's no army to keep pace with, so they still
    wait a turn.

- **Mercenaries by land, one unit at each tier (2026-12-24).** Every territory offered the
  same five basic units, so where an army stood never mattered to what it could hire. Now
  each city is in one of seven lands (`data/lands.ts`), which offers three units: one basic,
  one advanced, one elite, the elite being what the land is famous for. This replaces "only
  basic regiments" above.
  - *Tiers are the user's idea.* The first design kept hired troops basic, so gold couldn't
    skip the buildings. The price does that job instead: double the training price of the
    same tier, so an elite costs 1,344 to 1,815 gold and 35 to 43 a turn.
  - *Gold buys no stronger opening.* One elite takes most of the 2,000 starting gold. Rome's
    starting army storms Tarentum 89% of the time with elite Tarentine horse (1,815 gold)
    or two basic swordsmen (1,512, the old rules), and 94% with two basic cavalry (1,728,
    the old rules). Elites save room in the stack, not gold.
  - *The land is a tag on each city in the scenario*, not its first owner's culture, which
    would put Tarentum's horsemen in the wrong place. It stays when the city falls: it's
    the land's people, unlike a roster, which follows the owner.
  - *Top-ups work in any land*, at the regiment's own tier's price: needing the land it came
    from would be one more thing to track. Supply is unchanged (440, refilling 40).
  - *A name that a roster has* gets "Mercenary" in front (the user's pick).
  - *Measured*, 8 seeds x 150 turns, open and garrisoned (16 games a column), means:

    | | Same everywhere | By land |
    |---|---|---|
    | Regiments the AIs hire | 84 | 97 |
    | Of them swordsmen / cavalry / spearmen | 40 / 14 / 19% | 33 / 22 / 27% |
    | Of them skirmishers / archers | 19 / 8% | 16 / 2% |
    | Of them basic / advanced / elite | 100 / 0 / 0% | 75 / 15 / 10% |
    | Gold spent on them, top-ups too | 76,000 | 108,000 |
    | AI gold unspent at the end | 191,000 | 134,000 |
    | Factions fallen by turn 100 / 150 | 8.7 / 11.3 | 8.6 / 11.0 |
    | Biggest AI's cities at the end | 32 | 29 |

    The AI hires only for emergencies (relief, an empty or threatened city), about 3 by turn
    50 and no elite before then. It takes the unit it wants if the land has it, else the
    land's basic one, so three quarters stay basic. Cities held by each culture, factions
    fallen and the biggest AI stay within the spread between seeds, and so does the drop
    in unspent gold (57,000, give or take 48,000).

- **Archers and cavalry cost 240 a regiment, ports 150 / 250 / 450.** Measured in
  simulated battles, joining an army of 2 spearmen and 2 militia, archers added what
  spearmen add for 1.8 times the gold, and cavalry 71% of it for twice the gold, which
  speed and sight didn't seem to justify. So gold per soldier went from 1 / 2 / 3 to
  1 / 1.5 / 2, with upkeep cut to match. A second port level took 87 turns to pay back.
  Mines pay back fastest (15 turns) and the player chose to leave them: they don't have
  to be level with other buildings. Over 8 seeds, without `--garrison`: archers 36 to
  49 regiments, cavalry 10 to 14, basic tier 85% to 81%, port levels 24 to 45, AI gross
  income at turn 100 +6%, peacetime gold by turn 100 +2.5%, but median net income per
  faction -2% (-14% with `--garrison`, a wide range) and treasuries -10%, as the AI
  spends what it saves on more army: battles +6% / +11%.
- **Regiment sizes differ by unit** (spearmen 200, archers 160, cavalry 120)
  at the same gold per soldier as before (1/2/3), so the balance between
  units holds. Keeping regiment prices at 100/200/300 was rejected: it would
  have made spearmen twice as good per gold.
- **Culture rosters: each culture trains its own tiers of the six units (2026-12-23).**
  The user's design: the same units for everyone under each culture's names, and a
  culture may have only the higher tiers of one (which rewards the late game) or only the
  basic (the early game). `ROSTERS` in `data/cultures.ts`. No stats or prices change, so
  the unit balance rounds stand.
  - *Without recruitment pools.* The first design also gave each culture plenty of some
    units and few of others; pools were parked, so tiers alone carry the difference.
  - *Militia are the same for all*, by name too (the user's call).
  - *Mercenaries have names and figures of their own* (the user's call), first one set for
    every land and employer; now by land (see Mercenaries by land).
  - *Every building level offered trains something new*, so nobody pays for one that does
    nothing. Stables hold only cavalry, so every culture has basic cavalry, and cultures
    differ in how far theirs go.
  - *The owner's roster, not the founder's*, looked up from the owner, so nothing is
    stored per city. Starting armies are unchanged, though some can't be retrained.
  - *Measured*, 8 seeds × 150 turns, open and garrisoned (16 games a column), mean cities
    held at the end. One game's spread is wide: a mean is good to about ±2, or ±3.5 for
    the Hellenistic and Thracian factions.

    | Culture | Same for all | First rosters | Now |
    |---|---|---|---|
    | Roman (the Samnites: Rome doesn't play) | 3.2 | 1.2 | 6.8 |
    | Hellenistic | 16.3 | 13.1 | 16.4 |
    | Punic | 8.6 | 14.6 | 9.9 |
    | Celtic | 13.4 | 13.5 | 11.7 |
    | Thracian | 15.2 | 14.4 | 11.9 |

    The first rosters had no basic swordsmen for the Hellenistic kingdoms (45% of what they
    trained was spearmen, good only against horse) and no basic archers for Rome; Punic
    factions had basic swordsmen as well as the best horse. Factions fallen, cities
    changing hands and battles stay within the spread between seeds.
  - *Rejected:* taking elite cavalry from the Punic factions and giving them elite spearmen.
    It balanced about as well, but their horse fell from 31% of what they train to 16%,
    the same as with no rosters.
  - *Watch:* Egypt is alive at turn 50 in 7 games of 16, from 13.

- **Starting cities differ: some built up, some bare (2026-12-23).** The user's idea.
  Militia were 97% of what the AI trained in the first 25 turns, not because it liked
  them: in 97% of those orders the city had no unit building, and at turn 25 fewer than
  one city in ten had one. Recruitment pools were built to limit militia and parked:
  they treated the symptom. Now each city's people and buildings are written out by hand
  in `romanWorld.ts`, worth 1,140 to 1,335 gold a faction (twice that since building costs doubled), so small factions are
  better developed per city. No new rule. 8 seeds × 150 turns, open / garrisoned, medians:

  | | Bare cities | Now |
  |---|---|---|
  | Cities with a unit building, turn 25 | 6 / 10% | 70 / 70% |
  | Militia, % of regiments trained, turns 1–25 | 97 / 95 | 30 / 29 |
  | Militia, % of AI soldiers, turn 50 | 76 / 75 | 32 / 34 |
  | ...turn 100 | 52 / 48 | 17 / 20 |
  | Cavalry, archers and skirmishers, % of regiments trained | 7 / 8 | 26 / 27 |
  | Cities taken by turn 25 | 22 / 20 | 14 / 12 |
  | Factions fallen by turn 150 | 10 / 10 | 10 / 10 |
  | Median AI treasury, end | 4.9k / 33k | 61k / 56k |

  - *Costs:* a slower opening, and more idle AI gold late. A richer layout (level-2
    towns, 1,000+ gold more a faction) cut militia further but left 185k / 205k idle.
  - *The Seleucids* fell first in the first layout (alive at turn 50 in 7 of 16 games):
    six cities spread thin beside a strong Egypt. Soldiers in Damascus and walls at
    Sidon, and a bare Cyrene, brought them to 9 and Egypt from 16 to 13.
  - *More military, less economy (2026-12-24).* Doubling prices put militia back up (32 to
    38% of AI soldiers at turn 50). Cheaper level-1 military buildings were one answer; the
    player chose to change what stands at the start instead. Every faction got one more city
    with a unit building, or a second one in Iazyges (35 to 50 cities of 57 have one), for
    Fields, Markets, Tracks, a Jetty or a Quarry, worth 2,290 to 2,590 gold a faction at the
    doubled prices. No city starts with Tracks now. 16 games each (8 seeds, open and
    garrisoned, 150 turns), with squalor costing people, medians:

    | | Before | One more each | Nearly every city |
    |---|---|---|---|
    | Militia, % of regiments trained, turns 1–25 | 42 | **36** | 34 |
    | Militia, % of AI soldiers, turn 50 / 100 | 37 / 21 | **33 / 18** | 31 / 13 |
    | All AIs' income, turn 25 | 4,009 | **3,865** | 3,738 |
    | AI treasury, turn 150 | 18,981 | **4,094** | 10,344 |
    | Attacks | 333 | **368** | 350 |
    | Samnites / Seleucids alive at turn 50, games of 16 | 16 / 14 | **15 / 15** | 10 / 10 |

    A unit building in nearly every city (56 of 57) was rejected: two factions often fell
    early, and cities lost their contrast. *Watch:* the Samnites end with 2 cities on
    average, from 7.5.
  - Tests of rules use `tests/bareWorld.ts`, so tuning a city never breaks them.

- **Militia and the Barracks.** Level-1 cities train only militia: 220 to a
  regiment at 0.5 gold and 0.01 upkeep per soldier, poor fighters that every
  other type beats soldier for soldier. So they're the cheapest
  strength in gold and the dearest in people. A Barracks (level-2 city)
  unlocks spearmen, level 2 archers, level 3 (level-3 city) cavalry. No city
  starts with one, capitals included: building it is the player's choice
  (starting capitals with one was tried and rejected; replaced on 2026-12-23, see
  "Starting cities differ"). Spearmen went from 200 to 180 so militia stay a real step
  down (220 militia lose to 180 spearmen: 220 vs 270); a first proposal of
  300 militia was judged too many. A regiment of militia still beats one of
  cavalry (220 vs 180). Retraining needed no Barracks then (see below). Training and
  retraining costs round up to whole gold, since militia cost half a gold.
  In full games wars move faster (34 cities taken in 100 turns, up from 16),
  AI armies are mostly militia and spearmen, and cavalry are rare (few cities
  reach level 3).
- **Unit buildings and tiers replaced the Barracks.** With one Barracks gated
  at city level 2, the AI trained almost nothing but militia (388 militia
  regiments against 46 others in 100 turns). Now spearmen, archers and
  cavalry each have a building (Spear yard, Archery range, Stables) that even
  a level-1 city can build; its levels unlock basic, advanced and elite
  tiers (advanced and elite need a level-2 and level-3 city, as for any
  building). Tiers make each soldier fight like 1 / 1.3 / 1.6 basic ones (by
  multiplying its stats; see Combat) for
  ×1 / 1.5 / 2.1 the gold and upkeep and the same people: a little worse per
  gold, much better per person. A regiment's tier is fixed; merging needs
  the same unit and tier. The AI builds its farms (once its market) before the unit
  buildings (an early Barracks had slowed its economy) and trains the best
  tier whose upkeep it can afford. First results: the AI builds the
  buildings widely but still trains mostly militia (most training happens
  early, before they exist), and no city reached level 3 in 100 turns: the
  gold goes into unit buildings. That's for the military AI balancing.
- **The Barracks trains spearmen and swordsmen, replacing the Spear yard**
  (180 / 350 / 550 gold, its level the best tier for both). With a separate
  Spear yard and Barracks, the AI built the cheap Spear yard first and stables
  last: cavalry fell from 7% to 3% of its regiments and spearmen stayed at
  38%. The player chose one building for both infantry lines at the
  Barracks's price. Over 8 seeds, garrisoned, against the game before
  swordsmen: AI regiments militia 18% to 19%, spearmen 41% to 27%, swordsmen
  18%, archers 30% to 23%, cavalry 7% to 6%; battles +13%, cities not with
  their first owner 32 to 36, factions fallen 5 to 6, median AI net income
  426 to 547 and treasury 695 to 820 (one building fewer to buy), no invalid
  orders or debt.
- **The Archery range trains archers and skirmishers** (the Barracks pattern: no new
  building or AI build slot). No faction starts with skirmishers; they're hireable as
  mercenaries like any unit. The AI needed no change: its strength check
  (`trainAgainst`) picks them against archer- and militia-heavy enemies. Over 8 seeds
  × 100 turns against master (garrisoned / not): AI regiments militia 19 to 17% /
  18 to 17%, spearmen 26 to 25% / 25 to 27%, swordsmen 18 to 18% / 18 to 15%,
  skirmishers 7% / 6%, archers 23 to 22% / 26 to 22%, cavalry 5 to 4% / 6 to 3%
  (worth watching); battles 654 to 668 / 690 to 675, cities not with their first
  owner 34 to 35 / 34 to 36, factions fallen 5 to 6 / 5 to 5, median AI net income
  686 to 621 / 443 to 463 (wide ranges); no invalid orders, stuck turns or debt.
- **Experience comes from kills** (`EXPERIENCE.killsPerPoint`): a point per 15 enemy
  soldiers a regiment kills, won or lost, if it survives. It was a flat 2 points a win and
  1 a loss (nothing against under a quarter of your soldiers), so a regiment that never
  struck a blow rose as fast as the one that broke the line. The player chose a
  regiment's **own** kills over the army's shared, **kills only** (no win bonus) and the
  faster pace.
  - **Whose kills:** `resolveBattle` totals what each pooled kind dealt and shares the
    enemy's battle losses out by it, then by soldiers within a kind, so the kills add up
    to the losses. Archers' volleys count. The winners also get the rout: what their
    horsemen ride down (`cavalryPursuit`) goes to the mounted regiments, the rest by
    battle kills. The quarter rule went: chasing a small band yields little to kill.
  - **Measured** (8 seeds, garrisoned, vs master): 1 point per 20 / 15 / 10 kills gave
    regiments at level 1–2 36 / 32 / 24 (was 67), at 3–5 38 / 39 / 37 (was 33), at
    level 6 15 / 21 / 33 (was 1). Experience now gathers in the regiments that fight:
    fewer middling veterans and many more at the top. Battles, cities changing hands,
    factions fallen and AI income moved within the spread between seeds; no invalid
    orders or debt. The player chose 15.
- **Experience levels come 30% sooner**: 2 / 3 / 6 / 8 / 13 / 17 points, from
  2 / 4 / 8 / 12 / 18 / 24. Almost no regiment reached level 6, and few reached level 3.
  The first level stays at 2 points, one win, so that surviving a single lost battle
  doesn't make a veteran. Alone, over 8 seeds: regiments at levels 3-5 13 to 26, level 6
  0 to 1, little else moved.
- **Experience: flat +0.5 attack and armor per level, 6 levels, every unit.**
  The player chose flat bonuses over percentages, so veterans matter most to
  the weakest troops. Level 6 is worth, against the same unit, militia ×2.5,
  spearmen ×2, cavalry ×1.9, against Elite's ×1.6; yet only ×1–1.3 against
  archers, since arrows ignore armor and tiers alone weather them (`drill`).
  Archers gain no ranged, by choice, so their veterans only help in melee
  (level 6 archers ×1.5–2.5 against others, ×1 against archers). A big edge
  comes early: one level-3 spearmen regiment always beats a raw one in the
  preview. Levels are therefore slow (2 points a win, 24 for the top), and
  battles against under a quarter of your soldiers earn nothing, because most
  battles are chases of fleeing remnants. In 4 seeds, 100 turns: about a
  quarter of regiments at level 1–2, 3% at 3–5, level 6 almost never (0–1 a
  game); median AI income −3%, battles +13%, factions fallen unchanged.
- **Unit stats are on a scale 10 times larger** (militia 20/20, spearmen 30/30,
  elite spearmen 48/48, +5 per experience level). Experience showed +1 was too big
  a step at the old scale: +50% on militia, +33% on spearmen. Losses depend on
  attack ÷ armor, so this changes no battle. Arrows ignore armor and have no such
  ratio, so ranged goes over `COMBAT.arrowDivisor`. ×10 keeps tiers in whole
  numbers, which ×2 and ×5 don't. On its own, in 8 seeds, every number in
  `npm run compare` matched the old scale, ranges included. A flat bonus still
  favours the weak, as the ratio makes it: level 6 is ×2.5 for militia, ×2 for
  spearmen.
- **Formations removed; militia 10/10** (replaces the entry below). With the
  stat tree, militia (20/20, front 40 of 220) came back as filler: at elite
  tier the best 1,500-gold armies were 3–7 militia beside 2–3 elite swordsmen
  (86–88%). The player asked to drop the front and try weaker stats. Measured
  (army report, worth per 100 gold; others 0.52–0.74): full front at 20/20,
  militia were the best unit (8 militia alone won 91% at 800 gold); at 5/5
  they were worth nothing or less (adding them made armies worse); at 10/10
  with the front kept, never chosen. At 10/10 with every soldier fighting
  they're worth 0.39 at 1,500 gold and 0.32 at elite tier, still as good as
  before at 800 gold (0.81), and the elite search no longer picks them. The
  front was the only per-unit formation, so the rule went with it: every
  soldier strikes, and losses spread by soldiers.
- **Formations: only a regiment's front strikes** (`UnitDef.front`, since removed). Militia were
  too good for their gold: at equal gold they beat every other unit 99–100% of the
  time, and the player's best plan was militia and high taxes. The cause was the
  battle rule: every soldier struck every round, so twice the soldiers dealt twice
  the blows *and* lasted twice as long, and strength grew with the square of
  numbers. Doubling militia's price (measured earlier, with +5 city gold) halved
  early conquest. The player chose to change the rule rather than the prices, and a
  cap **per regiment, set per unit** over one cap per side, so each unit can be
  tuned as a formation.
  - **Why militia alone, for now:** a front caps how hard a big regiment hits, but
    cheap units also bring more regiments, which still count squared. So fronts
    work as a per-unit lever, not a cure: elites stay worse per gold, archers and
    skirmishers never win on gold alone (support troops), and every unit but
    militia keeps its whole regiment as its front.
  - **Picking militia's front** (battles: `npm run units`; games: 8 seeds × 100
    turns, without / with `--garrison`, against master). Equal gold, spearmen /
    swordsmen beat militia: master 1% / 0%, front 60 99% / 12%, 50 100% / 38%,
    40 100% / 86%. Elite spearmen beat militia: 0%, 25%, 69%, 97%. The
    regiment-against-regiment triangle held at every front; militia now lose to a
    regiment of any other unit. In whole games the AI barely moved, since it
    already avoided militia once it had unit buildings: at front 40, militia
    23% → 19% / 18% of AI regiments, cavalry 3 → 4%, median battle rounds 4 → 5 /
    5.5 (1% reach the 30-round limit), AI merges −8% (merging can now cost
    strikers), cities changing hands, factions fallen and AI income within the
    spread between seeds, no invalid orders, stuck turns or debt. Raising
    `killRate` to 0.075 didn't shorten battles and cut conquest a little, so it
    stays at 0.06. The player chose 40.
  - **Melee blows land on the front; missiles fall on anyone.** The army report
    (`npm run armies`) found militia back as a meat shield: blows were spread over a
    side's kinds by soldiers, so a militia regiment's 220 bodies soaked 220 shares while
    40 fought. Mixed with real troops at 1,500 gold they were worth as much per gold as
    spearmen (1.06 / 1.06 log-odds per 100 gold), and the best elite army was 8 militia
    + 2 elite spearmen. Now melee losses are spread by strikers, volleys by soldiers
    (the player's call: arrows hit whoever). After: militia 0.82 against spearmen 0.94
    at 1,500 gold; full stacks unchanged in order (spearmen still best). **Not fixed at
    elite tier:** militia 1.37 against elite spearmen 1.24 per 100 gold, best armies
    still 7 militia + 2 elites, because militia still count toward the side's break
    point (half its soldiers): they add staying power without taking the blows. In whole
    games (8 seeds, both modes) nothing moved beyond the spread between seeds; battles
    at the round limit 1 → 2%; no invalid orders, stuck turns or debt.
  - **Morale: each unit breaks at its own losses** (the player's call: militia break
    easily, elites are hard to break). Replaces one break point of half the side's
    soldiers: a side now breaks once its losses reach Σ morale × soldiers. Militia
    0.25, line units 0.5, advanced +0.1, elite +0.2, bodyguard 0.7. Why: even with
    melee blows on the front, militia's bodies still pushed the side's break point
    back, so at 1,500 gold the best army with elites was 7 militia + 2 elites. Swept
    militia 0.4 / 0.3 / 0.25 with elites at 0.6 / 0.6 / 0.7. Militia's worth per 100
    gold next to elites fell from 1.37 to 0.79 (elite spearmen 1.14), and the best
    army became 4 elite spearmen + 1 militia (the militia is just the gold left over).
    Basic line units stay at 0.5, so their matchups don't move. Whole games (8 seeds,
    both modes) stayed within the seed spread; battles are a round shorter (median
    6 → 5), and none hit the round limit. The player chose the strongest set, C, for
    a clear gap between tiers.
  - **Militia aren't for hire** (the player's call). The AI's emergency hire falls back
    to the cheapest unit for hire instead of militia.
  - **Spearmen cost 180 gold, not 162** (gold per soldier 0.9 → 1.0). With the army
    report no longer turning leftover gold into militia (each random army has its own
    budget, ±25%, and stops at the first regiment it can't afford), spearmen led every
    setting: 0.96 log-odds per 100 gold at 1,500 gold against 0.62–0.76 for the other
    line units, and a pure spearmen army won 90% against the field. Narrowing their
    front was swept first (150 / 120 / 100 of 180) and barely moved them (0.96 / 0.95 /
    0.91): since melee blows land on the front, a narrow line deals fewer blows but
    takes fewer too, and only lost harder to swordsmen (16% → 1%). Price did it: 1.1
    (198 gold) brought them to 0.77 against swordsmen 0.72, but the player kept them a
    cheap counter at 1.0: 0.85 against 0.73, the pure army 85%, every one-regiment
    matchup unchanged. The rest (archers, skirmishers, cavalry at 0.60–0.62) is for a
    stats pass across the board. Full stacks (gold ignored) don't move: ten swordsmen
    or archers beat ten spearmen (80% / 82%). In whole games (8 seeds, both modes) no
    invalid orders, stuck turns or debt; AI income and factions fallen came out lower
    but within the seed spread. Gold is now rounded up with `wholeGold`, so prices like
    180 × 1.1 don't pick up floating-point dust (199 instead of 198).
- **One army per tile, up to 10 regiments**; stacks move at the pace of the
  slowest chosen regiment; moving part of a stack splits it.
- **Recruitment queue** per city (6 orders), shared by training and
  retraining, paid in gold when queued, people taken when done. **Training:
  one new regiment per turn. Retraining: everything queued is done by next
  turn**, wherever it sits in the queue. A regiment that leaves the city (or
  dies) is dropped from the queue and refunded immediately.
- Merging combines only under-strength regiments of the same type.

- **Retraining never raises a regiment's tier (the user's call, 2026-12-25).** Upgrading a
  regiment to a better tier for the price difference was suggested and turned down. In a
  culture's roster the tiers are distinct units of one type, with names of their own, not
  one unit in better arms. Training the cheap one to convert it later would also blur what
  sets rosters apart: which tiers a culture has. A veteran basic regiment gets better by
  experience.
- **Retraining needs the unit's building at the regiment's tier**, as
  training does (militia anywhere). It used to need none, which let any
  city refill elite regiments; the player reported it as a bug.
- **Starting armies include militia**: two regiments in the capital, one in
  each other city, alongside the archers and cavalry (capital) or spearmen.

- **A general and 1,000 gold to start.** AI income looked lower after the
  roster rework, and the player asked for a quicker, richer opening: every
  faction's capital army starts led by a general (made like one risen in
  battle: full bodyguard, a culture name, one trait, rolled from the map seed),
  and starting gold went from 500 to 1,000. Measured (8 seeds, 100 turns, open /
  garrisoned, against master; new compare rows for the opening):

  | Median of 8 seeds | Master | General, 500 | General, 750 | General, 1,000 |
  |---|---|---|---|---|
  | AI treasury, turn 10 | 143 / 143 | 146 / 146 | 176 / 174 | 159 / 159 |
  | AI building levels by turn 20 | 141 / 141 | 144 / 141 | 155 / 156 | 158 / 157 |
  | Cities not with first owner, turn 30 | 18 / 16 | 19 / 18 | 17 / 17 | 21 / 19 |
  | Cities not with first owner, end | 35 / 34 | 38 / 33 | 33 / 34 | 36 / 34 |
  | Factions fallen | 6 / 6 | 6 / 6 | 6 / 5 | 7 / 7 |
  | AI net income a turn, end | 534 / 707 | 464 / 562 | 591 / 605 | 734 / 789 |
  | AI treasury, end | 737 / 950 | 730 / 844 | 997 / 890 | 962 / 948 |
  | Generals alive at the end | 15 / 13 | 18 / 18 | 19 / 18 | 18 / 17 |

  The general alone barely moves the opening (about 3 more generals alive at
  the end, fewer risen since the first slot is taken). The extra gold is spent,
  not banked: the turn-10 treasury is lower at 1,000 than at 750, and end
  treasuries are no higher. Only 1,000 also sped up early conquest. The player
  chose 1,000. No log entry at setup: a turn-1 report from 16 factions would
  be noise. (Raising starting gold "did little" in an earlier economy pass;
  this time buildings by turn 20 rose clear of the spread between seeds.)
- **Generals have three stats: Command, Authority, Loyalty** (step 1 of the generals as
  characters proposal). Each is 0–10; a new general rolls Command 1–3, Authority 1–3,
  Loyalty 5–8, and records the turn he rose (`born`, for aging later). Fierce, Stubborn
  and Drillmaster became the stats: **Command** gives +1.5% melee dealt and −1.5% taken
  defending per point (at 10, what Fierce and Stubborn gave together), and his steadying
  is 0.09 + 0.005 a point (0.10 at the median 2, as before); **Authority** gives +1 order a
  point in his own city where his army stands (none when the AI weighs a city without its
  garrison) and +1 experience a battle per 5 points; **Loyalty** does nothing yet (step 5).
  Swift, Besieger and Wary stay traits. A hard win now teaches a missing trait or +1
  Command or Authority, rolled among what's left, so a win teaches as often as before.
  His first wound makes him **Scarred** (−1 Command, +1 Authority). The leader is now the
  one with most Command, then traits, then experience. Calibrated so a general is worth
  what he was: battles won when led stayed 60%.
  - **Measured,** 8 seeds × 100 turns, master → stats, normal / `--garrison`: generals
    risen 60 → 57 / 63 → 64, alive at the end 14 → 14 / 16 → 13, a fallen one's lifetime
    8 → 9 / 10 → 10 turns, battles won when led 60 → 60 / 60 → 59%, battles 288 → 281 /
    303 → 283, cities not with first owner 43 → 39 / 42 → 39, factions fallen 9 → 8 /
    8 → 8, AI income −7% / +59% (garrison income's ranges overlap almost entirely,
    198–736 vs 215–778, as in other recent measures). No invalid orders or AI debt.

- **Generals earn names; they age; history's generals start; families raise new ones (2026-12-12)**
  (steps 2–3 of the generals as characters proposal). The user's picks:
  - seven deed traits now, with Honoured and Resentful waiting for step 5 (triumphs, passed over);
  - historical generals at the start only: the proposal's five plus Ptolemy IV and Syphax;
  - no Command protection in battle yet;
  - old-age death in, with aging balanced by two turns a year and family members coming of age
    (the user's fix, below).
  - **Deeds** (`GENERALS.deeds`, `noteBattle`, `noteWithdrawal`, `noteFate`, `turnDeeds`): each a
    one-time change to his stats, earned once. Rolls are seeded per general and turn (`mix`),
    not drawn from the battle's dice, so battles play out as before. Counters live on the
    general (`deeds`).
  - **Age:** a new general is 25–40, two turns make a year, Old at 55, then death of old age at
    4% +2% a year, rolled each turn.
  - **Family** (`GENERALS.family`, `familyComesOfAge`): while a faction has a general's place
    free, a young man (18–25) comes of age at 5% a turn, into the army in its capital. Factions
    with a historical general draw his kin first (`Faction.family`). `SAVE_VERSION` 12.
  - **Historical generals** replace the random starting general where the scenario names one
    (`ScenarioFaction.general`). Ages are from birth years; Scipio's and Syphax's are estimates.
  - **Why the calendar changed.** With a turn a year, in a 100-year game every surviving
    general reaches 55. About 26 a game died of old age, and factions ended with a third of
    master's generals (7 against 21), since a new one rose only from a win. Halving the death
    chance barely helped, and switching death off left 130-year-olds on the cards. The user
    chose two turns a year (100 turns are 50 years) and families that raise new generals.
    Only the calendar and age read years; every other rule still counts turns.
  - **Swept** (8 seeds × 100 turns, normal / `--garrison`):
    - Veteran at 4 / 5 / 7 wins: 5 is kept.
    - Ambitious never fired at 8 turns away, so it's 5.
    - Family at 5 / 10 / 15% a turn: 10% and 15% left 32–40 generals alive at the end, against
      master's 21 / 17.
    - Idle at 20 / 30 / 40 turns, with family at 5%: family members start in the capital and sit
      there, and at 20 turns 38–41% of AI generals ended Idle. 30 turns (15 years) is the only
      setting with bad traits inside 20–40% in both modes.
    - Halving old-age death (2% +1% a year): 13 deaths a game instead of 17; kept as planned.

    Shipped, against master:

    | Measure | Master | Shipped |
    |---|---|---|
    | Deed traits a game (Renowned, Veteran, Timid, Butcher, Just, Idle, Ambitious) | — | 2, 11, 12, 13, 10, 16, 0 / 3, 9, 9, 13, 10, 21, 1 |
    | AI generals with a bad trait at the end; Idle | — | 36 / 37%; 27 / 33% |
    | Family members come of age a game | — | 45 / 42 |
    | Generals dead of old age a game | — | 17 / 16 |
    | Generals risen / alive at the end | 37 / 21, 37 / 17 | 83 / 24, 74 / 27 |
    | A fallen general's lifetime, median | 10 / 9 | 16 / 20 |
    | Oldest general at the end | — | 59 / 61 |
    | Cities not with first owner; factions fallen | 40 / 39; 9 / 9 | 42 / 39; 10 / 10 |
    | AI ms per action | 214 / 213 | 215 / 211 |

    No invalid AI orders, stuck turns or debt.
  - **Misses:**
    - Old-age deaths stay above the planned 1–4 (17 / 16 a game). Generals turn over instead
      of thinning, which was the point.
    - Garrisoned games end with more generals than master (27 against 17).

- **Generals' loyalty: triumphs, rebellion, Resentful (2026-12-12)** (step 5 of the generals as
  characters proposal; the event deck, step 4, waits). The user's picks:
  - rebellions rare and dramatic, a few a game;
  - Resentful when he serves under a younger leader;
  - no gifts of gold: Loyalty rises only from triumphs, and the AI isn't taught to seek them.
  - **Rebellion** (`systems/loyalty.ts`, `GENERALS.rebellion`): at the end of his owner's turn, an
    army's leader with Loyalty under 6 may take it over to the Rebels, with the city it stands in.
    The chance is 1% a turn for each point under 6, raised by Authority and by distance from the
    capital. Only the leader decides, so a loyal leader holds a disloyal general in check. The
    army keeps its regiments and general, marked `rebelled`; the invariants let such a rebel army
    through, while other rebel armies must stay militia.
  - **Triumph:** automatic, once a life: his army ends its owner's turn in the capital, he has a
    win and 2+ traits. He's Honoured (+2 Loyalty), and every city gets +10 order, fading over 8
    turns (`Faction.triumphOn`, a part of `cityOrder`).
  - **Resentful:** 6 turns in a row in an army a younger general leads: −1 Loyalty.
  - `SAVE_VERSION` 13.
  - **Swept** (8 seeds × 100 turns, normal / `--garrison`):
    - Under 5, at 3% or 6% a point, there were 0–1 rebellions a game. Few generals fall under 5:
      new ones roll 5–8, and only Ambitious and Resentful lower it.
    - Under 6 (every general rolled at 5 is disloyal), 3% gave 12–13 a game, 1.5% 5 / 9, and
      1% 4 / 7. 1% is kept.
    - Resentful at 4 turns or 6 changed little; 6 is kept.

    Shipped, against master:

    | Measure | Master | Shipped |
    |---|---|---|
    | Rebellions a game; cities taken with them | — | 4; 3 / 7; 5 |
    | Triumphs (Honoured); Resentful | — | 11; 10 / 7; 11 |
    | AI generals disloyal at the end | — | 18 / 20% |
    | Generals alive at the end | 24 / 27 | 23 / 22 |
    | Cities not with first owner; factions fallen | 42 / 39; 10 / 10 | 39 / 42; 9 / 10 |
    | Median AI treasury | 1,234 / 924 | 732 / 1,069 (wide ranges: 170–1,629 / 821–1,353) |
    | AI ms per action | 238 / 219 | 219 / 224 |

    No invalid AI orders, stuck turns or debt.
  - **Misses:**
    - Garrisoned games run above the 2–5 rebellions target (7).
    - Disloyal AI generals at the end are 18–20%, against a target of 15% or less. The
      threshold sets that share: every general who rolls Loyalty 5 is disloyal.
    - The normal-mode treasury median fell 41%, with wide ranges; the garrisoned one rose 16%.

- **The event deck (2026-12-13)** (step 4, the last, of the generals as characters proposal;
  `data/generalEvents.ts`, `systems/generalEvents.ts`). The user's picks:
  - no dilemmas: cards just happen, so nothing blocks a turn and the AI needs no answers;
  - about one card every 20 turns per general (5% a turn);
  - cards may move gold and order as well as the general.

  27 cards, each one line of data, drawn at the end of the owner's turn by every general (not
  only leaders), each at most once in his life, picked by weight among those he fits. Five
  traits of their own (Drunkard, Pious, Popular, Corrupt, Learned) are one-time stat changes, and
  losing one (Sober) undoes it. A cost is drawn only while the treasury keeps this turn's
  upkeep, so no card causes debt. Card order reuses the harvest's `City.eventOrder`, with the
  card's name as its label. It's rolled before rebellions, so a card that costs Loyalty can
  tip a general over the same turn.
  - **Loyalty was rebalanced after the first measure.** Pay chest (Corrupt, −1 Loyalty) fit
    almost every general, came about 31 times a game and outweighed every raise (about 9).
    Rebellions went 6 → 9 (open) and 7 → 12 (garrisoned). Now Pay chest needs 2+ turns on
    campaign, Family pleads comes at Loyalty 6 or under (was 5), and Oath at 7+ (was 8+).
    Oath anywhere in his own lands, tried on the way, overshot: about 26 raises against 7 losses.
  - **Measured** (8 seeds, 100 turns, against the fallen-capital branch, open / garrisoned):

    | | Base | First deck | Chosen |
    |---|---|---|---|
    | Cards per general-turn, % | – | 4.8 / 4.9 | 4.5 / 4.4 |
    | Cards drawn a game | – | 123 / 102 | 114 / 108 |
    | ...changing Loyalty, % | – | 38 / 41 | 29 / 26 |
    | Rebellions a game | 6 / 7 | 9 / 12 | 6 / 6 |
    | AI generals disloyal at the end, % | 25 / 18 | 26 / 30 | 15 / 23 |
    | AI generals' Loyalty at the end | 7 / 6 | 6 / 6 | 7 / 7 |
    | Gold moved by cards, net a game | – | −1,380 / −1,245 | −705 / −530 |

    Generals alive, old-age deaths, factions fallen and battles stayed within ±20%; AI time
    per action −1% / +1%; no invalid orders, stuck turns or debt. Missed: garrisoned games end
    with 23% of AI generals disloyal (18% on the base). The AI's net income at the end is
    −22% / −34%, while its treasury is +8% / −10% and cards cost all factions together about
    5–7 gold a turn, so it's read as noise.
  - **Not built:** dilemmas (cards with a choice; a later step if wanted), and historical
    generals arriving after the start.

- **Generals have two hit points; bodyguards no longer outride the pursuit**
  (`GENERALS.hitPoints` 2, `General.wounds`; the player, 2026-12-10). Generals died too
  easily to become characters, and lone bodyguards escaping every rout were annoying to
  chase. The first time a general is struck down in battle (the per-round roll, unchanged
  at `fallPerRound` 0.0098, about 5% a battle) he's **wounded**: carried off with his
  bodyguard, riders kept, his side shaken by `deathShock` as before. The second time he
  falls. Wounds never heal (his card says Wounded). A wiped-out bodyguard still kills
  him, wounded or not, so no general reappears elsewhere. A beaten bodyguard now takes
  its share of the rout like any regiment (`bodyguardRoutShare` removed), and the rout
  follows the same two hit points: if the pursuit would cut his bodyguard down, he gets
  away wounded with `routEscapeRiders` 10, unless he's wounded already.
  - **Bug fixed on the way:** "merge damaged regiments" merged two worn-down bodyguards in
    one army, and the second general vanished unreported (about 6 a game). Bodyguards now
    never merge, as the rulebook already said.
  - **What kills generals** (8 games, every death traced to its cause): 90% die in a city
    garrison that's stormed, 7% beaten in the field (cut down or caught in the rout), 3%
    fighting to the death with nowhere to flee. Storming works in play: 80% of assaults on
    garrisoned cities succeed, because the AI attacks at a median 2.5 soldiers to 1, and
    the garrisons that fall with a general are mostly 1–3 regiments. So neither the second
    hit point nor the rout rule moves lifetimes much. **Escaping a stormed city wounded**
    (to a free tile next to it) was offered and declined: dying with the city is right.
    Halving the strike chance (below) also changed nothing (9 → 8 / 9 → 9 turns).
  - **Halving the strike chance as well** (to about 2.5%) was offered: with two hit
    points it would leave almost no deaths in battle. The player kept 5%, so being struck
    down still shakes as many battles as before.
  - **Measured** (8 seeds, 100 turns, open / garrisoned, against the version before):
    a fallen general's lifetime 7 → 9 / 8 → 9 turns, generals fallen 75 → 62 / 70 → 68,
    alive at the end 14 → 13 / 13 → 16, risen 70 → 61 / 68 → 67, battles won when led
    62 → 62 / 60 → 63%, wages 11 → 11 / 10 → 11% of AI upkeep. Battles 338 → 293 /
    286 → 305, cities not with first owner 41 → 42 / 40 → 42, factions fallen 9 → 8 /
    7 → 8: within the spread between seeds. Most generals still die with their army
    (destroyed, stormed or caught in the rout), so lives grew less than the second hit
    point alone would suggest. No invalid orders, stuck turns or AI debt.
- **Generals are regiments.** A general rides in his own bodyguard regiment
  (`unit: "bodyguard"`, with `Regiment.general` holding his name and traits), so he
  follows splits, marches and flight with no record of his own, the fog hides him with
  his army, and he dies when his bodyguard is cut down. Otherwise he works like any other
  regiment: an army can hold several, and he counts toward its 10. The bodyguard (60
  riders, 80/40, charge 30) is better than cavalry. It isn't trained, retrained, merged
  or topped up by mercenaries. Instead it refills 6 riders a turn, free, and costs a
  flat 6 gold a turn in wages.
  - **Getting one:** an army without a general that wins a battle may gain one, up to
    one general per city held. A faction starts with one (see "A general and 1,000 gold
    to start" below; it used to start with none). A side that lost a general in
    a battle doesn't gain a new one from it. A full army can't take him, and its owner is
    told so. The chance (`grantChance` in `systems/generals.ts`):
    - **Free places:** 70% × the share of the faction's general places (cities) still
      free, at even odds. It's high while a faction has few generals for its cities.
    - **Odds, not heads:** scaled by the beaten side's pre-battle strength over the
      winners' (`battleStrength`). A weaker foe earns half to all of it (floor 0.5); a
      win against the odds climbs to a certainty at 1.5×; a foe under 0.15 (stragglers)
      earns nothing (strengths are capped at 10:1, so the cut-off sits above 0.1).
    - **Why:** it was 35% × enemy soldiers ÷ own, and the player "couldn't get one". Wins
      are mostly over weaker forces (41% under a quarter of the winner's strength, 1,148
      wins over 3 games), so a win averaged about 14%: about 7 wins to a first general.
      Now about 49% with no generals yet, about 2 wins. The AI attacks only when favoured
      (2% of wins were underdog wins), so the underdog rule mostly rewards the player.
    - **Measured** (8 seeds, garrisoned, vs master): grant chances of 0.5/0.7/0.9 gave
      92/105/121 generals risen a game (was 64) and 15/15/18 alive at the end (was 11),
      wages 11/11/13% of AI upkeep (was 8%), fallen generals living a median 5–6 turns;
      cities changing hands and factions fallen within the spread between seeds, AI
      income −12/−22/−25% (wide ranges, mostly games going differently: wages are about
      1% of income). The player chose 0.7. The conquest balance test's extermination
      limits went to 30% / 25% with this change and Gaetulia (the player cares little
      about that rule).
    - Before: a flat 25% with nothing below a quarter of the winner's size, then 35% ×
      the soldier ratio (15/25/35% gave 33/48/67 risen).
  - **Traits:** six, each held or not, with no ranks. Each is rolled once at the start,
    and there's a 25% chance of a new one after each battle he wins, times the odds
    (the beaten side's strength over his side's, at most 1; nothing for stragglers). Only the leader's traits count: the most senior
    general (most traits, then most experience, then longest in the army), across all
    armies of a side in a battle.
  - **Death:** 5% in every battle he fights, won or lost, and his bodyguard goes with
    him. He also dies with his army.
  - **Dropped on purpose:** ranks, capture and ransom, any shock to his army when he
    dies, a one-general-per-army limit, and any special way for him to escape a rout.
    A bodyguard that took no losses while fleeing lived 21 turns instead of 7, but
    doubled battles (1,143 vs 566) and field armies, as lone bodyguards were chased
    again and again.
  - **Measured** (8 seeds, 100 turns, vs master): cities changing hands, factions
    fallen and battles within the usual spread between seeds; AI income −5%; about 62
    generals rise and 51 fall per game; about 12 are alive at the end; a fallen one
    lived a median of 7 turns. Most die with their armies, routed or stormed. Trait
    stacking is rare at these rates: the median general ends with one trait.
  - **Stats:** variants were tried with bodyguard 70/35 to 100/50, traits ±10% to ±20%
    and grant and trait chances of 20–35%. They barely moved the game or lifetimes, so
    the middle set was kept. Death chances of 5/10/20% gave lifetimes of 6/5/4 turns;
    the player chose 5%.
  - **A bodyguard outrides the pursuit, and traits come by how hard the win was** (outriding
    superseded 2026-12-10: see "Generals have two hit points" above) (the
    player found the game shallow; generals died before they became characters). When a
    beaten army flees, a bodyguard loses no riders on the way (`bodyguardRoutShare` 0);
    the rest of the rout is unchanged. This was rejected before because it doubled
    battles; the player accepted more battles this time. It saves few generals, since most
    die with an army destroyed outright or a city stormed: lifetimes 5 → 6 at half losses,
    → 7–8 at none. A general escaping to his nearest city that isn't besieged (75%, 20
    riders) gave 11–12 turns, but the player found a general reappearing far away
    confusing. Capture and ransom, and a "wounded, carried to the capital" rule, were
    offered and not taken. A general who starved with his besieged garrison used to vanish
    unreported; he's now reported fallen.
    - **The AI** left generals in garrisons 71–85% of their turns, so a garrison's general
      now rides to the largest leaderless field army he can reach, if the garrison keeps
      what its city needs (`joinAction` in `ai/ai.ts`).
    - **Traits** were 25% × the odds (the beaten side's strength over the winners'). The AI
      wins mostly lopsided fights, so raising the 25% to 40% or 50% left the median
      general on 1 trait. The player chose brackets instead (`traitChances`): 50% from
      0.8 of the winners' strength, 25% from 0.5, 10% from 0.25, 5% from 0.15, none below.
    - **Measured** (8 seeds, 100 turns, with order and sieges, open / garrisoned): a fallen
      general lived a median of 8 / 8 turns (was 5 / 5), 19 / 19 alive at the end (18 /
      17), wages 13 / 13% of AI upkeep (12 / 12%), battles +14 / +12%. The median general
      still ends with 1 trait (range 1–2): the brackets didn't move it.
  - **A bodyguard refills only in its own territory** (`replenishBodyguards`). The player
    found generals hard to hunt down: a lone bodyguard was attacked about once for every
    round it spent on the map and survived 9 times in 10 (withdrawing, outriding the
    rout, and refilling 6 riders a turn wherever it was), so it was chased again and
    again. Swept (8 seeds, 100 turns, open / garrisoned, against refilling anywhere):
    - **Home refill:** a lone bodyguard attacked died 9 → 18% / 8 → 17% of the time,
      rounds lone bodyguards spent on the map −35 / −54%, battles −12 / −19%, a fallen
      general's lifetime 10 → 8 / 10 → 9 turns, generals alive at the end 19 → 19 /
      21 → 19; factions fallen and conquest within the spread between seeds.
    - **Rout losses** (`bodyguardRoutShare` 0.5 or 1, with or without home refill) took the
      kill rate to 20–31%, but a fallen general's lifetime to 6–8 turns, below the 8 the
      player had chosen. The player chose home refill alone.

- **Boats, step 1: transports trained in ports, alongside the sea crossings.** Built from
  the boats proposal with its recommended picks. A boat is a piece on the water, trained in
  a Port's queue (basic / advanced / elite by Port level: Barges, Transports, Galleys),
  120 / 180 / 252 gold, upkeep 2 / 3 / 4, 2 turns; the tier sets speed, 8 / 10 / 12 sea
  tiles a turn. Boats on a tile are a fleet (one per tile, up to 10), and a fleet carries
  one army whatever its size: extra boats are for sea battles later. Boarding ends the
  army's move (the fleet can still sail); landing takes the army's whole turn and it can't
  attack or lay siege until its next (`Army.landed`, since a siege needs no movement).
  Fleets never fight and put out no zone of control. The army aboard lives in
  `Fleet.cargo`, out of the map's way, so everything that counts every regiment uses
  `allArmiesOf` / `everyArmy` (upkeep, scoreboard, generals' cap, mercenaries, AI caps).
  A boat launches on the nearest free sea tile of the city's coast, not only beside the
  city: just 23 of the 45 port cities stand on the sea themselves.
  - **AI:** with the crossings still there, nearly every target can be reached by land, so
    it sails when landing beside its target is at least 2 turns quicker than marching
    (`AI.voyageGain`), waits for a fleet up to 2 turns' sailing away, and builds a boat at
    its port nearest the army when it has none to send, out of spare income. Idle fleets
    stay where they are (the proposal's "go home" was left out: nothing needs them home).
  - **Measured,** 8 seeds × 100 turns, master → boats, normal / `--garrison`:

    | Measure | Normal | Garrison | Target |
    |---|---|---|---|
    | Boats ordered | 8 (4–12) | 9 (7–10) | built in most games |
    | Landings | 5 (1–17) | 11 (8–15) | 5–40 |
    | Regiments landed | 19 | 52 | — |
    | One faction's largest share of boats | 33% | 34% | ≤ 40% |
    | Battles | 288 → 271 | 303 → 316 | ±15% |
    | Cities not with first owner | 43 → 42 | 42 → 40 | ±15% |
    | Factions fallen | 9 → 8 | 8 → 9 | ±15% |
    | AI net income | −4% | +23% | ±10% |
    | AI time per action | +2% | +4% | — |

    Garrison income misses its target, but master's own range there is 198–736 across
    seeds; boats are a small cost next to it. No invalid AI orders, stuck turns or debt.
  - **For step 2** (removing the crossings): 16% of captures crossed the sea before boats.
    Re-measure that, factions fallen, and whether Britain, Sicily and Sardinia still change
    hands; the levers are boat price and speed and `AI.voyageGain`. Still later: blockades
    (an enemy fleet off a port cuts its sea trade and speeds surrender, −2 supplies a turn
    rather than sea resupply) and sea battles (their own proposal).

## Cities and economy

- **The government building sets how big a city can get**: level 1 holds
  8,000 people, level 2 20,000, level 3 whatever its land supports. Forum
  needs 6,000 people, Senate 15,000 (each limit sits above the next
  threshold). This, more than anything, fixed late-game runaway growth and AI
  gold hoarding.
- **Farms only speed growth** (they used to add capacity too).
- **Ports** are for any city with sea on its coast (`City.coast`: sea within
  its reach, or touching any of its land, counted once at the start) and
  add +20/40/60% growth, like farms, but scaled by the city's sea share
  (coast against coast and land). They first required fishing grounds (sea
  within 2 tiles), which shut out Amaseia, Treva and Sardis, whose land
  reaches the sea further out. Fishing grounds (capacity) are unchanged. A flat bonus would have given a city with one sea
  tile a full farm's worth. In full games coastal cities don't run away:
  they average ~9.9k people against ~8k inland at turn 100.
- **Land capacity** was cut ~47% (plains 3,200/tile) so the largest city
  (Lutetia) tops out near 60,000. Starting cities are small: capitals 6,000,
  others 3,000.
- **Income**: 5 per city + 4 per 1,000 people + mine gold, × tax rate ×
  market. No gold from the land itself: hills and mountains only pay through
  a **mine**, a real choice that's worth a lot in hill country and nothing on
  plains. A mine needs at least 5 hills or mountain tiles, for the AI too: below
  that it takes 50 turns or more to repay, and it was a trap for the player.
- **Tax rates** trade gold for growth (low ×0.6 gold / ×1.5 growth, high
  ×1.5 / ×0.5).
- **Only a finished government unlocks the next level of other buildings**;
  a queued one doesn't. Several levels of the *same* building may be queued.
- **Taking a city**: occupy / enslave / exterminate, with plunder from the
  city's population and level at the time (so re-sacking pays little).
  Enslaving loses 4% of the people on the march. It was 10% at first, which left it
  the best choice in only ~1 city in 3 at any horizon, then 5%; the player asked for 4%. Now each choice has
  its own horizon: exterminate for quick cash (~10 turns), enslave for the
  medium term (~25), occupy for the long game. The enslaved always found
  room in their new cities, so the losses were the only drag; more plunder
  on top made enslaving best even short-term, so it wasn't raised.
- **Public order** (`data/order.ts`, `systems/order.ts`): a conquered city used to be as
  loyal as the capital the turn after it fell. Order moves 10 a turn toward a *target*
  (60, taxes ±, capital +10, conquest −30, siege −15, distance, garrison), not a running
  score, so it can't run away and a tooltip can show why. Bands: Content ≥50, Restless
  (gold ×0.8, growth ×0.75), Unrest <30 (gold ×0.5, no growth, no training), revolt under
  10 at the end of the owner's turn (a fixed line, no dice, warned the turn before).
  - **The garrison counts against the city's size** (+4 per 1% of the people under
    arms, no cap): a flat +5 a regiment capped at +15 could never offset a conquest. One
    army per tile is the natural cap, so the largest cities can't be held by soldiers
    alone, and enslaving or exterminating, by shrinking the people, makes a garrison go
    further. The fate cards show the soldiers each fate needs.
  - **The conquest malus is the same for every fate** (−30, fading over 20 turns): a
    harsher malus for exterminating would cancel the smaller garrison it buys. 30 turns
    was too long a wait; at 20 the conquest balance test passes unchanged (occupied cities
    recover sooner, so exterminating's long-run edge shrinks).
  - **Distance from the capital, not the number of cities,** is the brake on big
    empires, and soft: −1 per 2 tiles beyond 10, at most −20. Some factions pay from
    turn 1 (Corduba is 26 tiles from Carthago, −8); accepted.
  - **No foreign-culture malus**: cultures differ in what they train (see "Culture
    rosters"), not in how their people take to a ruler.
  - **A fallen capital passes to the largest remaining city**; before, a faction that
    lost its capital had none.
  - **A fallen capital shakes its empire** (`ORDER.capitalFell`: −35 in every city the
    faction still holds, fading evenly over 10 turns; `Faction.capitalFellOn`). Losing the
    capital did nothing but move it: empires of 6+ cities still held a median 87% / 70% of
    their cities 20 turns after (open / garrisoned). The malus counts however the capital
    is lost (taken, revolted, a rebel general) but not when it's moved by choice, and a
    second fall restarts it rather than stacking. It reuses the riot and revolt chain: no
    new dice. Swept over 8 seeds × 150 turns, open and garrisoned, pooling every fall of a
    6+ city faction that the game outlived by 20 turns:

    | Variant | Big capital falls | Cities kept 20 turns on, mean / median % | Revolts a game | ...within 10 turns of a fall | Riots a game | Games won (of 16), median turn |
    |---|---|---|---|---|---|---|
    | None (master) | 37 | 63 / 83 | 0.4 | 0.0 | 0.8 | 11, 110 |
    | −25 over 10 | 46 | 68 / 85 | 0.5 | 0.1 | 1.5 | 12, 121 |
    | **−35 over 10 (chosen)** | 63 | 60 / 67 | 2.0 | 1.9 | 4.6 | 9, 117 |
    | −25 over 20 | 47 | 52 / 67 | 0.7 | 0.4 | 1.9 | 9, 92 |
    | −45 over 10 | 42 | 61 / 83 | 2.5 | 2.4 | 6.2 | 12, 94 |

    −15 over 10 was in the first sweep and did less than −25. The proposal's −25 does
    nothing: the AI lowers taxes (+15) and garrisons, and absorbs it. −35 is where cities
    start to riot and revolt (about 2 revolts a game, nearly all right after a fall).
    Cities kept moves with the noise rather than the malus: an empire mostly loses
    cities to conquest, not revolt. Against master (medians over seeds, open / garrisoned):
    factions fallen 10 / 10 → 10 / 10, cities not with their first owner 43 / 43 → 42 / 42,
    games won on key cities unchanged at the median. Missed: the largest faction at the end
    is 24 / 21 → 25 / 28 cities, against a target of no larger. The garrisoned AI's net
    income is −41%, and +20% open; the variants ranged from −40% to +82%, so we read it
    as noise. AI time per action +4% / +1%. No invalid orders, stuck turns or debt.
  - **No key-city chase.** The late-game pressure proposal also had a faction holding 2+
    key cities score them ×0.7 in `chooseTarget`. Dropped before it was built: measured
    over 8 seeds × 150 turns, an AI already wins on key cities in 11 of 16 games (median
    turn 110, the earliest turn 30) without it, so it would only bring wins sooner.
  - **Moving the capital by choice is free, at any time** (`moveCapital`, the player's
    call): no gold, no cooldown, no wait. Order moves only 10 a turn toward its target,
    so hopping the capital about gains little. The proposal's restrictions (owned 20
    turns, Content, not besieged) went with the price; only an undecided city's fate
    blocks it. The AI moves when a seat raises its cities' summed order targets by
    `AI.capitalMoveGain` (20), the biggest gain first, before anything else that turn,
    so it can't flip back and forth. Garrisons hold most AI cities' targets at 100, so
    moves are rare.
  - **Stores depend only on the city's level**: the capital's extra turn of supplies
    went, so moving the capital (or losing it) never refills or trims a city's stores.
    Capitals hold out a turn less than before.
  - **Revolt:** rebel militia (1 regiment per 2,000 people, 1–5) attack the garrison. If
    they win, the city always goes to the **Rebels** (`data/rebels.ts`), never back to
    its former owner: a revolt should cost you a fight to retake it. Going home to a
    former owner, and the owner keeping an empty city the rebels had won, were both
    dropped.
  - **Rebels** are one faction entry (grey) that's never `alive`, so the turn order,
    victory and elimination skip them unchanged, and a fallen faction never returns.
    Their cities are frozen (no growth, gold, building or training) and raise a militia
    regiment every 3 turns, up to the revolt's size, so a rebel city isn't a free city
    for whoever walks in first. They never march out or sally, because that would need
    an AI of their own. Retaking one gives the usual fate choice with **no conquest
    malus**. The AI targets rebel cities like any other and never counts them as a
    threat.
  - **Measured** (8 seeds, 100 turns, against the code before, open / garrisoned):
    - AI capital moves by choice: 3 / 1 a game at a gain of 20, against 27 / 28 at 10 and 0 / 0 at 40. Moves after a fall: 12 / 11 (9 / 10 before).
    - Restless city-turns 3% / 3%, never in Unrest, still no revolts.
    - Treasury +4% / +9%, factions fallen 4 / 5 (5 / 4 before). AI income −34% / +2%: noise, since the ranges overlap and the 10 and 40 runs gave −3% and −10%.
    - No invalid orders, stuck turns or debt.
  - **The AI** never taxes a city into unrest, taxes low where normal taxes would cause
    it, and keeps up to 4 regiments for order (`AI.orderGarrisonMax`): past that it
    lowers taxes rather than parking an army.
  - **Measured** (8 seeds against the code before, garrisoned / open): AI cities Restless
    3% / 2% of city-turns, never in Unrest, no revolts, capitals moved 9 / 10 a game, AI
    income +23% / +1% (noise; the treasury moved the other way), cities not with their
    first owner −7% / −3%, factions fallen unchanged, garrisons in cities taken in the
    last 30 turns about 3 regiments as before; no invalid orders or debt. Holding a
    conquest takes a few regiments, never a full army: the AI takes cities while they're
    small (median ~5,500 people) and already keeps ~3 regiments in each, which is also
    why revolts don't happen. A garrison weight of +2 per 1% (fade 40) made cities
    Restless 10% of the time but needed ~5 regiments for a 10,000-person capture; +6
    (fade 20, distance per 3 tiles) barely registered (2%).
  - **Reworked for legibility, not weight** (same causes and numbers): order is now one
    percentage worked out fresh from its causes (`cityOrder`), with no target and no
    10-a-turn drift, because two numbers (order and a target only the tooltip showed) were
    hard to read. Two lines: Content from 60% (the base, so a city with no trouble is
    Content), Unrest under 30%, and Uneasy in between does nothing: it's a warning.
    Restless's ×0.8 gold, ×0.75 growth went; Content gives no bonus, its reward is room
    for a smaller garrison or higher taxes.
    - **Riots before revolts:** the revolt line (under 10) sat inside Unrest, so a city
      could stay low for ever with nothing on screen saying how close a revolt was. Now
      each end of turn in Unrest counts (`City.unrestTurns`): the 1st warns, the 2nd
      riots (−5% people, −10% soldiers per garrison regiment, each general 25% to fall,
      from `rngState`; gold still flows at ×0.5), the 3rd revolts. Two turns to act, both
      shown.
    - **A put-down revolt cows the city** (+20 fading over 10 turns, `City.cowedOn`):
      with order instant, "back at 30" had nothing to set, and a bare restart of the
      count would riot again two turns later. **A captured city** simply has its causes,
      the −30 conquest malus among them ("starts at 30" existed only for the drift).
    - **Measured** (100 turns against the code before; 16 seeds open, 8 garrisoned):
      riots and revolts 0 / 0, AI city-turns in Unrest 0% / 0%, Uneasy 5% / 7% (Restless
      was 3% / 3%, but the band is now 30–59, not 30–49, and costs nothing). AI income +8%
      / −11% (8 open seeds gave +34%; the ranges overlap throughout, so noise), cities not
      with their first owner −3% / 0%, factions fallen 5 → 5 / 5 → 5, garrisons 3
      regiments median as before; no invalid orders, stuck turns or debt. Levers: the
      conquest balance test passes unchanged.
    - **The garrison counts +2 per 1% (was +4); high taxes −25 (was −20); Uneasy still
      costs nothing.** The player found the game shallow: about 3 regiments held any city
      near 100%, so order never forced a choice. +3 per 1% with −25 or −30 gave 10–16% of
      AI city-turns Uneasy; +2 with −25 gave 22–23%, and the player chose it, with no AI
      change. Costs for Uneasy were measured and refused by the player: gold ×0.85 (AI
      income −36 / −37%) and growth ×0.75. What order costs is the garrison that keeps a
      city out of Unrest. A look at how other strategy games handle order agreed: low order
      above the riot line costs nothing there either, and order bites through penalties
      that grow with a city (crowding, distance) and order buildings, which this game
      doesn't have yet. Low taxes stay unused: the AI keeps up to 4 regiments for order
      rather than lower taxes.
      - **Measured** (8 seeds, 100 turns, open / garrisoned, with the siege and general
        changes): AI city-turns Uneasy 24 / 22% (4 / 9%), Unrest 0 / 0, high taxes 28 /
        22% (34 / 21%), low 0 / 0, riots and revolts 0. AI income +12 / +13%, treasury
        +3 / +3%, level-3 cities 31 / 29 (31 / 29), factions fallen 6 / 4 (5 / 5), cities
        not with their first owner 34 / 34 (36 / 34). Levers: no tax policy dominates (all
        normal overtakes all high at turn 96); the conquest balance test passes.
    - **Squalor and temples** (`ORDER.squalor`, the `temple` building line;
      the order-pressure proposal, #94). Nothing in order grew with a city, so a few
      regiments held any city for ever. **Squalor** is set by the city's level, the
      player's call over the proposal's flat size: it starts once a city has the people
      for its next level (6,000 at level 1, 15,000 at level 2) and worsens evenly to −10 /
      −15 at the level's limit (8,000 / 20,000), so raising the government clears it and
      a city left to fill its level pays. Level 3 has no limit: −1 per 1,500 beyond 30,000,
      at most −20. Order only, not growth (Uneasy costs nothing, by the player's call).
      **Temples** +5 / +10 / +15 (150 / 350 / 600 gold, no upkeep): paid once, against a
      garrison's upkeep every turn. The AI builds one, ahead of the market, where order
      without the garrison is under Content. `cityOrder`'s total is now the sum of one
      `parts` object, which the tooltip reads too.
      - **Measured** (8 seeds, 100 turns, open / garrisoned, against master): Unrest 0 /
        0%, riots 0 / 0 (one game with 1), revolts 0; Uneasy 21 / 24% (24 / 22%); high
        taxes 26 / 22% (28 / 22%); garrisons 3 regiments as before; temple levels 28 / 27
        across 57 cities; level-3 cities 30 / 29 (31 / 29); factions fallen 6 / 4 (6 / 4);
        AI income −23 / −11%, inside the spread between seeds. Squalor alone, temples alone
        and squalor halved changed nothing beyond noise; squalor doubled gave 1 riot and
        put an AI faction in debt. The AI never ends a turn in Unrest whatever the numbers
        (`aiTaxRate` holds every city at `AI.orderFloor`, the Unrest line), so squalor
        shows in its taxes, garrisons and temples, not in riots; the bite is on the
        player. Levers: the conquest balance test passes; all normal no longer overtakes
        all high within 100 turns (677k against 686k at turn 100; turn 96 before).
    - **High taxes cost −40 order (was −25).** The player found high taxes never hurt:
      60 − 25 = 35 sat above the Unrest line, Uneasy costs nothing, so their only price
      was growth, which conquest supplies. Now high taxes alone put a city in Unrest
      (20), and because the garrison counts against the city's size, the hold grows with
      it: with no other causes, 300 soldiers (2 militia regiments) in a 6,000 city, 750 in
      15,000, 2,500 in 50,000 (more than one army: it needs a temple). High taxes still
      out-earn that garrison's upkeep; the cost is soldiers and room until upkeep is
      revisited with the troop rebalance. The player chose "order bites" over less gold or
      less growth, and no new rule.
      - **The levers model's "grow, then tax" now taxes high only where order holds** with
        its garrison (normal elsewhere), as a player would; taxing a city into Unrest
        halves its gold, which the old policy did blindly.
      - **Measured** (8 seeds, 100 turns, open / garrisoned, against master): −30 / −35 /
        −40 / −45. AI city-turns on high taxes 25 / 20% on master, 23 / 19, 23 / 17,
        23 / 15, 16 / 12; Unrest 0 → at most 1%; riots and revolts 0; level-3 cities 30 /
        28 → 32 / 31 at −40; AI income, treasury, conquest and factions fallen within the
        spread between seeds; no invalid orders, stuck turns or debt. Levers (gold at turn
        100, all high / grow-then-tax): master 686k / 905k, −35 686k / 890k, −40 685k /
        817k (overtakes all high on turn 77), −45 662k / 664k (turn 100). −45 was the only
        one where all normal beat all high (turn 95), but it ended growing-first as the
        long-game winner, the balance test's goal; the player chose −40 to keep it.
    - **Unrest no longer halves gold or stops training** (`ORDER.unrest` gold ×1; it
      still stops growth). The player found those penalties annoying rather than
      telling. Unrest's threat is now riots and the revolt: a city can't sit in it for
      more than two turns. Construction never stopped in Unrest.

- **Events** (`data/events.ts`, `systems/events.ts`): the only luck used to be in battles,
  so long games settled into a pattern. From turn 5, good and poor harvests (1% per city
  per turn each) and rebel armies (3% a round) add turning points without becoming the
  main game.
  - **Rolls are stateless**: `mix(seed, turn, city, kind)` (`core/rng.ts`) seeds a fresh
    RNG for each roll, from the scenario seed stored as `GameState.seed`. Events don't
    shift battle luck (`rngState`) or depend on the order the AI acts in, and each
    `--seed` has its own schedule.
  - **Harvests are mirror images**: ±5% people (within capacity / never below 1,000),
    ±20 gold per city level, and ±10 order fading over 4 turns as one more line in
    `cityOrder` (`City.eventOrder`; a new harvest replaces the last). A poor harvest may
    put its owner in debt: debt is a normal state, and the AI raises taxes. Good harvests
    skip besieged cities, poor ones are twice as likely there (the fields are burned).
  - **Rebel armies rise anywhere, at any time**, 2–6 tiles from a living faction's city,
    never on or next to an army, sized by the turn (1 militia from turn 5, one more basic
    regiment every 10 turns, up to 6). They act in a **Rebels turn** at the start of each
    round, after rebel cities raise militia: armies already out march on the nearest city
    by path and attack, storm or besiege it (`processSieges` for the Rebels), then the
    rising roll, so a new army waits a full round and every faction gets a turn to see it.
    This replaces "rebels never march out" above for these armies only; rebel garrisons
    still never sally. A rebel army keeps its target (stored as its `destination`) until
    the city falls to someone else, then keeps it only at 50% odds or better, else picks
    the weakest city it would beat within 3 turns' march, or holds. Odds come from
    `estimateBattle`, the engine behind `previewBattle` (which only covers attacks this
    turn). Cities it takes become rebel cities with no fate choice (`captureCity` leaves
    a city the Rebels take settled); rebel armies never raise generals and cost nothing.
    The AI already counted them as threats (`enemyRegimentsNear` counts any foreign field
    army) and attacks them like any enemy.
  - **Rejected for now**: a city offering to change sides (it would almost never fire,
    and handing a city back goes against the rebels rule), and a random plague (it should
    come from crowding near capacity, as its own proposal; no paying to end it).
  - **The AI debt check** in `npm test` now fails only on an AI in debt more than 10 rounds
    in a row, not on one that ends the game in debt by luck. That also cleared the old edge
    of a fallen faction ending at −8.
  - **Measured** (8 seeds, 100 turns, against master; open / `--garrison`):

    | Variant | Growth | Largest | Chance a round | Rebel armies | Cities they took | Rebel cities at end | Factions fallen |
    |---|---|---|---|---|---|---|---|
    | Light | +1 every 15 turns | 4 | 2% | 1 / 1 | 0 / 0 | 0 / 0 | 6 / 4 |
    | **Proposed (shipped)** | +1 every 10 turns | 6 | 3% | 2 / 2 | 1 / 1 | 1 / 1 | 6 / 6 |
    | Strong | +1 every 7 turns | 9 | 5% | 5 / 5 | 3 / 4 | 1 / 2 (up to 4) | 7 / 5 |

    Master: factions fallen 5 / 5. With the proposed numbers: 48 good and 52 poor harvests
    (46 / 52 garrisoned), each rebel army destroyed a median 2–3 turns after its first
    fight, no riots or revolts, AI income +7% / −35% and treasury +29% / −19% (ranges
    overlap widely: 194–974 against 220–911 open, 246–1081 against 135–823 garrisoned, so
    noise), cities not with their first owner +6% / 0%, battles −6% / −4%, factions fallen
    5 → 6 in both (light also gave 6 open, with barely any rebel conquests, so not the
    rebels' doing alone); no invalid orders, stuck turns or AI debt. Strong overshoots
    (5 armies, 3–4 cities taken, rebel cities piling up to 4); light rarely matters.

- **Growth floor: a small city grows as if it had 1,000 people.** Growth is
  a share of the people already there, so a city drained to a few hundred
  barely grew: Samarobriva, on the Britannia–Germania border, changed hands
  four times in 40 turns, was put to the sword three times, and sat at 100–250
  people growing 6–14 a turn (3–5 of 55 cities ended a game under 1,000).
  Now it grows 40–50 a turn and recovers in about 20 turns. The AI also
  stops training in a city under 2,000 people unless it's empty or
  threatened (`AI.minRecruitPopulation`): its militia had drained the town
  from 3,000 to 1,100 before it was ever taken. In 8 AI games: cities taken
  390 (was 304), median AI income 450 a turn (was 391), factions fallen 15
  (unchanged); peacetime numbers unchanged, since no city starts that small.
- **Training can take a city down to 400 people** (`ARMY_RULES.minCityPopulation`, was
  1,000), so a small city near 1,000 can still raise a regiment or two: every city gets
  600 people it can draw on once, and the growth floor refills them. In 8 seeds × 100
  turns (without / with `--garrison`), against 1,000: AI soldiers −1% / +4%, regiments
  alive 0% / +6%, factions fallen 5 to 6 / 5 to 5, cities changing hands +3% / 0%,
  level-3 cities 31 to 31 / 28 to 29; AI income +14% / −36%, but with ranges
  overlapping (220–911 vs 382–770, 135–823 vs 259–766), so that's noise between seeds.
  No invalid orders, stuck turns or AI debt. The AI's own floor (`AI.minRecruitPopulation`,
  2,000) is unchanged, so the AI barely uses the reserve: under 1% of its training
  orders leave a city under 1,000 people (0–9 a game), which is why nothing moved.
  Lowering that floor too (to 1,600, 1,200 or 800) was measured and left for later.
  - **Not extended to other losses.** A single 400 floor that also stopped extermination,
    enslavement, siege hunger, riots and revolts was built and rejected: those can still
    take a city down to a single person.

- **Growth slows only near the limit** (`ECONOMY.growthCurve` 1.25): a city grows at
  its rate × (1 − (people / limit)^1.25), was ^1. In the first 30 turns no city but the 16
  starting capitals reached level 2, in any seed: a non-capital needed 48 turns of peace to
  grow from 3,000 to the Forum's 6,000, since at 6,000 of its 8,000 limit it grew at a
  quarter of its rate, and drafting halved even that. A higher growth floor (3,000, or 40%
  of the limit) was modelled and barely helped (0–1 turns): a sacked city sits at half its
  limit, already on the fast part of the curve. Modelled at the median 3.4%, 3,000 → 6,000
  now takes 41 turns, a level-2 city sacked to half gets back in 33 (was 37). A curve of 2
  (31 turns) was measured first and rejected: exterminating became the best 100-turn choice
  for 11 of 55 cities (the balance test allows 1 in 10) and level-3 cities more than
  doubled. 1.5 (36 turns) did twice as much for the early game, but the player chose 1.25,
  the gentlest on the late game; it also leaves room under the extermination limit. At
  1.25 / 1.5, by turn 50 (4 seeds, `--garrison`): non-capitals at 6,000 people 7 to 7–13 /
  15–19, Forums built 3–6 to 2–9 / 7–10. Turn 100 at 1.25, 4 seeds, normal then
  `--garrison`: AI net income +35% / +17% (1.5: +44% / +21%), treasuries +17% / −6%,
  level 1 / 2 / 3 cities 11 / 31 / 14 to 6 / 28 / 21 and 13 / 28 / 15 to 10 / 27 / 21,
  basic-tier regiments 84% to 72% / 78% to 75%, land and sea trade routes −31% / −14% and
  −21% / −37% (the AI saves for its governments sooner, ahead of roads and ports),
  factions fallen 3 to 4 / 3 to 2, no invalid orders. Levers: exterminating best after 100
  turns 2 to 4 of 55 cities, "grow, then tax" overtakes normal at turn 43 (was 52), normal
  overtakes high at 86 (was 87). One game ended with Thrace at −8 gold (see the backlog).
  Regrowth for sacked cities was held back, then rejected (below).

- **No regrowth bonus for cities below their old size.** Growing ×1.25 (or more) until a
  city is back to its highest population was proposed so sacks recover sooner. The player
  rejected it: it makes exterminating cheaper (its cost is the halved city's slow recovery,
  and exterminating is already best after 100 turns in 4 of 55 cities, near the balance
  test's limit), it makes recruiting cheaper late on (drafted cities count as below their
  peak), and it mostly helps the conqueror, who holds the sacked cities. The growth floor
  and the 1.25 curve already fixed cities that never recovered; 33–41 turns back is the
  price of a sack.

- **The AI saves for its government buildings.** It had about 1 level 3 city a
  game, and we blamed watchtowers competing with the Senate, wrongly: removing
  them only took level 3 from 0 to 1 (scouts: 0 to 3). Tracing its gold showed 3%
  went on Forums and Senates, while 20 cities at turn 100 had the people for their
  next level. The build loop skipped what it couldn't afford and bought something
  cheaper, so it never saved 500 or 1,200 gold. Levers measured alone, in 8 seeds:
  saving 0 to 14 level 3 cities; never exterminating 1; cheaper government (350 /
  800) 2; fewer people needed (5,000 / 12,000) 0; a lower upkeep limit 0. The player
  chose saving only, which leaves their own rules alone. Real version, 24 seeds
  (normal, then `--garrison`): level 1 / 2 / 3 cities 32 / 22 / 1 to 23 / 20 / 13 and
  32 / 22 / 1 to 24 / 19 / 12; AI income +10% and +12%; soldiers, battles and factions
  fallen about the same; AI watchtowers fell by 60% (23 to 9), since it's usually
  saving when it would build one. Cities at level 2 by turn 50 hardly change: they
  haven't the people yet. Fewer people needed is the lever if early cities matter.

- **People pay per person, not per full 1,000.** Rounding down had no recorded
  reason, and a city earned nothing from growth until the next thousand. The player
  chose this first, over raising flat city gold from 5 to 10. It eases early money
  only a little. 16 seeds, master then this: AI net gold 46 / 83 / 117 to 62 / 92 /
  128 at turns 10 / 30 / 50, buildings per city 1.5 to 1.7 at turn 30. 24 seeds, turn
  100 (normal, then `--garrison`): AI income +16% and +20%, level-3 cities 13 to 14
  and 12 to 14, watchtowers 9 to 12 and 8 to 12; soldiers about the same. Levers still
  measured if it isn't enough, in 16 seeds at turns 10 / 30 / 50: flat city gold 10,
  net 64 / 108 / 158 and 2.0 buildings per city at turn 30, with war pace unchanged;
  first-level buildings a third cheaper, 58 / 112 / 160 and 3.0, but cities changing
  hands by turn 50 fell from 18 to 12. Both overshot: the richest AI doubled its
  gold. Upkeep cuts and more starting gold did little. Those were measured with the
  old rounding.

- **Upkeep ×1.5 for every unit** (per soldier, so tiers and mercenaries keep
  their ratios; training prices unchanged). The playtest found upkeep stopped
  shaping decisions by mid-game. Measured with two new compare rows (AI upkeep as
  a share of income, and a basic spearmen regiment's upkeep against AI income per
  city, at turns 10 / 30 / 60 / 100): a regiment's price fell to about a quarter by
  turn 100 (9.2% → 2.4% of a city's income), since income per city grows about 4×.
  Swept, 8 seeds, open / garrisoned, against master:

  | Variant | Regiment's price, turn 10 → 100 (garrisoned) | AI upkeep % of income, turn 10 / 60 / 100 | Buildings by turn 20 | AI net income, end |
  |---|---|---|---|---|
  | Master | 9.2% → 2.4% | 31 / 16 / 12 | 158 / 157 | 734 / 789 |
  | Upkeep ×1.5 (chosen) | 13.9% → 3.8% | 41 / 22 / 16 | 148 / 145 | 558 / 548 |
  | Upkeep ×2, training ×0.8 | 18.2% → 5.8% | 55 / 32 / 19 | 145 / 143 | 541 / 597 |
  | +5% upkeep per city held past the first | 10.5% → 2.9% | 35 / 18 / 14 | 156 / 156 | 466 / 388 |
  | +10% per city | 11.6% → 3.4% | 35 / 20 / 15 | 150 / 150 | 517 / 642 |
  | ×1.5 and +5% per city | 15.3% → 5.3% | 47 / 27 / 17 | 142 / 140 | 420 / 473 |

  None stops the fade (turn 100 against turn 10: 0.26 on master, 0.27–0.35 for
  the variants); they raise upkeep all game. The per-city rule barely moved the
  price, since the fade is about what each city earns, not how many a faction
  holds; the player rejected it. ×1.5 makes armies cost a third more of income
  all game. With it: cities changing hands within the spread between seeds,
  factions fallen 7 / 7 → 6 / 4, AI regiments per city −7 / −11%, buildings by
  turn 20 −6 / −8%, AI net income −24 / −31%, no AI debt; taxes and conquest
  choices (`npm run levers`) unchanged. Upkeep that grows with each city's wealth
  (soldiers' pay following average city size) would track the fade itself, but
  the player closed the item there: stopping the fade would take mechanics they
  don't want. What should keep armies worth paying for is pressure from the AI
  (see the leader item).
  - Tool fixes found on the way: the simulation's per-round hook ran only on the
    player's turn, so in open games every per-round measure stopped when Rome
    fell (often by turn 30–55); it now runs once a round. The compare report
    counted a fallen faction's negative gold as AI debt; it now counts living
    factions only.
- **Cheaper start: level-1 buildings, training and upkeep.** The early game still
  felt slow: Rome netted ~50 gold a turn, and a Market square took 35 turns to pay
  back in a 3,000-people town. The player chose a split package over the earlier
  third-off-everything test (which slowed conquest): economic level-1 buildings −15%
  (Market square, Fields, Jetty, Tracks 150 → 130, Quarry 200 → 170), military −10%
  (Spear yard 135, Archery range 180, Stables 225, Palisade 180), training gold −10%
  and upkeep −15% for every unit (per soldier, so every tier keeps its trade-off).
  Levels 2 and 3 are unchanged. Upkeep was first cut by 25%: AI net income rose +41%
  at turn 50 but +47% / +69% at turn 100 (treasuries 602 → 1,011 with `--garrison`),
  since upkeep saves every turn, all game; the player trimmed it to 15%. At −15%,
  8 seeds, 50 turns (normal, then `--garrison`): AI net income +13% / +0%, treasuries
  +14% / +1%, upkeep 22% → 18% / 24% → 18% of income, cities not with first owner
  17 → 16 / 15 → 14, battles +17% / +16%, sieges of walled cities 2 → 8 / 3 → 7, sea
  trade routes 3 → 6 / 3 → 6. 4 seeds, 100 turns: AI net income −1% / +4%, treasuries
  +3% / +4%, regiments alive 226 → 246 / 224 → 271 (the AI spends the saving on
  armies), cities not with first owner 24 → 32 / 24 → 26, factions fallen 3 → 5 / 3 → 2,
  level-3 cities 19 → 20 / 20 → 21, basic-tier regiments 75% → 65% / 71% → 60%, sieges
  of walled cities about double and storms 2 → 7 / 1 → 8; no invalid orders or debt.
  Levers: "grow, then tax" overtakes normal at turn 44 (was 43); exterminating is best
  after 100 turns in 4 of 55 cities.

- **Growth +5%, road-or-sea trade, sea trade +25%.** The player asked for more base
  growth, and for cities joined by a road (their land borders) to trade only by land,
  never by sea as well: before, ~20% of route-ends at turn 100 were a sea route doubling
  a land one. Every terrain's growth rate went up 5% (plains 5% → 5.25%, forest and sea
  3.5% → 3.675%, hills 2.5% → 2.625%, mountains and desert 1% → 1.05%), in the terrain
  table rather than as a multiplier, so farms and ports, which add a share of it, grow
  with it. ×1.1 and ×1.2 were measured first; the player wanted a smaller swing. Sea
  trade pays 0.5 / 0.875 / 1.25 per 1,000 people (was 0.4 / 0.7 / 1, as roads still are),
  to make up for the sea routes the road rule removes. A third change, markets
  multiplying only trade (with trade gold +50% and the market's trade bonus doubled),
  was measured and dropped: exterminating became the best choice after 50 turns in
  20–29% of cities (`tests/balance.test.ts` allows 15%), since occupied cities earned
  less while plunder didn't change, and cities changing hands fell 19–36%. Shipped,
  against master, 8 seeds, 50 turns (normal, then `--garrison`): AI net income +5% /
  +15%, treasuries −3% / +15%, cities not with first owner 16 → 14 / 14 → 13, battles
  −1% / −6%, level-2 cities 19 → 23 / 20 → 22, sea routes 6 → 2 / 6 → 3. 4 seeds, 100
  turns: AI net income −4% / +29%, treasuries 659 → 682 / 626 → 711, cities not with
  first owner 32 → 25 / 26 → 25, factions fallen 5 → 4 / 2 → 3, level-3 cities 20 → 23 /
  21 → 24, sea routes 35 → 17 / 24 → 17, trade 24% → 18% / 22% → 19% of AI city gold;
  no invalid orders or debt. Levers: exterminating best after 100 turns in 2 of 55
  cities (was 4), "grow, then tax" overtakes normal at turn 40 (was 44).

- **Markets multiply only trade; farms and a port's catch carry the early game.** The
  player wanted the market to be a trade building, and the early economy to come from
  farms and ports. Before, the market's +25 / 50 / 80% on everything but trade was 18% of
  AI city gold at turn 25 and 29% at turn 100, while trade was 0% and 9%. Now the market
  adds +100 / 200 / 300% to trade gold and nothing else (was +50 / 100 / 150%), and lets
  a city train scouts (instead of needing level 2). Farms pay 0.5 / 1 / 1.5 gold per
  plains tile (was 0.25 / 0.5 / 0.75) and add +25 / 50 / 75% growth (was +20 / 40 /
  60%; +30 / 60 / 90% was measured first, and the player stepped it down: level-3
  cities went 23 → 31 by turn 100). A port's catch pays 0.2 / 0.4 / 0.6 gold per fishing ground (about 2 / 4 / 6 for
  a median city), a small help early; ports stay mainly for trade, their growth bonus
  unchanged. The AI builds farms where it built the market (second), and the market only
  once the city has a trade route. This is the change dropped earlier (see above), and it
  broke the same guard rail: exterminating became best after 50 turns in 36% of cities
  (16% with the old farm growth), since occupied cities' people no longer earn the
  market's bonus and faster growth refills a sacked city sooner. The fix: exterminating's
  plunder is 30 gold per 1,000 people (was 40), which brought it to 4–5%. Raising
  people's gold to 5 per 1,000 instead also fixed it but put AI income up 37–65%. The
  player then had exterminating kill 40% of the people (was 50%); with farms at +25%
  it's best after 50 / 100 turns in 9% / 7% of cities (with loot back at 40, 36% / 40%,
  so the loot cut stays).
  Shipped, against master, 8 seeds (50 turns, then 100): AI net income +3% / −10%,
  treasuries +10% / +3%, cities not with first owner 15 → 16 / 26 → 28, factions fallen
  1 → 0 / 3 → 4, battles +6% / +2%, level-3 cities 1 → 1 / 23 → 28 (level 1: 10 → 5 at
  100), trade 4% → 5% / 18% → 25% of AI city gold, AI scouts 17 → 5 / 20 → 16 (markets
  come later now); no invalid orders or debt. Farms are 14% / 10% / 8% of AI city gold at
  turns 25 / 50 / 100 (was 1–3%). Levers: grow-then-tax overtakes all-high at turn 68
  (was 70), plain normal at turn 100 (was 84); exterminating best after 100 turns in 4
  of 55 cities (was 1).
- **Terrain defense −25%.** Forest +7.5%, hills +11.25%, mountains +18.75% (was 10 / 15
  / 25%): the player found rough-ground fights too lopsided. Measured with the change
  above (it's in the same numbers).
- **Trade traffic: smaller, slower, fewer.** Ships 1.3 → 0.9 size and 28 → 16 speed,
  carts 1.6 → 1.1 and 14 → 8, one vehicle per 10 gold of trade (was 6) and at most two
  a route (was four): the traffic cluttered the map.
- **One level of a building in the queue at a time.** Queuing walls 1 used to offer
  walls 2 straight away, stacked behind it. The player wanted the next level only
  once the one before is finished, as the government already works for the others.
  The AI was unaffected: it only builds into an empty queue.

- **No limit on how many buildings a city can hold (2026-12-23).** Offered as a way to make
  cities specialise (a fortress, a market town, a recruiting ground) so the build order
  isn't the same every game; the user advised against it. Variety in what a faction
  fields comes from culture rosters instead (see "Culture rosters").

## Economy tuning history

The economy was retuned several times; the lesson each time:
1. Money was too tight (markets paid back in 50 turns) → raised income,
   cheaper markets, stronger mines, higher upkeep.
2. Then the late game overflowed (100k+ cities, AIs hoarding 40k gold) →
   cut capacity, smaller starting cities, then **capacity tied to the
   government level**, which solved it (largest cities ~23k at turn 100,
   AI treasuries ~1k).
3. The AI needed explicit rules to spend well: defense training first, then
   building (keeping a small reserve), then field regiments; it saves for a
   building once it has 5 regiments per city.
4. **The economic levers were measured with buildings in the model**
   (`npm run levers`, `tools/economy.ts`): a peacetime economy where cities
   build up as the AI does. A first model without construction said high
   taxes always win and low taxes never pay; that was wrong, because growth
   pays back through higher levels and better buildings. With them:
   - Taxes: all-high leads for most of a game, but "grow, then tax" (low
     until a city has the people for its next level, high after) overtakes
     it around turn 70 and ends 100 turns ~55% ahead. That's the intended
     play. The AI keeps normal taxes, except that a full city (95% of its
     capacity) pays high: it can't grow, so that costs nothing. That lifted
     AI income ~11% and got more of its cities to level 3 in full games.
   - Conquest: exterminating pays most for ~10 turns (its plunder is ~6
     turns of the city's income, and halved cities regrow fast); occupying
     overtakes it after ~18 turns, enslaving sits between (and, since its
     losses were halved, is the best 25-turn choice in about half the cities).
     The AI enslaved, or exterminated when short of gold, and never occupied
     (changed since: see "The AI occupies", under Sieges).
   - Population caps (8k / 20k by level, then the land) matter: a city at
     its level cap gains nothing from low taxes.
   - Accepted exception: exterminating a big city (near its level's cap)
     can pay a poor conqueror more even over 50–100 turns, because the
     plunder buys early buildings and the halved city regrows fast.
     Camulodunon, taken by a faction with 394 gold, was +15% at 50 turns.
     Cutting plunder (30 gold per 1,000, or no level bonus) was measured and
     rejected: the exception is fine as long as it stays rare.
   `tests/balance.test.ts` keeps these trade-offs from collapsing: it allows
   exterminating to be the long-run best for only a few cities.
Always measure before and after: `npm run compare -- --base master`
plays the same seeds with both versions (one game is too noisy: a single
early war changes everything after it), `npm run simulate` shows one game
in detail, and `npm run levers` covers the economy.

- **Farms and ports earn a trickle of gold** (0.5 / 1 / 1.5 per plains tile
  and per sea tile on the coast), and the port's growth bonus went from
  +20/40/60% to +30/60/90% (still scaled by the sea share). Growth
  compounds through city levels (farms bring the Forum at turn 46 instead of
  54, the Senate at 79 instead of 99, and nearly double a city's income by
  turn 100), but on its own it only caught up with gold buildings around
  turn 90, so Fields paid for themselves in a third of level-1 cities and a
  Jetty almost never (its +8% growth at the median sea share hardly
  compounds). The player chose a smaller trickle plus stronger ports over a
  big trickle (it would make farms out-earn the market) or growth alone.
  Modelled, one city at a time: Fields pay back by turn 41 (was never),
  a Jetty by 38 (was never), the market (29) and quarry (15) unchanged;
  farms + port + market earns 6,135 gold by turn 100 against 3,328, while
  gold buildings still lead over the first 50 turns. In 8 AI games the
  AI's median income rose 11% (311 to 345), it built more farms and ports,
  and still nobody went into debt; cities taken 197 (was 219), factions
  fallen 13 (was 12).

- **Trade between a faction's own cities.** Roads were movement only and last in
  the AI's order; ports paid a trickle per sea tile. Now a land route joins two own
  cities whose land borders, both with roads; a sea route two own ports within 6 / 16
  / 40 sea steps. The player chose own cities only (no diplomacy: every faction is at
  war; trade pacts later opened routes with partners, see Diplomacy) and the building at both ends. A route runs at the lower level and pays each
  end 0.4 / 0.7 / 1 gold per 1,000 people at the other end; a siege at either end cuts
  it. Routes are mapped once at setup (`City.landNeighbours`, `City.seaDistances`).
  The market became trade-focused: +25 / 50 / 80% on other income (was 30 / 60 /
  100%), +50 / 100 / 150% on trade. Sea trade replaced the port's per-tile gold.
  Peacetime gold by turn 25 / 50 / 100: 48k / 143k / 573k to 45k / 142k / 675k (the
  early dip is the weaker market before routes exist). 4 seeds, normal then
  `--garrison`: AI net income −2% / −1%, treasuries +13% / +2%, city levels and
  factions fallen about the same, battles −4% / −17%; trade is 13–20% of AI city gold
  at turn 100 (22–36 routes), and no AI city built level-3 roads or ports. At
  start-size cities a pair of Tracks pays back in 60 turns, of Jetties 75 (faster as
  cities grow); a market square in 38 without trade (was 29), 21 with it. Rome
  gains most: its cities share coasts, so a Roman port has up to 6 partners, against
  1–3 for most AIs. A coastal city with no port of its own in range earns nothing
  from a port but its growth.
- **Enemy armies cut trading roads.** A land route runs along its road; a foreign army
  on the road or next to it (its zone of control) cuts it, paying nothing while it
  stays. The owner is told once when it's cut and once when it's open again
  (`City.cutRoads`); the map draws built roads by level and the player's own cut roads
  in red dashes. Cut status isn't shown for other factions' roads: it would give away
  armies in the fog. With the movement change above, 4 seeds against master (normal,
  then `--garrison`): AI net income +10% / +10%, battles +27% / +21% (armies move fast
  along roads), land trade routes at the end 10 to 12 / 10 to 14, trade 17% to 18% /
  15% to 22% of AI city gold, factions fallen 3 to 3 / 2 to 3, level-1 cities 9 to 12 /
  8 to 10; no invalid orders or debt. **The AI almost never cuts a road**: 0–1% of land
  route-turns. A trading road joins two cities of one faction, so it runs through that
  faction's interior, and only about 5 exist at a time. AI raiding was built and
  measured (spare regiments sent to sit on a rival's trading road): even with a 12-tile
  reach, a rival road was in range 5 times in 121 chances, and none was ever occupied.
  The player chose to ship without it, so cutting roads is a tool for the player.

- **Prices and citizens' gold doubled.** AIs were left with a hoard late in the game, and
  the people a militia regiment takes cost a city little. The player chose a flat ×2 as a
  first step, to tune from: building costs, training, upkeep, and gold per 1,000 people
  (4 to 8). Mercenaries follow training. Starting gold (1,000 to 2,000) and plunder (5 / 15
  / 30 to 10 / 30 / 60 per 1,000) doubled with them: with plunder left alone, exterminating
  stopped being the best quick gold (`tests/balance.test.ts`). Trade, mines, farms, fishing,
  wages, scouts, diplomats, boats and watchtowers kept their numbers, so they count for half
  as much. 16 games each (8 seeds, open and garrisoned, 150 turns), medians:

  | | Before | ×2 |
  |---|---|---|
  | AI treasury, turn 100 / 150 | 1,310 / 95,026 | 1,501 / 57,344 |
  | Trade, share of AI city gold, turn 150 | 56% | 34% |
  | Militia, share of soldiers, turn 25 / 50 / 100 | 42 / 32 / 20% | 48 / 38 / 21% |
  | Regiments trained | 672 | 591 |
  | Attacks | 400 | 391 |
  | Cities not with their first owner, turn 150 | 42 | 40 |
  | Factions fallen | 10 | 9 |

  - *Not solved:* the late hoard is smaller, not gone, and the AI fields more militia early.
    A regiment's lost taxes doubled, but so did its price, so militia are as good a deal as
    before.
  - *Turned down: much dearer upgrades.* On top of the ×2, level 1 / 2 / 3 of every building
    at ×1 / ×3 / ×6 of the old costs left 4,009 at turn 150 (16 games), but half as many
    level-3 cities at turn 100 (22, from 40): too stark, and it only delays the hoard.
  - *Why the hoard forms* (12 games on the ×2): cities run out of levels. By turn 150, 97%
    are level 3, and AIs with more gold than everything left to build in their cities would
    cost hold 84% of all AI gold. Level 3 also has no people limit but the land, so income
    triples from turn 100 to 150. More city levels, with a limit on level 3, is the idea to
    try; the player chose to ship the ×2 alone for now.
  - *Shortening the level-3 port's range* (40 to 20) barely cut trade: big cities still have
    enough partners in reach. With dear buildings trade needed no cut, since level-3 ports
    come later.

- **Squalor costs people.** It only lowered order, and at level 3 it began at 30,000
  people, more than most cities ever reach (a late median of about 27,000), so nothing
  slowed the late jump in income. The player chose for it to make cities shrink, most of
  all under high taxes, and to hold for cities that aren't upgraded. At its worst a city
  loses 1 / 2 / 4% of its people a turn under low / normal / high taxes
  (`ORDER.squalor.peopleLost`), and level 3 runs from 20,000 to 40,000 people (was 30,000
  to 60,000). It starts at the people the next level needs, so it never keeps a city from
  upgrading. 16 games each (8 seeds, open and garrisoned, 150 turns), medians, on top of
  the doubled prices:

  | | ×2 alone | Growth slowed to a stop | 1% / 2% high | 2% / 4% high | 2% / 6% high | 3% / 6% high |
  |---|---|---|---|---|---|---|
  | AI treasury, turn 150 | 57,344 | 20,362 | 16,429 | **18,981** | 16,034 | 15,153 |
  | All AIs' income, turn 150 | 46,962 | 38,832 | 35,412 | **36,194** | 37,510 | 33,520 |
  | Militia, share of soldiers, turn 50 | 38% | 37% | 36% | **37%** | 37% | 37% |
  | Level-3 cities, turn 100 | 40 | 40 | 40 | **39** | 38 | 40 |
  | Attacks | 391 | 360 | 357 | **333** | 328 | 359 |
  | Factions fallen | 9 | 9 | 8 | **9** | 9 | 10 |

  The four strengths are within the spread between games, so 2 / 4% was picked for play:
  felt under high taxes without emptying a city fast. Slowing growth to a stop was
  replaced by it: that never made a city shrink. Fewer attacks is the cost to watch.

- **A siege no longer stops all building.** While one city was besieged the AI built
  nothing anywhere, however rich. Now it keeps `AI.siegeReserve` (2,000) for the army and
  builds in its other cities with the rest. It was suspected of causing the late hoard;
  it doesn't. 16 games each (8 seeds, open and garrisoned, 150 turns): AIs have a city
  besieged in 2 to 5% of their turns, holding 1 to 3% of their gold, and reserves of
  1,000 / 2,000 / 4,000 left all AIs' gold at turn 150 at 104,514 / 94,224 / 93,154
  (92,198 before), with attacks, militia and factions fallen unchanged. Kept because it's
  the sensible rule.
  - *What does hold the gold* (12 games, AI turns after 100 with 5,000 gold or more): 87%
    of its cities are building, so buildings take what they can. But 92% train nothing,
    and upkeep is 9% of income: field regiments are trained in one muster city, one a
    turn, whatever the size of the empire.
- **A rich empire raises armies in more than its muster city.** The answer to the hoard
  above: with `AI.extraMusterGold` (2,000) in hand and upkeep under
  `AI.extraMusterUpkeepShare` of income, one more city for every
  `AI.citiesPerExtraMuster` held trains field regiments, nearest the target first, and
  keeps them until they launch. 24 games each, 150 turns, one extra city per N cities /
  upkeep limit; the last row is 8 games with Rome's AI given a head start and without this
  rule, standing in for a good player; the others are 8 seeds, open and garrisoned:

  | Median at turn 150 | None | 5 / 15% | 5 / 30% | 3 / 30% | **2 / 30%** |
  |---|---|---|---|---|---|
  | All AIs' gold | 94,224 | 85,342 | 105,226 | 53,455 | **58,954** |
  | Upkeep, share of income | 11% | 13% | 14% | 16% | **16%** |
  | Soldiers | 34,436 | 37,948 | 41,065 | 41,519 | **44,389** |
  | Attacks | 375 | 369 | 368 | 360 | **388** |
  | Cities changed hands | 42 | 43 | 43 | 40 | **42** |
  | An AI reaches 20 cities (of 16) | 11 | 15 | 12 | 7 | **8** |
  | The strong stand-in reaches 20 (of 8) | 5 | 6 | 6 | 5 | **6** |

  Picked for spending the hoard on the most soldiers. It doesn't make games faster or the
  AIs harder to beat: how they use their armies is the next thing to look at.
- **An AI attacks several cities at once, and a siege calls back only the armies near it
  (2026-12-24).** Two limits held big empires back: every army marched on one target
  however many cities the empire had, and one besieged city recalled every field army on
  the map. Now it campaigns against one more city for every `AI.citiesPerFront` (4) it
  holds, each army on the nearest, and only armies within `AI.reliefRadius` (12) tiles go
  to a siege. Picked from 1,004 games of 150 turns over three rounds: 18 single changes,
  11 combinations, then 6 finalists on fresh seeds. The last two rounds, 32 games between
  AIs and 40 against the strong stand-in (Rome's AI with a head start and the old rules):

  | Mean | Before | **4 cities / 12 tiles** |
  |---|---|---|
  | Factions fallen by turn 100 / 150 | 6.4 / 9.5 | **8.1 / 11.2** |
  | Biggest AI's cities at turn 150 | 22.0 | **32.0** |
  | An AI reaches 30 cities | 4 of 32 | **21 of 32** |
  | The stand-in's cities, turn 100 / 150 | 18.5 / 24.7 | **14.9 / 17.3** |
  | The stand-in is conquered by turn 100 / 150 | 1 / 4 of 40 | **6 / 17 of 40** |

  The gain is speed. The stand-in's losses came mostly from one of the two rounds
  (23.4 to 11.4 cities at turn 150, then 25.6 to 21.2 in the last), so how much harder
  it makes the AIs is uncertain. No invalid orders or stuck turns, and no AI in debt
  for more than 7 rounds.
  - *Tried and left out*, each alone and within luck: preferring bigger cities, waiting
    near the target for a second army, bigger armies when rich, other weights for
    distance and for the leader's cities, setting out at even odds, finishing off
    factions with 1 or 2 cities.
  - *Left as a proposal, since retired*: more ready war on the leader, which adds most of the
    difficulty and keeps the biggest AI in check
    (see "War on the leader, retired").

## Game structure

- **Play any faction, Rome by default.** The start screen lists all 16 (colour, cities,
  culture) and a Random entry; `createGame` makes the pick the human and every other
  faction an AI, leaving the scenario data alone. Small factions are hard starts, and
  that's part of the replay value. The rules never assumed Rome, so nothing else changed.
  Random rolls a fresh seed: the scenario's seed is fixed, so rolling from it would
  always give the same faction.

- **One bar along the bottom instead of a side panel and a floating bar.** The selected
  city, army, scout or tile is described on its left; Army / Town tabs over ten fixed
  slots in the middle; four order buttons on the
  right; ◀ Cities ▶ and End turn in the corner. Orders that don't apply are disabled with
  the reason, not hidden, so the buttons don't move about. Building, recruiting and
  retraining stay in the city screen, which the bar's Build / Recruit / Retrain open;
  the city screen keeps the full figures, the income lines and the tax rate. Reports sit at the top left, where the side panel was, so
  the faction list keeps its full height. Watchtowers
  aren't selectable: a tower has no orders, so its tile is selected instead. The game
  needs a window of at least 1280 × 720, so the layout has one size range to fit.

- **Campaign goals: a short campaign won over rivals, a long one over cities and key
  cities (2026-12-23).** Key cities alone rarely ended a game (2 of 16 100-turn games) and
  gave the player nobody in particular to beat. Three presets now: *Short* (the default):
  a faction's two rivals have fallen, to anyone, and it holds 12 cities at the end of its
  turn; *Long*: 20 cities and 4 of the 6 key cities for 5 turns; *Conquest*. Any faction
  can win, the AI included. The user's calls: rivals over key cities for the short game,
  cities plus key cities for the long one, Carthage and the Samnites for Rome, Short as
  the default, two rivals for everyone.
  - *Why a city count as well as rivals:* rivals fall to anyone, so in every one of 8
    baseline games some faction's rivals were all gone by turns 18–37 while it was still
    small.
  - *Picked from games* (8 seeds × 150 turns, passive player, open / garrisoned, goals
    off and each round's standing recorded, so one set of games gives every threshold):

    | Short, cities | AI wins before turn 50 | ...by turn 150 | Median turn |
    |---|---|---|---|
    | 8 | 6 / 4 of 8 | 8 / 8 | 34.5 / 49 |
    | 10 | 2 / 2 | 8 / 8 | 64 / 75.5 |
    | **12** | 2 / 1 | 7 / 7 | 67 / 90 |
    | 15 | 0 / 0 | 7 / 7 | 67 / 94 |

    | Long | AI wins by turn 100 | ...by turn 150 | Median turn |
    |---|---|---|---|
    | 20 cities + 3 key cities | 1 / 1 of 8 | 3 / 5 | 103 / 123 |
    | **20 + 4** | 0 / 1 | 2 / 4 | 111.5 / 136 |
    | 25 + 4 | 0 / 1 | 2 / 3 | 111.5 / 130 |

  - *Dropped: the AI finding a rival's city ×0.8 as hard to take.* With it an AI won a
    12-city short campaign before turn 50 in 4 / 5 of 8 games (2 / 1 without). The AI
    plays as it did; the goal only decides when the game is over.
  - *Two rivals each.* Egypt and Numidia had one, and were the most frequent winners at
    8 and 10 cities. Egypt gained the Greeks and Numidia Spain; recomputed from the same
    games at 12 cities, an AI wins before turn 50 in 1 / 1 of 8 and by turn 150 in 7 / 6.
  - Simulations, tests and `npm run compare` play a long campaign unless told otherwise
    (`--victory`), so whole games run their length whatever the start screen's default.

- **Difficulty: Easy or Hard, and Hard is about you (2026-12-24).** The earlier idea was
  more or less gold for the AI. The user wanted difficulty to be how the AI *behaves*: how
  readily it attacks the strongest faction and the player, and how it deals with them.
  Every such number is now an attitude (`data/difficulty.ts`, read by `attitudeTo`): the
  soldiers needed to start a war, and how hard their cities look.
  A player who leads gets the harsher value of the two, never both multiplied. Easy is
  the game as it was, move for move (until opinions came, 2026-12-25; see Opinions); Hard (first draft) changes only the attitude to
  the player. No level changes the AI's gold or what it sees.
  - **Two levels, not three.** An Easy gentler than today and a Normal were drafted and
    dropped: the user wanted today's game and a harder one.
  - **Measured** with the AI playing Rome in the player's place, on today's attitudes:
    *ordinary* (no head start) and *strong* (3× gold, full armies). 16 seeds each, 150
    turns. "Fall" is the turn by which half the ordinary Romes were conquered:

    | Hard | War bar | Cities look | Pacts | Peace | Ordinary: fall | Strong: cities, turn 100 / 150 | Strong: conquered |
    |---|---|---|---|---|---|---|---|
    | None (Easy) | ×1 | ×1 | usual | usual | 117 | 27 / 39 | 2 |
    | A | ×0.75 | ×1 | no | when losing | 38 | 31 / 39 | 4 |
    | B | ×0.5 | ×1 | usual | usual | 78 | 22 / 29 | 5 |
    | C | ×0.5 | ×0.75 | no | when losing | 40 | 31 / 42 | 3 |
    | D | ×0.25 | ×0.5 | no | when losing | 46 | 12 / 14 | 11 |
    | E | ×0.5 | ×1 | no | usual | 60 | 30 / 41 | 3 |
    | F | ×0.25 | ×0.5 | no | usual | 50 | 12 / 15 | 11 |
    | **G (chosen)** | **×0.25** | **×0.5** | **usual** | **usual** | **70** | **23 / 32** | **5** |

    F pushes back hardest on a strong player, but the user didn't want a flat rule against
    trade and alliances. G leaves diplomacy to the usual rule, that an AI signs nothing with
    a faction it means to attack. It's a milder Hard: AIs start about 8 wars a game with the
    strong stand-in (under 1 on Easy), yet its 7 cities fewer at turn 150 (± 6) are within
    luck. A starting point, to be judged by playing it. Refusing peace mostly hurt a losing
    player. No invalid orders or stuck turns, and no AI in debt for more than 3 rounds.
  - *Tried and left out*, each alone against the strong stand-in (16 games) and within
    luck: the leader's cities looking easier still (×0.35), neighbours allying sooner
    against it, and refusing it pacts and peace.
  - *Built but unused:* a readier war on the leader, the leader's `warStrength`
    (see "War on the leader, retired").
- **Victory: key cities, chosen on a start screen; no time limit.** Being the last
  faction standing needs some 14 factions to fall, at about 2 per 100 turns, so a game
  almost never ended. Two presets: *Conquest* (last standing, as before) and *Key cities*
  (the default: hold 4 of the six great capitals, Roma, Carthago, Pella, Corinthus,
  Antiochia and Alexandria, at the end of 5 of your turns in a row). Last standing always
  wins. A third, *Time limit* (key cities, or the best score once turn 150 is over), was
  built and dropped at review: the player didn't want a game decided by the clock.
  Any faction can win on key cities, so they put pressure on the player; the first turn
  one holds 4 is announced to everyone and the status line counts down. 4 of 6 is more
  than half, so only one faction can be counting at a time. Once a game is won,
  `applyAction` refuses every order: the map can be viewed, nothing moves. The AI doesn't
  chase key cities (it still targets whatever is cheapest). Measured with the default
  preset, over 8 seeds × 100 turns, with and without `--garrison`: no game won, every
  other number identical to before; the most key cities one faction held was 2 (2–3).
  Over 4 seeds × 150 turns with `--garrison`: one AI win, Egypt on turn 143 (Pella,
  Corinthus, Antiochia, Alexandria, warned on turn 139). The east is the easy route, as
  expected: Macedon and the Greeks are small. In two other seeds an AI held Roma by
  turn 150, garrison or not.

- **A turn is a year, from 218 BC; the game ends with a chronicle.** (Since 2026-12-12 a turn is a
  season, two a year, so generals age believably: "Generals earn names; they age".) A bare turn number
  gave no sense of the setting. Years over seasons, as seasons would want season rules:
  150 turns run from 218 BC to 69 BC, and 1 BC is followed by AD 1 (no year 0). The year
  arithmetic is in `core/calendar.ts` so log text can use it. Every round adds a snapshot
  of each faction's cities and soldiers to `state.history`, and key moments go to
  `state.chronicle` through `addLog`'s `chronicle` flag, so they match the reports: factions
  falling, key cities and the player's cities changing hands, the player's generals rising
  and falling, revolts, and the key-city race. Every faction's generals swamped it (370 of
  391 moments in one game), so only the player's count. The game-over screen's Chronicle
  tab charts cities by year (an inline SVG, the player's line thicker) and lists the
  moments. Measured at turn 150 (4 games, with and without `--garrison`): the history is
  55–62 KB of JSON and the chronicle 1.4–2 KB (17–23 moments), on a state of about 500 KB
  without them.

- **Save and load: an autosave, 3 slots, and files** (Phase 9). A save is the whole
  `GameState` as JSON with a header (`saveVersion`, the scenario's name, the turn and the
  player's faction for the label, "Rome · 187 BC · turn 32"); the map topology isn't saved but
  rebuilt from the scenario, so a save for another scenario is refused. Saves live in the
  browser's `localStorage` (for ease) and download and upload as `.json` files (backups,
  other computers). The autosave is written at the start of each of the player's turns,
  once the AI turns are done; Continue on the start screen loads it. A save from another
  `saveVersion` is refused with a message rather than migrated: migrating is work for
  later, and the version is bumped whenever the state's shape changes (AGENTS.md). Loading
  replaces the controller's state (an AI turn still playing for the old game stops at its
  next step) and starts the view fresh on the player's capital; this turn's reports are
  dropped. Saving is on the player's turn only (or once the game is over), so a save never
  starts mid-way through an AI turn. A save at turn 50 loaded and played on to turn 60
  matches a game that never stopped (`tests/save.test.ts`). Size at turn 150: 0.50 MB
  (about a third of it the map tiles), well within `localStorage`'s usual 5 MB.

- **3D campaign map** (three.js), tilted camera, raised terrain. The 2D
  canvas map was removed. Models are built in code; real `.glb` files can
  replace them via `models/models.json`.
- **An army is one standard-bearer** with a banner showing its strength and a
  pip per regiment, whatever it contains. It only animates while actually
  moving (walks tile to tile over land, including when merging into another
  army). A garrison isn't drawn: the city's banner shows its strength
  instead; half-mast banner = undefended; enemy cities in fog show a plain
  banner.
- **Panels**: box grids for regiments, units and
  buildings, with queues below. Minimal explanatory text (the player found
  the UI too wordy): show what's blocked and why; details go in tooltips.
- **No army block in the side panel.** Its size, owner, upkeep and "Choose
  regiments to order" took space the regiment cards in the bar already
  cover; the panel keeps only an army's orders (march, what blocks it,
  Besiege).
- **Cards in a bottom bar, facts and city work in the side panel.** One panel
  held too much. The selection bar (bottom centre) shows what's selected as
  cards: Army (regiments, ticked for orders) and Town (buildings built), for
  enemy cities too. The side panel (top left) keeps facts, taxes and the
  Construction / Recruitment / Retraining tabs. Selecting a city opens the
  bar on Army. Construction lists only buildings the city can build next
  (`buildingAvailable`): ones it can't yet are hidden, ones it can't afford
  are greyed out. The reports moved under the turn panel to free the bottom.
- **Reports** replace the log: notifications at the start of the player's
  turn, filtered to what concerns them plus world news. They last one turn:
  ending the turn clears them, and there's no history view (a running log
  piled up). They're a stack of tokens at the bottom left, one per report in
  its kind's colour, opened one at a time in a report screen (no backdrop,
  like the Overview) that names the factions concerned: a list of one-line
  texts was hard to read, and opened entries pushed the rest down. Past
  eight tokens the rest fold into a "+N" token, so the stack never reaches
  the title.
- **World news is pruned to what changes the player's game.** Others'
  generals rising and falling, and ordinary cities changing hands, made up
  most of ~4 reports a turn (passive Rome, 60 turns, seeds 1–2) and read as
  noise. Now `major` (heard by everyone) is only: a faction falling, the
  race for the key cities, and a key city changing hands (captured,
  surrendered, its garrison fallen, or revolted). Rebels rising are heard by
  the nearest city's owner only. That's ~0.7 reports a turn. The chronicle
  is unchanged: it doesn't follow `major`.
- **Construction and recruitment come as one summary each**, after the
  other reports: one token per finished building or regiment crowded out
  the reports that mattered, and they're what the player checks together
  at the start of a turn. The log keeps one entry per item; the reports
  group them (`groupReports`).
- **Enemy turns play out on the map.** The player couldn't tell when or
  where they were attacked: the controller ran each AI turn in one go. Now
  it can hand each AI action to the browser (`showAiAction`), which plays
  the ones the player can see (camera glide, faster enemy walks, a clash
  and banner for battles) and skips the rest, so the fog gives nothing
  away. The player chose always-on and quick over a setting: enemy walks
  0.15 s a tile (at most 0.9 s), holds of 80 ms after a move and 450 ms
  after a battle, and a 40 ms pause per AI turn (was 150). A round takes
  about 2 s with nothing in sight and 3–6 s with enemies close; Space or
  Esc skips. Banners never put a verb after a faction's name (Greeks,
  Gauls and Pontus would need different ones).
- **An army that attacks strikes**, with the same clip as a siege's first blow,
  lunging at the target: the player's armies too, whose result opens about a second
  later so the blow can be seen. The player's army that wins its way onto a tile
  strikes, then walks in; an AI army has already walked in by the time its battle
  plays, so it shows no blow. Nor does an attacker that was beaten and fled.
- **Besiegers strike once, as the siege starts, then stand ready.** A strike
  every few seconds kept going off for as long as a siege lasted, and the player
  didn't like it. The map view remembers the first blow, as an army's figure is
  rebuilt whenever its look changes.
- **Money breakdown** in the Overview's Treasury tab (clicking the gold in
  the bar opens it); per-city income line in the city panel. March
  routes are coloured per turn.
- **The scoreboard lives in an Overview window, not on the map.** The
  always-open faction list took a third of the screen's height, and the player
  then wanted nothing floating top right at all. The bar's right end holds the
  gold and Overview; End turn names whose turn it is while the others
  play; a key-city countdown shows in a strip over the bar. Overview (or O)
  opens a tabbed window: Factions, Treasury, and Game (saved games, the
  home for settings as they come; the separate Game menu went into it).
  No dimmed backdrop (the player found it unnecessary): the map stays in view
  and clickable, End turn still works, and it updates live during AI turns.
- **A turn bar across the top during the others' turns.** Once the top-right
  scoreboard went, nothing showed whose turn it was. Shields in turn order,
  the current one larger and named, three either side (dimmed once they've
  played); empty places keep the current shield centred. Event banners moved
  down under it. Each faction's shield (here and on the start screen's
  faction picker) bears an emblem tied to it (Rome the
  eagle, Samnites the bull, Carthage Tanit, Macedon the Vergina sun, Greeks
  the owl, Seleucids the anchor, Egypt the ankh, Gauls the boar, Numidia the
  horse, Germani the Tiwaz rune, Scythians the bow, Thrace the pelta,
  Celtiberians the falcata, Britons the triskele, Dacians the draco, Pontus
  the star and crescent), drawn as SVG in `render/emblems.ts` and keyed by
  faction id, so a faction without one shows its initial and saves are untouched.
- **A compact city screen, in one column.** The large two-column window left
  most of itself empty. Now ~720 px wide: name between the city arrows,
  details in one line with the next level's need, ◀ tax rate ▶ (Make capital
  beside it), then the tabs (Construction as rows, the others as small tiles) with
  everything else in tooltips (income's make-up, land gold, unit stats, why
  something's blocked). The owner and Taxes rows went: it's always the
  player's city, and the selector shows the rate. No governor yet. No
  dimmed backdrop either: the map stays in view, and clicking it closes the
  screen.
- **The bottom bar's ends stand taller than its middle**, and its slot cards
  keep a fixed size, centred, instead of stretching across wide screens.
- **Ledgers, not cards, and one accent for one meaning.** A review of every screen
  found the same bordered box around everything, gold used for headings, borders,
  buttons and money alike, and the figures a decision needs in tooltips.
  - Comparing calls for a table: the Overview's **Cities** tab (idle cities first, as
    they're the ones that need the player), Construction as rows with what the next
    level *adds* (`ui/buildingGains.ts`, worked out from the data so it can't go
    stale), and the battle's losses as win / lose by you / them.
  - Each stance button carries its own odds, so choosing one needs no clicking through.
    The siege screen shows the big percentage only when storming is possible.
  - Gold is for money only; bronze for borders and what's picked; orange for a warning;
    red and green for bad and good. Panels are walnut brown instead of blue-black.
    Headings are in Alegreya (`fonts/`, SIL Open Font License), served from the repo so
    every machine shows the same face. No text under 12 px.
  - With nothing selected the bar's left, middle and buttons are gone and the map shows
    there. This replaces "empty slots drawn": rows of empty boxes said nothing. With
    something selected, orders that don't apply still stay in place, disabled.
  - Spain, Britannia and Dacia changed colour: Spain was a dark red beside Rome's, Britannia close
    to Macedon's blue and Dacia to the Seleucids' orange. Colours are stored in the
    game, so an older save keeps its own.

- **Diplomacy: everyone starts at peace; war starts with an attack.** Until now every
  faction was at war with every other from turn 1, so there was no choosing whom to
  fight. The design (agreed in the diplomacy proposal) keeps it to plain restrictions:
  peace or war, plus alliance and trade pact at peace; no declaration, the attack itself
  starts the war (marching up first, so a border army can still reach its target);
  diplomats carry every offer and must stand in the receiver's land; one offer per pair,
  answered on the receiver's turn, lapsing when it ends (it never blocks a turn); a
  refusal quiets the pair for 5 turns. Only factions at war put out zone of control,
  stop marches, cut roads or see through each other's towers. Allies share sight; an
  ally always joins the defence, but joins an attack only if already at war with the
  defender, so a pact never drags anyone into a war. Breaking faith (attacking an ally,
  a trade partner or a faction within 10 turns of peace) is allowed, but every AI refuses
  the attacker for 20 turns (replaced by opinions, 2026-12-25). Bribes and tribute were left out (the user's call for this
  step). Nothing about it reads the player: the AI answers the player's offers as anyone's.
  - **The AI's war bar.** The proposal's "1.5 times its and its allies' soldiers, +0.5 a
    war" left the world nearly at peace. 8 seeds, 100 turns, normal mode, trade pacts
    capped at 2 (master: 338 battles, 9 factions fallen, 39 pairs that ever fought):

    | Bar (+ per war) | Battles | Factions fallen | Pairs fought | Wars started | Peace treaties |
    |---|---|---|---|---|---|
    | 1.5 (+0.5) | 82 | 5 | — | 10 | — |
    | 1.0 (+0.5) | 90 | 6 | 14 | 13 | — |
    | 0.8 (+0.4) | 145 | 7 | 19 | 27 | 12 |
    | **0.6 (+0.3)** | **188** | **7** | **22** | **35** | **21** |

    0.6 sounds reckless, but soldiers counted are the whole faction's against the target's
    and its allies': an AI goes to war with a neighbour it doesn't outnumber because its
    field army, not its total, does the fighting, and the first city taken usually ends
    the war in peace within a few turns. With no war at all the AIs also stopped training
    field armies, so at peace they train against the neighbour they'd fight first
    (`Assessment.prospect`).
  - **Peace when losing,** first read as "lost a city to them in the last 10 turns",
    signed peace almost as soon as a war began (both sides had usually lost one). Now: it
    lost a city to them lately and hasn't taken one back since, or it has under two thirds
    of their soldiers, or it's fighting two wars. Never while besieging one of their cities.
  - **One trade pact per AI.** Uncapped, an AI signed with every faction a route could
    reach (62 of 120 pairs by turn 100), and since it never attacks a trade partner,
    neighbours locked each other into peace; foreign trade was 64% of AI trade gold and
    income +120%. A cap of 2 still gave 42% and +82%; 1 gives 19% and +35%.
  - **An AI never offers an alliance or trade pact to a faction it means to attack** (a
    war target, or the neighbour it's building up against): the browser check caught one
    offering an alliance and attacking the same turn.
  - **Final numbers,** 8 seeds × 100 turns, master → diplomacy, normal / `--garrison`:

    | Measure | Normal | Garrison | Proposal's target |
    |---|---|---|---|
    | Pairs at war, turn 10 | 120 → 10 | 120 → 9 | ≤ 15 |
    | Pairs at war, turn 25 | 105 → 7 | 105 → 7 | 10–25 |
    | Pairs that ever fought | 39 → 27 | 37 → 25 | 25–45 |
    | Factions fallen | 9 → 8 | 7 → 8 | within 25% |
    | Cities not with first owner | 41 → 40 | 40 → 37 | — |
    | Battles | 338 → 197 | 286 → 179 | — |
    | Wars started / peace treaties | 46 / 29 | 45 / 29 | — |
    | Alliances / trade pacts at the end | 2 / 3 | 3 / 4 | ≤ half the pairs allied |
    | Foreign trade, % of AI trade gold | 19 | 16 | ≤ 33 |
    | AI net income | +35% | +108% | within +15% |
    | Cities at level 3 | 28 → 36 | 23 → 35 | — |
    | AI time per action | +19% | +20% | — |

    Wars are short: pairs at war at any moment fall just under the target, because the
    first city taken usually ends a war in peace, but as many cities change hands as on
    master. The income target is missed, and not by trade: master's world was at war
    everywhere from turn 1 (armies cutting roads, sieges everywhere), and peace itself
    lets cities grow (master's `--garrison` income is also low and noisy, 106–861 across
    seeds). Left for the user to judge rather than tuned away with a new rule. No
    invalid AI orders, stuck turns or AI debt in any run.
  - **The income is kept (2026-12-11).** Measured again after boats and generals' stats
    (16 seeds, 100 turns, normal / `--garrison`, against the last commit before
    diplomacy): AI net income +118% / +81%, gold per AI city +38% / +27%. Most of it is
    peace: bigger cities (people's gold +31% / +19%) and uncut roads to bigger partners
    (trade within a faction ×4.5 / ×3.5). Trade with other factions is about 2% of AI
    income. The user's call: a richer game is more interesting, so the +15% guard is
    dropped. What needs work is how the AI spends it: buildings +134% / +92%, troops
    −22% / −36%, regiments unchanged; cities at level 1/2/3 at the end 10/27/19 →
    3/16/39; AI treasuries all together ×3.8 at turn 100 (median AI treasury 3,221 at
    turn 150, against 852).
  - **Edge factions count the two nearest as neighbours (2026-12-11).** The late hoard was
    mostly isolation: 78% of the gold held by AI factions with 1,000+ at the end sat with
    factions that had no neighbour (no land touching theirs, no foreign city within 6
    tiles: Scythia, Germania, sometimes Egypt). With no neighbour they had no war target
    and no prospect, so no muster city and no field training; they built out and saved
    forever, and 2 factions were never at war all game. Before diplomacy everyone was at
    war with everyone, so they marched on distant cities. Now `neighboursOf` adds the
    `AI.nearestNeighbours` nearest living factions when it would be empty, however far
    (boats carry the army when the sea is quicker). The sweep, 8 seeds × 100 turns,
    normal / `--garrison`:

    | Measure | Master | Nearest 1 | **Nearest 2** | Radius 9 (all) | Radius 12 (all) |
    |---|---|---|---|---|---|
    | Factions never at war | 2 / 2 | 0 / 0 | **0 / 0** | 0 / 0 | 0 / 0 |
    | All AI treasuries, turn 100 | 23.8k / 23.3k | 10.0k / 7.6k | **9.1k / 8.1k** | 6.5k / 7.5k | 7.9k / 9.2k |
    | …held by factions with no neighbour | 77 / 65% | 2 / 0% | **1 / 0%** | 0 / 0% | 0 / 0% |
    | Factions fallen | 10 / 8 | 10 / 9 | **10 / 9** | 9 / 9 | 8 / 7 |
    | Cities not with first owner | 41 / 38 | 42 / 42 | **41 / 44** | 42 / 40 | 39 / 35 |
    | Wars started | 46 / 41 | 50 / 46 | **49 / 49** | 67 / 53 | 56 / 44 |
    | Largest faction at the end; lead | 20; 5 | 22; 5 | **19; 5** | 20; 8 | 18; 6 |
    | Cities at level 1 / 2 / 3 | 4/17/38 | 3/16/39 | **3/18/38** | 4/26/28 | 2/17/37 |
    | AI soldiers | 26.0k | 26.6k | **26.6k** | 27.5k | 32.8k |
    | Games won by turn 150 (24 seeds) | 14 | 10 | **14** | — | — |

    Every variant met the targets at 100 turns. A wider radius changes every faction, not
    only the isolated: 9 tiles started 46% more wars and Egypt won 4 of 8 games; 12 tiles
    put 26% more soldiers in the field and fewer factions fell. Nearest 1 and 2 were close;
    2 was picked over the plainer 1 (the user's call) because with a single rival an edge
    faction tended to lock into one long war, and fewer games ended in a victory (10 of 24
    against master's 14). No invalid AI orders, stuck turns or debt in any run.
    A built-out AI with gold to spare gets no other way to spend it for now: re-measure
    first; a standing reserve belongs to the AI defence proposal.
  - **Late-game trade (found by this sweep; left as it is).** In every game that reaches turn 150
    without a winner, master's included, AI income is 20–70k gold a turn (about 900 at
    turn 100): level-3 cities grow to 25–35k people, every level-3 port trades with every
    partner port in range (100–300 routes for the largest factions), and with markets
    trade is most of it; upkeep is about 2%. Victories usually end games first.
    Measured over time (8 seeds): trade is 16% of AI income at turn 100, 46% at 125 and
    76% at 150, as level-3 ports (40 steps: the whole sea) arrive after turn 100. A cap
    of K routes per city was proposed (2026-12-11); the user chose not to fix it. Most games are
    won before it shows. Don't propose it again unless the user asks.

- **Opinions and reputation (2026-12-25).** Nothing the AI did depended on what had passed
  between two factions, except refusing everything for 20 turns from one that broke faith.
  Now each side of a pair has its own opinion of the other (`Relation.opinion`), and each
  faction a reputation with everyone (`GameState.reputation`); the AI reads the sum
  (`viewOf`) when it decides on wars and pacts. Rules in `systems/opinions.ts`, numbers in
  `data/opinions.ts`.
  - **One opinion a side, not one a pair.** A shared number made an attacker dislike its own
    victim, and the leader dislike everybody.
  - **Occupying a city earns no reputation.** At +5 each, conquerors of 20 cities reached a
    reputation of 100 by turn 100 and were the best liked on the map. At 0 the leader ends
    up disliked and quiet factions mildly liked.
  - **Reputation heals** (the user's call). The alternative, where it feeds itself past a
    point, took one betrayal from -50 to -82 in 50 turns, with almost no way back. It fades
    at the same rate as opinions: -50 is -18 after 50 turns.
  - **Ending a pact is free** (the user's call: a cost wasn't worth its rule). Attacking
    within 5 turns of it is still a breach of faith, so it can't be used to dodge one.
  - **Measured** over 12 seeds × 150 turns, the AI playing Rome with no head start (*even*)
    or with 3× gold and full armies (*strong*). Means a game; * = the change is beyond
    luck (95% interval of the paired differences):

    | | Even: before | Even: after | Strong: before | Strong: after |
    |---|---|---|---|---|
    | Wars started | 42.6 | 55.2 * | 36.0 | 44.1 * |
    | ...on the leader | 2.0 | 9.2 * | 0.6 | 4.5 * |
    | ...on Rome | 2.2 | 2.4 | 1.1 | 4.7 * |
    | Battles | 367 | 427 * | 327 | 339 |
    | Cities changing hands | 150 | 171 * | 140 | 145 |
    | Alliances signed | 23.1 | 24.7 | 25.9 | 20.5 * |
    | Trade pacts signed | 14.0 | 10.7 * | 13.9 | 12.2 * |
    | Pacts ended by war | 4.6 | 2.7 * | 3.5 | 1.7 * |
    | Offers refused | 68% | 67% | 63% | 62% |
    | Rome's cities, turn 150 | 3.1 | 3.5 | 40.2 | 37.2 |
    | Largest AI's cities, turn 150 | 35.1 | 27.6 * | 10.2 | 13.1 |

    No invalid orders or stuck turns, and no AI in debt for more than 3 rounds. It makes a
    livelier world, not more pacts: AIs still refuse two offers in three.
  - **Tried and left out:** no dislike of the leader, or opinions counting half as much for
    war (either gave back much of the gain in wars, and nearly all of it on the leader in
    strong games); disliking the leader twice as fast (nothing clear).
  - **Hard keeps its own attitude to the player, with opinions on top.** Strong Rome's
    cities at turn 150: 37 on Easy, 19 on Hard (27 on Hard before). It's harsher on an
    ordinary start: Rome fell in 12 of 12 games against 7 of 12 before, though that's an AI
    playing. A steady dislike of the player instead didn't hold a strong one back (38).
  - **Rivals past the neighbours, and pacts outgrown (2026-12-25).** The late hoards weren't
    a training problem: field regiments need a target, and an AI whose every neighbour was
    an ally had none, though armies march through anyone's land. In the worst games the
    last factions were all allied, the wars stopped, and sea trade piled up (one held
    400,000 gold with 10 cities). Now such a faction looks to the nearest ones it's free to
    fight (`rivalsOf`), and with nobody at all it ends its pact with the neighbour it views
    worst (`pactToOutgrow`) and builds up through the truce. 12 even games
    of 150 turns, before → after: AIs hoarding at the end (over 5,000 gold and 3 turns of
    net income) 6 of 54 → 0 of 46; all AI gold together 46k → 20k on average, 215k → 30k
    at most; no change at turns 50 and 100 beyond the spread.
    Tried first, and no cure: a training slot per military building, more cities
    training, or more regiments before saving for a government building.
  - **War on the leader, retired (2026-12-26).** A proposal had neighbours start wars with the
    faction with the most cities at a quarter of the usual strength (the leader's
    `warStrength` in `data/difficulty.ts`, still at 1). Opinions now make wars on the leader
    more common (2.0 to 9.2 a game), and Hard turns the AIs on the player, leading or not.
    Measured before opinions (40 games of 150 turns), it took the strong stand-in from 17.3
    cities to 9.7 at turn 150, though it was conquered no more often (17 of 40). Not covered:
    on Easy a player far ahead is barely slowed (40 cities to 37, within luck). If playing shows that's
    too easy, try the lever again, measured on top of opinions.
  - **Barely tested by these games:** the AI never breaks faith, so betrayal and its healing
    are for the player to try.
- **Bribes, on fixed Loyalty (2026-12-11).** A diplomat on or next to another faction's
  army in the field, led by a general, offers gold; if he takes it his army joins the
  briber where it stands, its moves spent. Loyalty never changes yet (generals as
  characters, step 5, isn't built), so the user chose a fixed risk per general over
  waiting for it: at Loyalty 8+ he always refuses, and each point under 8 gives
  `BRIBE.chancePerPoint` 15%. The price is 30% of the army's training cost as it stands,
  +10% of that per point of Authority (the user's target: about a third of the army).
  Plain limits rather than new rules: not an army in a city or laying siege (a garrison
  changing sides would hand over its city; a besieger, its siege), not the Rebels, and
  only with room for another general; the gold is paid only if he takes it, and the
  diplomat is used up either way. A bribe starts no war and breaks no faith. The AI
  bribes only its foes' armies that it can see, when a diplomat can reach them this
  turn and the price leaves `AI.buildReserve`. The chance, swept for the user's target
  of 1–3 bribes taken a game, 8 seeds × 100 turns, normal / `--garrison`:

  | Chance a point | 0.05 | 0.10 | **0.15** | 0.20 |
  |---|---|---|---|---|
  | Bribes offered a game | 7 / 6 | 6 / 6 | **6 / 7** | 8 / 5 |
  | Bribes taken a game (range) | 0 (0–2) / 0 (0–2) | 1 (0–2) / 1 (0–3) | **2 (1–6) / 2 (0–4)** | 2 (1–8) / 3 (0–4) |
  | Gold paid for them a game | 0 / 0 | 157 / 202 | **228 / 238** | 330 / 294 |
  | Factions fallen (master 10 / 9) | 10 / 11 | 10 / 10 | **10 / 10** | 10 / 11 |

  Rarity comes from the chance to bribe, not the price: AI diplomats seldom stand next
  to a foe's field army, and the gold is a sliver of AI income. Cities taken, wars and
  generals alive stayed within noise of master; no invalid AI orders, stuck turns or debt.
  The passive player of these games keeps its armies in cities, so none of its armies
  was bribed; a real player's field armies with disloyal generals are at risk. The
  diplomat's orders became Treaty (a popup with peace, alliance and trade) and Bribe, to
  fit the bar's four slots.

- **Diplomats stay out of other factions' cities (2026-12-21).** The user's call from
  play: an envoy walking into a foreign city looked wrong. A plain restriction: another
  faction's city tile is closed to diplomats, to stop on or pass through. Offers need
  only the receiver's land, so nothing else changes. Scouts still go anywhere.

- **The defender answers first (2026-12-21).** The user's call from play: choosing a
  stance only to see the enemy withdraw was wasted work. An attack now pauses for the
  defender first (withdraw, or stand in a stance), then, if the attack came without a
  stance, for the attacker's (`pressAttack`). Both stances stay hidden (the user's
  pick: a revealed stance would always be countered). The player's attack goes
  straight to the defender's answer, with no panel first (one screen, not two: the
  user's correction); if it stands, the stance panel has Cancel (`callOffAttack`), so
  a stand can be probed for free. Attacking a faction at peace still opens the panel
  first, for the war warning, with the stance set there. The AI gives its stance
  with the attack, so its attacks play as before; AI-vs-AI games are unchanged
  (`npm run compare`, 4 seeds: every row +0%).

- **Offers pop up; treaties in a window (2026-12-21).** An offer to the player opens
  its report as soon as their turn starts (each once), rather than waiting in the
  stack. The AI still answers the player's offers on its own turn (the user's pick).
  The Treaty order's choices moved from the bottom bar into a modal, each with what it
  does or why not.

- **The AI's generals ride out; a reserve (2026-12-11).** From
  the AI defence proposal (in git history), with choices 1b, 2a, 3a, 4b and 5a. 80% of AI
  garrisons attacked fell, and most generals who died fell inside them.
  - **Escape** (`escapeAction`): a garrison facing a visible army at war within
    `AI.escapeRadius` 6 tiles that would storm it at `AI.abandonAt` 0.6 or better
    sends its general to the nearest own city or field army he can reach that
    turn, farther from the threat, or a city that would hold with him in it.
    The first try watched 3 tiles (the proposal's "about 3"), but most attackers
    were 4–6 tiles off on the owner's last turn: an army marches and storms in
    one turn. Requiring a refuge with no threat at all near it found none in
    crowded borders. Of generals left in doomed garrisons, about a fifth had
    the attacker hidden by fog (left fair, 2a), and a quarter no own city or
    army in a day's ride.
  - **Reserve** (`rallyAction`, `reserveCity`): with `AI.reserveCities` 4+ cities,
    `AI.reserveRegiments` 3 more in the city closest to the others, which ride
    to a city threatened within `AI.rallyRadius` 6, only if they get there this
    turn and turn the odds (field armies are re-aimed every turn, so a longer
    ride would be pulled away).
  - **Swept** (8 seeds × 100 turns, normal / `--garrison`; diagnosis pooled):

    | | master | escape at 0.5 | escape at 0.6 | + reserve 3 | + reserve 4 | + reserve 6 |
    |---|---|---|---|---|---|---|
    | General lifetime, fallen, median | 10 / 9 | 15 / 11 | 13 / 11 | **13 / 11** | 12 / 11 | 14 / 12 |
    | Deaths in stormed garrisons | 79 / 72% | 74 / 65% | 70 / 66% | **72 / 64%** | 70 / 65% | 70 / 64% |
    | Assaults on AI garrisons won | 83 / 85% | 84 / 82% | 84 / 81% | **81 / 80%** | 77 / 82% | 81 / 80% |
    | Cities not with first owner | 41 / 44 | 41 / 42 | 43 / 41 | **40 / 39** | 40 / 39 | 38 / 39 |
    | Factions fallen | 10 / 9 | 10 / 9 | 10 / 9 | **10 / 9** | 8 / 9 | 8 / 8 |
    | Median AI treasury | 1213 / 1007 | 1104 / 1075 | 1151 / 983 | **1433 / 1132** | 715 / 1355 | 830 / 1088 |
    | AI soldiers | 26.6k / 24.7k | 26.7k / 26.3k | 25.5k / 26.0k | **30.6k / 29.9k** | 31.6k / 32.1k | 33.8k / 37.6k |
    | AI ms per action ×10 | 105 / 109 | 115 / 112 | 114 / 111 | **116 / 119** | 112 / 116 | 111 / 113 |

    Picked: 3. Every target met but one: help near a fallen city stays a
    median of 0 soldiers, since the reserve only rides when it arrives that
    turn. 4 cut assaults most in open games but cost 41% of the AI's gold and
    brought factions fallen to the −20% edge. No invalid orders, stuck turns or
    debt in any run.

## Backlog and known issues

- On Easy the AI doesn't single out the player; it targets whoever is
  cheapest to take, and gangs up on the leader (most cities), player or not.
  On Hard it does (see Difficulty).
- Territory can straddle a sea crossing (cosmetic).
- The test suite plays whole games and checks invariants, and tests single
  rules directly (combat, sieges, order and the rest under `tests/`); there are
  no automated browser checks.
