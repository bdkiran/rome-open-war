# Open War: Rome

A browser-based, turn-based grand strategy game set in the Mediterranean world
of 218 BC. The player leads one faction (Rome by default); the other 15 are AI,
on a hex map from Iberia to Syria and from Egypt to Britain. 3D map (three.js), turn-based rules engine,
AI opponents. TypeScript, no bundler, no framework.

`README.md` is the player-facing rulebook. `docs/DECISIONS.md` records why the
rules and numbers are what they are; read it before changing game rules,
balance or the AI.

## Commands

```sh
npm install              # once; three.js is served straight from node_modules
npm run dev              # tsc --watch + static server on http://localhost:3000
npm run build            # tsc; must finish with no errors
npm test                 # AI-vs-AI games in Node, checked as they play (~3.5 min)
npm run simulate -- [--turns 100] [--garrison] [--seed N]
                         # balance report: one AI-vs-AI game's numbers
npm run levers -- [--turns 100] [--from 50] [--seed N]
                         # economic levers: tax policies and conquest choices
npm run compare -- [--base REF] [--seeds 4] [--turns 100] [--garrison]
                         # the same games (one per seed) with the current code
                         # and a git ref, side by side: medians and ranges
npm run units -- [--tier 1|2|3] [--battles N]
                         # units report: matchups, equal-gold odds, each
                         # unit's worth in an army (gold, people, stack room)
npm run armies -- [--gold N] [--tier 1|2|3] [--terrain plains|forest|city] [--seed N] [--stances]
                         # army balance report: random mixed armies of up to
                         # 10 regiments fought against each other (full stacks,
                         # or equal gold with --gold): each unit's fitted worth,
                         # pure armies, and the best armies a search finds;
                         # --stances: each side in the stance the AI picks
npm run army-model       # rebuilds models/knight.glb (the army figure and
                         # its culture kits) from models/source/
```

Tests and tools need Node 22+. They're built by `tsconfig.node.json` into
`build/`; `tests/register.mjs` resolves `@/` imports there.

Regenerating the map (only when changing coastlines, terrain or islands):

```sh
pip install shapely
curl -L -o tools/ne_50m_land.geojson https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_land.geojson
python3 tools/build_europe_map.py        # rewrites src/map/europe/europeTerrain.ts
```

Coastlines come from Natural Earth; mountain ranges, deserts, forests, hills
and lowland plains are rough outlines inside the script, so edit them there.
Regenerating with the script unchanged reproduces the same map.

## Architecture

Game state is plain data. Rules are pure functions. Everything else reads
state and sends actions.

```
src/
  core/        state.ts (all types, small helpers), actions.ts (Action union +
               applyAction, the ONLY way state changes), setup.ts (new game),
               context.ts (fixed info: the map topology), rng.ts (seeded),
               calendar.ts (turns as seasons, two a year)
  data/        every tunable number: terrain, units, economy, buildings,
               combat, experience, siege, conquest, order, rebels, vision, scouts, watchtowers, trade, diplomacy, opinions, boats, ai,
               gameSetup,
               difficulty (how the AI treats the player and the leader at each level),
               cultures (how each faction's soldiers look, and which tiers of each unit it trains),
               lands (who is for hire in each part of the map); scenarios/
               romanWorld.ts (factions, cities, colours, cultures)
  systems/     the rules, as pure functions of state: armies (movement,
               marches, zone of control, merging, disbanding), combat (battles, battleSides,
               previews), cities (growth, income, trade routes, capture), buildings
               (construction queue), recruitment (training/retraining queue),
               mercenaries (hiring and topping up from each territory's supply),
               siege, conquest (occupy/enslave/exterminate), order (public
               order: its target, revolts, what moving the capital does),
               rebels (who holds revolted cities), vision (fog),
               scouts (moving them), watchtowers (building them, who sees
               through them), diplomacy (war and peace, alliances, trade
               pacts, offers, ending pacts, breaking faith), opinions (what each
               faction thinks of each other one, reputation, the leader), diplomats (moving them), travel (scouts' and diplomats' journeys of several turns), bribes (buying an
               enemy general's army),
               boats (fleets: sailing, boarding, landing, launching),
               turn (start/end of each faction's turn), victory (last standing,
               key cities), chronicle (each round's snapshot, key moments),
               pathfinding
  ai/          ai.ts (nextAction: one action at a time), assess.ts (targets,
               threats, relief of besieged cities, whom to go to war with),
               attitude.ts (how it treats the player and the leader, by difficulty),
               diplomacy.ts (offers, answers, diplomats), voyages.ts (when
               and how armies sail, boats to build)
  game/        controller.ts: holds the state, runs AI turns, notifies the UI;
               save.ts: saved games as JSON, with their checks
  map/         hex topology, sea crossings (europe/europeMapEngine.ts),
               generated terrain (europe/europeTerrain.ts: do not hand-edit)
  render/      three/ (the 3D map: mapView3d, terrain3d, smoothGround (the
               ground as one blended sheet), scenery (trees, peaks),
               models, town (cities and walls), camera3d), cityPlate.ts
               (city name plates),
               mapView.ts (ViewState, MapCamera), input.ts, figures.ts (SVG
               unit art for panels), unitKits.ts (each culture's own units), painter.ts
               (what both draw with), portraits.ts (generals' faces), emblems.ts (each faction's emblem), colors.ts, format.ts
  ui/          panels as HTML strings: dock (the bottom bar: what's
               selected, Army / Town slots, order buttons, popups),
               infoPanel (the city screen and its tabs), buildingGains (what a
               building's next level adds), turnPanel
               (gold and End turn in the bar), battlePanel, battleResult, detailPanel (a unit or general in full), versus (two armies face to face),
               siegePanel, settlementPanel, reports (the stack of report tokens and the report screen), gameOver,
               startScreen (how the game is won), saveMenu (the
               autosave, slots and files: Continue, Load, the Overview's Game tab),
               overview (the Overview window: Factions, Cities, Treasury, Game tabs),
               citiesTable (its Cities tab),
               turnBar (whose turn it is, across the top during AI turns)
  main.ts      wires it all together; view state; player input
tests/         simulation.test.ts (whole games: invalid orders, debt, state
               never mutated, JSON round trip, determinism), invariants.ts
               (what must hold in any state: add to it when adding rules),
               map.test.ts (every starting city can reach level 3),
               siege.test.ts, buildings.test.ts, trade.test.ts, recruitment.test.ts,
               victory.test.ts, capital.test.ts, rebels.test.ts,
               mercenaries.test.ts, disband.test.ts,
               watchtowers.test.ts, scouts.test.ts, travel.test.ts, experience.test.ts, combat.test.ts,
               flight.test.ts, crossings.test.ts, order.test.ts,
               controller.test.ts, playbackBanner.test.ts, aiGovernment.test.ts,
               movement.test.ts, playerFaction.test.ts, chronicle.test.ts,
               save.test.ts, citiesTable.test.ts, diplomacy.test.ts, opinions.test.ts, bribes.test.ts, boats.test.ts (rules
               checked directly; war.ts puts factions at war for tests
               about fighting),
               balance.test.ts (no tax policy or conquest choice dominates)
fonts/         Alegreya (headings) and its licence
tools/         build_europe_map.py (map generator), simulation.ts (plays a
               game in Node), simulate.ts (the balance report), compare.ts
               (several seeds, two versions side by side), economy.ts
               (peacetime economy model), levers.ts (the levers report), units.ts (the units report),
               armies.ts (the army balance report),
               buildArmyModel.ts (builds models/knight.glb)
models/        .glb models listed in models/models.json (models/README.md);
               source/ holds the files they're built from
```

Imports use the `@/` alias with a `.js` extension (`@/systems/combat.js`),
never `../`, resolved by tsconfig `paths` and the import map in `index.html`
(`@/` → `dist/`, `three` → `node_modules`). Keep it bundler-free.

`core`, `data`, `map`, `systems`, `ai` and `game` never import from `render`.
Only the map engine's own files may assume hexes; everything else uses
`MapTopology` (`map/topology.ts`) and the tile data, so a new `MapEngine` can
be swapped in through a scenario.

## Rules that must not break

- **State changes only through `applyAction`** (`core/actions.ts`). Systems
  return new state objects; never mutate. After every successful action,
  `dropStrayRetraining` tidies recruitment queues.
- **State stays plain, serializable data** (no classes, Maps or functions):
  save and load depend on it.
- **Bump `SAVE_VERSION`** (`game/save.ts`) whenever `GameState`'s shape
  changes (a field added, removed, renamed or retyped anywhere in it). Older
  saves are then refused with a message instead of loading half-broken.
- **The AI never issues an invalid action.** It decides from a *fogged* view
  (`systems/vision.ts`: only what it can see) but plans moves against the real
  state. `npm test` fails on any invalid AI action or AI debt.
- **Every number lives in `src/data/`.** Don't hardcode rules numbers
  elsewhere. Regiment sizes differ by unit: use `regimentSize(unit)`, never a
  fixed 100.
- **No `Math.random` in game logic.** Use the seeded RNG in `core/rng.ts`.
- **One army per tile**, at most 10 regiments. A city's garrison is the army
  on its tile.
- **Log entries** go through `addLog(state, text, { kind, factions, major })`
  so the reports tray can tell who hears about what.
- The player's decisions that block ending a turn (a captured city's fate)
  must also be handled by the AI (`settleAction` in `ai/ai.ts`).

## Conventions

- Plain-English doc comment on every exported function and on any logic whose
  *why* isn't obvious. Name things in game terms (garrison, siege, regiment).
- Strict TypeScript; `npm run build` clean before finishing any change.
- Game-facing text is short. The UI deliberately avoids explanatory
  paragraphs: say what's blocked and why, nothing more. Longer detail goes in
  `title` tooltips.
- When a rule changes, update `README.md` (the rulebook) in the same change,
  and add a line to `docs/DECISIONS.md` if the *why* matters.

## Testing a change

1. `npm run build` with no errors.
2. `npm test` passes. It plays whole AI-vs-AI games and fails on an invalid
   AI action, an AI turn that never ends, an AI in debt, a broken invariant
   (`tests/invariants.ts`), state changed in place, or state that isn't plain
   JSON.
3. For rules, data or AI changes, also read the numbers:
   `npm run compare -- --base master` (and `-- --garrison`) for the
   before/after table over several seeds; one game is too noisy to judge
   by. `npm run simulate` shows one game in detail. Check city levels
   spread across 1–3, treasuries not piling up, and factions still
   conquering each other.
   For taxes, conquest or the AI's economic choices, also `npm run levers`.
   For unit stats or prices, also `npm run units` and `npm run armies`
   (full stacks, and `-- --gold 800` / `-- --gold 1500`).
4. For UI or map changes: check in a browser. Headless Chromium can run the
   3D map with `--use-gl=angle --use-angle=swiftshader
   --enable-unsafe-swiftshader`. The debug hook at the end of `src/main.ts`
   (`Object.assign(window, { game: … })`) exposes `game.state`,
   `game.controller` (`dispatch(factionId, action)`, `options.aiTurnDelayMs`),
   `game.camera`, `game.topology`, `game.view` and `game.mapView.screenOf(tile)`
   (a tile's screen position, for clicking it). Keep that hook; if it's
   missing, restore it.

## Working with this user

- They direct the design.
- Keep references to other commercial games out of the repo: code, comments,
  docs and commit messages.
- For balance changes, **plan first**: measure the current numbers (e.g. with
  `npm run simulate`), then propose changes as a before/after table, and
  implement after they agree.
- Implement what's asked; if a request is ambiguous, say which reading you
  took. If a change has knock-on effects (e.g. smaller cities making the
  early economy poorer), fix or flag them rather than leaving them silent.
- Report results with the evidence: what was tested and what it showed.
