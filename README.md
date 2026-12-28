# Open War: Rome

A browser-based, turn-based grand strategy game, set in the Roman world of
218 BC.

## Getting started

You need Node.js (version 18 or newer) and a browser with WebGL turned on.

```
npm install
npm run dev
```

Then open http://localhost:3000. Press Ctrl+C to stop.

Run `npm install` again whenever `node_modules` is missing, for example after
replacing the project folder from a zip. Opening `index.html` directly from
disk does not work: browsers block the game's modules when loaded from
`file://`. After `npm run build`, any static file server works instead of
`npm run dev`, for example `python3 -m http.server`.

The game draws its own models for armies and cities. To use real 3D models
instead, see `models/README.md`.

## The scenario

The Mediterranean on the eve of the Second Punic War. On the start screen you
choose which of the 16 factions to lead: the **Roman Republic** by default, any
other, or Random. The other fifteen are played by the AI, some with many cities
and some with few. **Everyone starts at peace**: a war starts when someone
attacks (see Diplomacy).

| Faction                | Cities (capital first)                  |
|------------------------|-----------------------------------------|
| Roman Republic | Roma, Arretium, Ariminum, Capua |
| Samnite League | Tarentum, Croton, Messana |
| Carthage | Carthago, Lilybaeum, Thapsus, Carales, Corduba |
| Kingdom of Macedon | Pella, Bylazora |
| Greek Leagues | Corinthus, Syracusae, Pergamum |
| Seleucid Empire | Antiochia, Seleucia, Damascus, Sardis, Tarsus, Sidon |
| Ptolemaic Egypt | Alexandria, Memphis, Cyrene |
| Gallic Tribes | Alesia, Lemonum, Mediolanum, Patavium, Narbo Martius, Numantia |
| Kingdom of Numidia | Cirta, Tingis, Gaetulia |
| Germanic Tribes | Batavodurum, Gutones, Marcomannia |
| Scythian Kingdom | Tanais, Alania, Sarmatia |
| Odrysian Thrace | Tylis, Getae, Byzantion |
| Iberian Tribes | Asturica, Carthago Nova, Osca |
| Britons | Londinium, Eburacum, Deva, Samarobriva |
| Dacian Kingdom | Porolissum, Iazyges, Bastarnia |
| Kingdom of Pontus | Amaseia, Sinope, Trapezus |

The map runs from Iberia to Syria and from Egypt to the North Sea; Seleucia,
beyond its eastern edge, stands on the edge. A few crowded cities stand a
little way from their real sites, so each has land enough to grow. Dashed lines mark **sea
crossings** that armies can step across like any other move: the Pillars of
Hercules, the Strait of Messina (Sicily to Italy), Sicily to Africa, the
Channel, Corsica to Sardinia, Corsica to Italy, Sardinia to Africa, the
Bosporus and the Hellespont. Sicily is a round island shared by the Samnites
(Messana, in the north-east), the Greeks (Syracusae, south-east) and
Carthage (Lilybaeum, west). A narrow sea from the Hellespont to the
Bosporus divides Europe from Asia, with Byzantion on the European shore.
Every city can be reached from every other.

**How hard** is chosen on the start screen too, and kept for the whole game (the
Overview's Game tab shows it). It never changes what the AI factions earn or
see, only how readily they attack you:

| | Easy (the default) | Hard |
|---|---|---|
| Soldiers a neighbour needs to go to war with you | as with anyone | a quarter of that |
| Your cities, when they pick a target | as anyone's | count as half as hard to take |

**How to win** is chosen on the start screen:

| Campaign | Your faction wins when | It loses when |
|---|---|---|
| **Short** (the default) | its rivals have fallen and it holds 12 cities at the end of its turn | it falls, or another faction meets its own goal |
| **Long** | it holds 20 cities and 4 of the 6 key cities at the end of 5 of its turns in a row | it falls, or another faction meets the goal |
| **Conquest** | it's the last faction standing | it loses its last city |

Being the last faction standing wins any campaign.

**Rivals.** Every faction has two rivals, shown with it on the start
screen: the neighbours and old enemies it must see fall. It doesn't matter who
takes a rival's last city. Any faction can win a short campaign this way, AI or
not. The Overview's Factions tab lists each faction's rivals still standing
(a star once none are). When a faction's last rival falls everyone is told,
and a strip over the bottom bar shows how many cities it still needs.

| Faction | Rivals | | Faction | Rivals |
|---|---|---|---|---|
| Rome | Carthage, Samnites | | Numidia | Carthage, Spain |
| Samnites | Rome, Greeks | | Germania | Gauls, Dacia |
| Carthage | Rome, Numidia | | Scythia | Dacia, Pontus |
| Macedon | Greeks, Thrace | | Thrace | Macedon, Dacia |
| Greeks | Macedon, Samnites | | Spain | Carthage, Gauls |
| Seleucids | Egypt, Pontus | | Britannia | Gauls, Germania |
| Egypt | Seleucids, Greeks | | Dacia | Thrace, Scythia |
| Gauls | Rome, Germania | | Pontus | Seleucids, Scythia |

The **key cities** of a long campaign are the six great capitals: Roma,
Carthago, Pella, Corinthus, Antiochia and Alexandria, starred on the map. The
Overview's Factions tab shows how many each faction holds. On the first turn
a faction holds 4 of them and 20 cities, everyone is told, and a strip over
the bottom bar counts down to its win; falling below either starts the count
again. Any faction can win this way, AI or not.

There's no time limit: a game goes on until someone wins.

When the game ends, a victory or defeat screen says how. Its **Chronicle**
tab tells the game's story: a chart of each faction's cities by year (yours
the thicker line) and the key moments (factions falling, key cities and your
cities changing hands, your generals rising and falling, revolts). You can close it
to look at the map, but no more orders go through, or play again.

## Controls

- Drag or use arrow keys / WASD to pan
- Scroll to zoom; you can zoom out until the whole map fits, and the view
  stays on the map
- Click a tile, city or army to inspect it; Escape clears the selection. The
  **bar along the bottom** shows it: on the left, what's selected (a city's
  figures, an army's general and strength, a scout, or a tile's terrain); in
  the middle, **Army** (an army's regiments: a city's garrison or a field
  army) and **Town** (the buildings a city has built) in ten slots; on the
  right, four order buttons; and in the corner ◀ Cities ▶ and **End turn**.
  With nothing selected only the corner shows.
  Orders that don't apply right now stay in place, disabled, with the reason
  in their tooltip (another faction's city or army shows them all disabled)
- With one of your cities selected, **Build**, **Recruit** and **Retrain**
  open the **city screen** on that tab: a compact window over the map with its
  order, growth, the people it holds, its walls and what its next level needs in
  one line, the tax rate (the arrows lower or raise it), and three tabs.
  Construction lists what it can build next, a row each: what the next level
  adds, its price and its turns. Recruitment and Retraining are small tiles
  (hover one for what it does, costs and needs). Hover the bar's Gold for how
  the city's income is made up. Tab, Shift+Tab
  or its ◀ ▶ buttons step through your cities without closing it (so does
  clicking another of your cities on the map); Escape, × or a click elsewhere
  on the map goes back to the map. **Hire** opens the
  mercenaries for hire around the city
- With one of your armies outside a city selected, the order buttons are
  **Hire** (mercenaries), **Watchtower** (built on the tile it stands on),
  **Besiege** (an enemy city next to it) and **Cancel march**
- With an empty tile selected, the bar shows its terrain, and **Watchtower**
  where you could build one
- **Left click selects; right click gives orders.** Left-click one of your
  armies (its regiment cards in the bottom bar choose which regiments to
  order), then
  right-click a highlighted tile to move there or a red tile to attack it. Red
  tiles include enemies the army can march up to this turn; it marches up
  first. The defender answers at once: if it withdraws you're told so; if it
  stands, the battle panel opens with the odds as seen from there: pick a
  stance, then Fight or Cancel (Escape also cancels). Attacking a faction
  you're at peace with opens the panel first, since it starts a war. Right-clicking an enemy
  city lays siege to it (marching up first if needed) and opens the siege
  screen
- Right-click a distant tile to send the selected army marching there over
  several turns; Cancel march in the bottom bar stops it
- Tab and Shift+Tab (or the ◀ Cities ▶ buttons) step through your cities
- The bottom bar's right end shows your gold and its change per turn, and End turn
  with the year (or whose turn it is while the others play). **Overview** (or O)
  opens a window with tabs: Factions lists every faction
  in turn order with where you stand with it, its rivals still standing (or its
  key cities, in a long campaign), cities, people, soldiers and gold;
  Cities lists yours with their level, people, growth, order, gold, what each is
  building and training, and its garrison, those building nothing first (click a
  heading to sort by it, a row to open the city);
  Treasury (also opened by clicking your gold) breaks down where your
  money comes from (each city's base, people, mine, farm and fishing gold and
  its trade times its market, all times its taxes and its order) and where it goes (each
  army's upkeep); Game holds your saved games (see Saving)
- **Reports** (a stack of tokens at the bottom left): at the start of each turn, what
  happened since your last one arrives as notifications: battles, sieges,
  generals and cities involving you, your finished buildings and recruits,
  and world news: key cities changing hands, factions falling, and how near
  anyone is to winning. Other factions' battles, generals, revolts, capital
  moves and ordinary cities changing hands aren't reported. What finished in
  your cities comes as two summaries after the rest: Construction (buildings
  completed) and Recruitment (regiments and scouts trained, regiments
  retrained). News of your generals away from the fighting (rising to
  lead, new traits, coming of age, old age, events) comes under Generals,
  with a laurel; a general wounded or killed comes with the battle. A dot
  marks the unread ones. Click
  one to open it in the report screen, with the factions it concerns; the arrows
  step through the others, and the check mark (or Enter) dismisses it and opens
  the next. They last only that turn: ending your turn clears them
- In the bottom bar's Army tab: Merge combines damaged regiments of the same
  type, and Disband sends the ticked regiments home (it asks first). Leave
  some regiments unticked to split the army; move onto a friendly army to
  merge
- End turn with the button in the bar's corner or Enter. Each turn is a
  season, two a year (summer, then winter), from 218 BC: the End turn
  button, the report screen and battle results show the year (the turn number is in its tooltip)
- **Saving.** The game saves itself at the start of each of your turns
  (the autosave); **Continue** on the start screen picks it up. The Overview's
  **Game** tab saves to one of 3 slots (on your turn), loads the
  autosave or a slot, and downloads or uploads the game as a `.json` file.
  Saves live in this browser; a download is your backup, or a way to move a
  game to another computer. A save from another version of the game can't be
  loaded. Load also appears on the start screen. A finished game can be saved
  and loaded to look at, but takes no orders

The game needs a window at least 1280 × 720 (zoom the page out on a smaller screen).

## The map

The map is drawn in 3D under a tilted campaign camera, like a painted map
with models standing on it. The rules work in hex tiles, but the ground hides
them: neighbouring tiles blend into each other along wavy lines, and borders
are drawn as rounded lines. Mountains carry peaks and forests trees, hills
roll, plains are patched with fields and deserts ridged with dunes, and the
sea is clear water over sand at the shore, lighter shallows and then deep blue. Cities are towns in their owner's style (tiled Roman
and Greek houses, flat-roofed Punic ones, Celtic roundhouses, Thracian timber
houses) with a banner in their owner's colours and a name plate. They gain
houses and civic buildings with each level (a temple or hall, then a basilica
and a theatre), and their walls appear once built: a palisade, then stone
walls with towers (an earth rampart for Celts and Thracians), then great
walls. On your own cities' plates, a figure beside the population shows
how it's moving (green: rising fast; yellow: slowly or not at all; red:
falling), a hammer shows something is being built, and crossed swords that
regiments are training. Territory, fog, move and attack highlights, the selected tile,
march routes and sea crossings are drawn on the terrain.

Each army is one soldier in its faction's colours, equipped in its culture's
style: Romans with a crested helmet, curved shield and short sword;
Hellenistic kingdoms (Macedon, the Greeks, the Seleucids, Egypt, Pontus) with
a Corinthian helmet, round shield and long spear; Carthage and Numidia with a
conical helmet, oval shield and spear; the Gauls, Iberians, Britons and
Germans bare-headed with a tall oval shield and long sword; Thrace, Dacia and
Scythia with a curving cap, crescent shield and curved blade. This is only a
look; it doesn't change how they fight. Beside each soldier a banner shows the army's
strength in soldiers, with a pip for each regiment.
Armies stand still; when one moves (your orders, an AI's, or a march), it
walks there tile by tile. Spent armies are faded. An army standing in its own
city isn't drawn as a figure: the city's banner shows its garrison instead.
An undefended city's banner hangs grey at half-mast. (Enemy cities you can't
see into fly a plain banner, so the fog gives nothing away.) Selecting a
city's garrison doesn't choose its regiments: click the ones you want to
march out.

In the panels, regiments are shown as boxes with their unit's figure and a
strength bar. Each culture's units have their own figure, better equipped at
each tier (Roman Hastati, Principes and Veteran legionaries, say); mercenaries
have theirs too. Militia and regiments outside their owner's roster wear a
plain one. The
boxes are in the bottom bar's Army tab (click a box to include or leave
out that regiment) and in a city's Recruitment and Retraining tabs.

**Fog of war.** You see the land around your cities (3 tiles), around your
armies (2 tiles, or 3 if they include cavalry), and all of your own
territory. Sight spreads over land, but whoever sees one shore of a sea
crossing sees the other. Everywhere else is dimmed and enemy armies are hidden, including
the garrisons of cities you can't see. The map and the cities on it are
always known. The AI plays under the same fog. Because orders are planned on
what you can see, a move can run into an army hidden in the fog: your army
goes as far as it can and halts where that army blocks it (in its zone of
control, or just short of it), which brings it into sight.

**Watching enemy turns.** A bar across the top shows whose turn it is: their
shield (each faction has its emblem: Rome's eagle, Carthage's sign of Tanit,
Macedon's sun…), larger and named, between the factions that have already played this
round (dimmed) and those still to come. Whatever the other factions do within your
sight plays out on the map, one move at a time: the camera glides to it,
their armies march (faster than yours), and battles flash on the
battlefield with a banner naming who fought and how it ended. A battle you
fought opens its result before they carry on. Moves in the fog stay
hidden. Press Space or Esc to skip to your turn; the camera then returns to
where you left it.

**Scouts.** A city with a Market can train a scout from its Recruitment tab, for 100
gold and 4 gold a turn: a lone spy, not a regiment, shown in a dark hooded
cloak with no weapons. It moves 20 points a turn
(cavalry move 16), sees 5 tiles, ignores zones of control, and rides through
armies and cities, enemy ones too. It never fights, blocks nothing, and can't be
killed; it only goes if its faction falls, or if you dismiss it (no refund;
dismissed in your own territory, it joins the people of the city whose land it's in).
It stands in the middle of its tile; on a tile with an army or a city it's inside
it and isn't drawn. It can't share a tile with another of your scouts. Select its
tile (with an army or city there, open the bottom bar's **Agents** tab) and its
card is ticked: right-click a highlighted tile to move it, within one turn's
reach, as it can't take march orders. Click the card to untick it. With the scout
selected, the bar's order buttons show **Dismiss**, which asks before it sends the scout
home. Enemy scouts show only within your sight, and not inside armies or cities.

**Watchtowers.** Select a tile of your own region (any land drawn in your
colour, except a city) and build a watchtower there for 150 gold. It stands in
the middle of the tile (an army there stands in front of it). It's finished at once, costs nothing to keep and sees 4 tiles around it. It's
never destroyed: an army at war with you standing on it sees through it instead of
you until it leaves, and whoever takes the city whose region it stands in
takes the tower too. There's no limit on how many you build.

## Cities and economy

Each faction starts with its cities: a capital of 6,000 people and the rest
of 2,000 to 4,000, some already built up and some bare (see the table below).
No other cities are ever created. Each city claims the land within
3 tiles at the start, and its territory never changes. Cities are spread
apart so their land doesn't overlap: a city closer than 7 tiles to another is
moved up to 4 tiles from its real spot. Where even that isn't enough (in
crowded Italy, Greece or Sicily), neighbours split the land between them,
each tile going to the nearer city. So some cities hold far more land than
others.

The map leaves no gaps between territories: every other land tile is drawn,
in a fainter tint, in the region of the nearest territory, and borders run
around whole regions. Two cities whose regions touch are neighbours, and a
road joins them (see Movement). Otherwise the outer land earns nothing and
adds no people, mines, farms or sight; only a city's territory does. Islands
with no city belong to no one.

Population grows every turn using a carrying capacity:

```
growth = baseGrowthRate × population × (1 − (population / capacity)^1.25)
```

- **Capacity** is the total number of people the city's land supports. Each
  terrain type supports a set amount: plains 1,600, forest 800, hills 650,
  mountains 200, desert 75. The sea is never claimed as land, but every sea
  tile within a city's reach (3 tiles) counts as **fishing grounds**, adding
  500.
- **The city's level caps it.** Whatever its land supports, a city can't grow
  past its level's limit until its government is raised: 8,000 people with a
  Council hall (level 1), 20,000 with a Forum (level 2), and only its land
  with a Senate (level 3). The city panel marks Capacity with ⚠ when the
  level, not the land, is what holds a city back.
- **Base growth rate** is the average of each terrain type's rate across the
  city's land and fishing grounds: plains 5.25%, forest and sea 3.675%, hills
  2.625%, mountains and desert 1.05%.

Cities grow close to their base rate while small and slow down only as they
near capacity: at half full they still grow at 58% of their rate, at three
quarters full 30%. A city over capacity shrinks. A city drained below 1,000 people
(by sacking or recruiting) still grows as if it had 1,000, so it recovers.

Each city adds a flat 5 gold per turn, plus 8 gold per 1,000 people (every person counts), plus
whatever its mine, farms and port bring in, plus its **trade** (see below). The land
itself pays nothing until a city builds on it: hills and mountains need a mine,
plains need farms and the fishing grounds a port.

**City levels and buildings.** Every city has a level from 1 to 3, set by its
government building. Other buildings can be built up to the city's level;
raising the government advances the city and unlocks the next level of each,
but needs enough people first.

| Government   | City level | Needs          | Holds up to        | Cost       | Turns |
|--------------|------------|----------------|--------------------|------------|-------|
| Council hall | 1          | (every city)   | 8,000 people       |            |       |
| Forum        | 2          | 6,000 people   | 20,000 people      | 1,000 gold | 4     |
| Senate       | 3          | 15,000 people  | all its land holds | 2,400 gold | 6     |

Capitals start at level 2 with their Forum; other cities start at level 1.
Some cities start with buildings and some with none, so a faction can train
real soldiers in a few places from the first turn and has backwaters to
build up. Each faction's buildings are worth about the same in gold
(2,290 to 2,590), so one with few cities has them better developed:

| Faction | What stands at the start (capital first) |
|---|---|
| Rome | **Roma** Barracks, Fields, Market square; **Arretium** Quarry; **Ariminum** Barracks; **Capua** Stables, Fields |
| Samnites | **Tarentum** Barracks, Palisade, Market square, Jetty; **Croton** Stables; **Messana** Archery range, Jetty |
| Carthage | **Carthago** Barracks, Palisade, Market square, Jetty; **Lilybaeum** Palisade; **Thapsus** Stables; **Carales** nothing; **Corduba** Stables |
| Macedon | **Pella** Drill ground, Stables, Fields; **Bylazora** Archery range, Palisade |
| Greeks | **Corinthus** Barracks, Shrine, Market square, Jetty; **Syracusae** Archery range, Palisade, Jetty; **Pergamum** Barracks |
| Seleucids | **Antiochia** Barracks, Market square; **Seleucia** Archery range; **Damascus** Barracks; **Sardis** Stables; **Tarsus** Barracks; **Sidon** Palisade |
| Egypt | **Alexandria** Barracks, Palisade, Shrine, Market square, Jetty; **Memphis** Archery range, Fields; **Cyrene** Barracks |
| Gauls | **Alesia** Barracks, Palisade, Fields; **Lemonum** Barracks; **Mediolanum** Barracks; **Patavium** nothing; **Narbo Martius** Jetty; **Numantia** Stables |
| Numidia | **Cirta** Barracks, Stables, Palisade, Fields; **Tingis** Stables, Jetty; **Gaetulia** Archery range |
| Germania | **Batavodurum** Barracks, Palisade, Fields; **Gutones** Archery range, Jetty; **Marcomannia** Barracks, Archery range |
| Scythia | **Tanais** Archery range, Stables, Jetty; **Alania** Stables, Palisade, Fields; **Sarmatia** Stables |
| Thrace | **Tylis** Barracks, Stables, Fields; **Getae** Archery range; **Byzantion** Barracks, Palisade, Jetty |
| Spain | **Asturica** Barracks, Palisade, Quarry; **Carthago Nova** Barracks, Market square, Jetty; **Osca** Archery range |
| Britannia | **Londinium** Barracks, Stables, Fields, Jetty; **Eburacum** Barracks; **Deva** Quarry; **Samarobriva** Archery range |
| Dacia | **Porolissum** Barracks, Palisade, Fields, Quarry; **Iazyges** Barracks, Stables; **Bastarnia** Archery range |
| Pontus | **Amaseia** Barracks, Stables, Palisade; **Sinope** Barracks, Jetty; **Trapezus** Archery range, Jetty |

A city with no Barracks, Archery range or Stables trains only militia.

| Building | Effect per level (1 / 2 / 3)                               | Cost (1 / 2 / 3)     | Turns     |
|----------|------------------------------------------------------------|----------------------|-----------|
| Barracks      | Trains basic / advanced / elite spearmen and swordsmen | 360 / 700 / 1,100 gold | 2 / 3 / 4 |
| Archery range | Trains basic / advanced / elite archers and skirmishers | 360 / 700 / 1,100 gold | 2 / 3 / 4 |
| Stables       | Trains basic / advanced / elite cavalry  | 450 / 800 / 1,300 gold | 2 / 3 / 4 |
| Walls    | +15% / +30% / +50% defense, on top of the city's 10%       | 360 / 800 / 1,400 gold | 2 / 3 / 4 |
| Temple   | +5 / +10 / +15 order (Shrine / Temple / Great temple), no upkeep | 300 / 700 / 1,200 gold | 2 / 3 / 4 |
| Farms    | +25% / +50% / +75% population growth, and +0.5 / +1 / +1.5 gold per plains tile in its land | 260 / 600 / 1,100 gold | 2 / 3 / 4 |
| Market   | +100% / +200% / +300% trade gold (nothing else); lets the city train scouts | 260 / 600 / 1,000 gold | 2 / 3 / 4 |
| Mine     | +1 / +2 / +3 gold per hills or mountain tile in its land   | 340 / 800 / 1,400 gold | 2 / 3 / 4 |
| Port     | boats (see Boats: basic at a Jetty, advanced at a Harbour, elite at a Great harbour), trade by sea with your other ports (cities whose land touches the sea), +0.2 / +0.4 / +0.6 gold per fishing ground, and +30% / +60% / +90% growth, times the city's share of sea | 260 / 500 / 900 gold | 2 / 3 / 4 |
| Roads    | Builds the city's half of its roads: faster movement on them for every army (see Movement), and trade by land with your cities at the other end | 260 / 600 / 1,000 gold | 2 / 3 / 4 |

A mine can only be built in a city whose territory has at least 5 hills or
mountain tiles, so it's worth a lot in hill country and isn't on offer
elsewhere; the Construction tab shows how many tiles it can dig and what the next level would earn. Its
gold counts toward the city's income before taxes, which multiply it (the
market doesn't: it multiplies only trade). Farms work the same way for their
plains, on top of their growth: gold that pays for them while the growth
builds up toward the next city level.

A **port** can be built by any city with sea on its coast: sea within its
reach, or touching any tile of its land, however far from the city itself.
Its growth bonus is scaled by how much of the city's reach is sea (its coast
against its coast and land together), so Lilybaeum, nearly all sea, gets
almost the full bonus, and a city with a strip of coast only a little. It
adds to the farms' bonus. Its catch also pays a little gold for each of the
city's fishing grounds (about 2 / 4 / 6 a turn for a city with 10), a help
early on; a port is mainly for trade.

**Trade** runs between your own cities, and with the cities of a faction you
have a **trade pact** with (see Diplomacy), and needs the building at both
ends. A route with a partner's city pays each end just as your own do:

- **By land**: two of your cities joined by a road (see Movement), both
  with roads built. Carts in your colours drive the road from town to town;
  a road cut by an enemy army carries none.
- **By sea**: two of your ports no road joins, within sailing range: 6 / 16 / 40 steps
  over the sea for a Jetty / Harbour / Great harbour. A port stands on the
  shore by its city: a pier, longer at each level, with a storehouse at
  Great harbour. Each of your open sea routes is a faint lane over the water
  with ships in your colours sailing it from port to port.

The busier a route, the more carts or ships it carries: one for every 10
gold a turn it pays (both ends together), up to two.

A route runs at the lower of the two cities' levels and pays each end, for
every 1,000 people at the other end, 0.4 / 0.7 / 1 gold by road or
0.5 / 0.875 / 1.25 by sea, so trading with a big city pays more. Two cities joined by a road (their regions border) trade only
by land, even when both have ports: the sea is for cities no road joins. The
market multiplies trade gold (+100% / +200% / +300%), and nothing else, and
taxes apply as usual. A siege at either end shuts the route, and **an army
at war with you standing on a road, or next to it, cuts it**: no gold while it stays.
You're told when one of your roads is cut and when it's open again, and a
cut road is drawn in red dashes. Scouts don't cut roads. The Construction
tab shows how many routes roads or a port would open and what they'd pay.

Build from the city screen's Construction tab: click a building to queue its
next level. The **construction queue** holds up to 5 buildings, built one
after another and paid for when queued; work goes on at the end of each of
your turns and stops while the city is besieged. A building's next level can
be queued only once the level before it is **finished** (walls 2 waits until
the palisade stands), and only a finished government unlocks the next level
of the others: a level-3 building can't be queued until the Senate is built.
Cancelling a building (its ×) refunds it. A captured city keeps its
buildings but loses whatever was being built.

**Tax rate.** Each city has its own tax rate, set with the arrows in its
panel. It trades gold for growth:

| Tax rate | City's gold | Population growth |
|----------|-------------|-------------------|
| Low      | ×0.6        | ×1.5              |
| Normal   | ×1          | ×1                |
| High     | ×1.5        | ×0.5              |

High taxes slow a city's growth, make a crowded one shrink (see Squalor), and cost so
much public order that on their own they put a city in Unrest: it must be
held by a garrison or a temple, and a big city by both. A captured city goes
back to normal taxes.

**Public order.** Each city's order is a percentage, worked out afresh from its
situation: change its taxes or its garrison and the new order shows at once.
It starts at 60, and its situation moves it:

| Cause | Change |
|---|---|
| Taxes | Low +15, normal 0, high −40 |
| Capital | +10 |
| Conquered | −30 the turn it's taken, fading evenly to nothing over 20 turns, whatever its fate |
| Capital fell | −35 in every city of a faction whose capital is lost, fading evenly over 10 turns |
| Revolt put down | +20, fading evenly over 10 turns |
| Under siege | −15 |
| Distance from the capital | −1 per 2 tiles beyond 10, at most −20 |
| Garrison | +2 for each 1% of its people who are soldiers in the army standing in it |
| Squalor | Up to −10 / −15 / −20 at city level 1 / 2 / 3, as the city outgrows its level (below) |
| Temple | +5 / +10 / +15 |

The garrison counts against the city's size: 200 soldiers are worth +4 in a
city of 10,000 but +2 in one of 20,000. A city just taken has its causes from
that turn, the conquest's −30 among them.

**Squalor** comes when a city outgrows its level. It starts once the city has
the people for its next level and worsens evenly to its worst at the level's
limit: from 6,000 to 8,000 people at level 1 (down to −10), from 15,000 to
20,000 at level 2 (−15). Raising the government clears it until the city fills
its new level. Level 3 has no limit: −1 per 1,000 people beyond 20,000, down
to −20 at 40,000.

Squalor also costs the city people each turn, from none where it starts to 2% of
them at its worst: 1% under low taxes, 4% under high. A crowded city levels off
where that meets its growth, and shrinks if it's taxed high, but never below
the people its next level needs. A **temple** answers the lost order, not the
lost people: paid for once, where a garrison costs upkeep every turn.

| Order | Band | Effect |
|---|---|---|
| 60–100% | Content | None |
| 30–59% | Uneasy | None. A warning. |
| Under 30% | Unrest | No growth; riots, then a revolt, if it stays |

Content brings no bonus: a calm city simply needs a smaller garrison, or can
bear higher taxes.

**Riots and revolts** are counted at the end of the owner's turn. A city that
ends a turn in Unrest is warned ("Riot next turn"). If it ends the next one in
Unrest too, it **riots**: it loses 5% of its people and 10% of the soldiers in
each garrison regiment, and each general in the garrison has a 1 in 4 chance
to fall. A riot doesn't take the city, and it still pays its (halved) gold.
If it ends a third turn in a row in Unrest, it **revolts**: rebel militia
rise, one regiment per 2,000 people (at least 1, at most 5), and attack the
garrison, which keeps the city's defense bonus. If the garrison holds, the
rebels who fell are gone from the city and the city is cowed (+20 order,
fading over 10 turns). If it's beaten (or there's none), it's destroyed, and
the city goes over to the **Rebels**, with the surviving rebels as its
garrison. Ending a turn at 30% or more starts the count over. Losing your last
city this way puts you out of the game.

**Rebels** (grey) hold every city that revolted, or that a rebel army took
(see Events). They take no turns in the order: their cities don't grow, pay or
build, and their garrisons never march out or sally.
Every 3 turns after its revolt, a rebel city raises another regiment of
militia, up to the size of its revolt. Anyone may attack, besiege or starve a
rebel city. Whoever takes one chooses its fate as usual, but pays **no conquest
malus**. Rebels aren't a faction in the race: they never win, they're left off
the scoreboard, and a key city they hold counts for no one.

Only the owner sees a city's order. The city panel shows it ("Order 52% ·
Uneasy", with "Riot next turn." or "Rioting: revolt next turn." under it when
one is coming), and its tooltip lists each cause with its points (a recent
harvest, squalor and a temple among them), the garrison as
"580 soldiers, 5.8% of the people: +23". The tax arrows' tooltips show the
order each rate would give. A raised fist on the name plate marks a city that's Uneasy (yellow) or in
Unrest (red), with "Riot" beside it while it's rioting.

**Moving the capital.** **Make capital**, under the tax rate of any of your
other cities, makes it your capital. It's free, and you can do it whenever you
like, as often as you like (not in a city whose fate you haven't decided). The
+10 goes with it, and distance is measured from the new seat; the tooltip
shows what that does to the order of your cities. The AI moves its
capital too, when a city would raise its cities' order by 20 or more
in all.

**A fallen capital.** When a faction's capital is taken, its largest
remaining city becomes its capital, and every city it still holds is shaken:
−35 order, fading evenly over 10 turns. It counts however the capital is lost
(taken, revolted, or carried off by a rebel general), but not when you move it
yourself. Lower taxes and garrison your cities to ride it out; a stretched
empire may lose cities to revolt. A second fall restarts the 10 turns.

## Armies

Every unit is a set of battle stats (see **Battles** for how they're used).
There are two tiers of unit:

- **Power units**, dearer, that counter each other and the cheap lines:
  - **swordsmen** break spearmen, skirmishers and militia;
  - **archers** shoot down swordsmen, spearmen and militia;
  - **cavalry** run down archers and skirmishers.
- **Cheap counters**, each poor at everything but its target:
  - **spearmen** stop cavalry;
  - **skirmishers** stop archers.

Militia are big, cheap regiments of poor fighters.

| Unit     | Movement | Attack | Armor | Special                  | Regiment     | Cost per regiment (basic) | Upkeep per regiment (basic) | Trained in       |
|----------|----------|--------|-------|--------------------------|--------------|---------------------------|-----------------------------|------------------|
| Militia  | 12       | 8.5    | 8     | —                        | 220 soldiers | 198 gold                   | about 6 gold a turn         | any city         |
| Spearmen | 12       | 21     | 23.5  | +89 against mounted; shields block 8% of missiles (more in Skirmish) | 180 soldiers | 360 gold                  | about 9 gold a turn         | a Barracks       |
| Swordsmen | 12      | 34     | 29.5  | Armor-piercing 36%       | 140 soldiers | 378 gold | about 8 gold a turn | a Barracks |
| Skirmishers | 12    | 12     | 18.5  | Missiles 37, range 1 (javelins); shields block 72% of missiles | 160 soldiers | 320 gold | about 10 gold a turn | an Archery range |
| Archers  | 12       | 12     | 12    | Missiles 69.5, range 2   | 160 soldiers | 432 gold                  | about 10 gold a turn         | an Archery range |
| Cavalry  | 16       | 57     | 20.5  | Charge +30, +35.5 against infantry, mounted | 120 soldiers | 432 gold                  | about 10 gold a turn         | Stables          |

Any city can train militia. Spearmen and swordsmen need a Barracks, archers
and skirmishers an Archery range and cavalry Stables, which even a level-1 city can build.
Each level of the building unlocks a better **tier** of its units:

| Tier     | Building level | Stats | Gold and upkeep | People |
|----------|----------------|-------|-----------------|--------|
| Basic    | 1              | ×1    | ×1              | same   |
| Advanced | 2 (level-2 city) | ×1.3 | ×1.5           | same   |
| Elite    | 3 (level-3 city) | ×1.6 | ×2.1           | same   |

Every stat is multiplied, so a regiment of elite spearmen (180 soldiers, 756
gold, about 19 gold a turn) fights like 288 basic spearmen: a little dearer
per gold, much cheaper per person. A regiment keeps the tier it was trained
at, and is marked II or III in its box. Militia come in one tier. A regiment
of militia loses to a regiment of any other unit. Militia are cheap in gold and dear in
people, but poor fighters, so at equal gold every other unit beats them.

**Rosters.** Every culture has the same units with the same stats and prices,
but not every tier of each, and calls them by its own names. A dash is a tier
it never trains:

| Unit | Tier | Roman | Hellenistic | Punic | Celtic | Thracian |
|---|---|---|---|---|---|---|
| Spearmen | Basic | — | Levy pikemen | Libyan spearmen | Spear levy | Tribal spearmen |
|  | Advanced | Triarii | Phalangites | Sacred Band | — | — |
|  | Elite | Veteran triarii | Silver Shields | — | — | — |
| Swordsmen | Basic | Hastati | Thureophoroi | — | Warband | — |
|  | Advanced | Principes | Thorakitai | Iberian swordsmen | Sworn swords | Falxmen |
|  | Elite | Veteran legionaries | — | — | Champions | Chosen falxmen |
| Skirmishers | Basic | Velites | Psiloi | Libyan javelinmen | Javelin youths | Javelinmen |
|  | Advanced | — | — | Balearic slingers | Picked javelinmen | Peltasts |
|  | Elite | — | — | — | — | Royal peltasts |
| Archers | Basic | Allied archers | — | Levy archers | Hunters | Bowmen |
|  | Advanced | Auxiliary archers | Toxotai | — | — | — |
|  | Elite | — | Cretan archers | — | — | — |
| Cavalry | Basic | Equites | Light horse | Numidian riders | Tribal riders | Light riders |
|  | Advanced | — | Companions | Punic horse | Mounted nobles | Lancers |
|  | Elite | — | Royal Companions | Noble horse | — | Royal riders |

A city trains its owner's roster, whoever founded it. A level of a Barracks,
Archery range or Stables that would add nothing to train isn't offered (a
second level of Stables, for Rome). A regiment outside its owner's roster,
such as Rome's starting spearmen, fights on under its plain name but can't be
retrained. Mercenaries have names of their own, by the land they're hired in
(see Mercenaries).

Every faction starts with 2,000 gold, a **general** (see Generals) leading
two regiments of Militia and one each of Archers and Cavalry in its capital,
and a regiment each of Militia and Spearmen garrisoning each of its other
cities, ready to move on turn 1. It also starts with a **scout** and a
**diplomat** in its capital (see Scouts, and Diplomacy).

**Training.** Soldiers are trained as **regiments** of one unit type from the
Recruitment tab of a city's screen: click a unit's card to queue it. Each city
has a **recruitment queue** of up to 6 orders, shared by training and
retraining. Orders are paid for in gold when queued, and each soldier takes
one person from the city when completed (a city can't go below 400 people).
At the end of each of your turns the city trains **one new regiment** (the
first training order in the queue), which joins the army there, ready to move
on your next turn. Every order can be
cancelled (its ×) for a full refund. Training waits if the city hasn't the
people to spare or the army there is full, and the whole queue stops while
the city is besieged.

**Retraining.** Damaged regiments in an army standing in one of your cities
can be brought back to full strength there, if that city could train them
(the tier in your roster, and the unit's building at that level; militia anywhere): in the city screen's Retraining
tab, choose them and queue them. They don't wait their turn: everything
queued for retraining is back to full strength next turn, however much
training is queued ahead of it. It costs what training the missing soldiers
would. A regiment that leaves the city (or is lost) is dropped from the queue
and refunded at once.

**Mercenaries.** Every city's territory has mercenaries for hire, up to
440 soldiers, whoever owns it. An army of yours standing anywhere in a
territory (or your own city) can hire them at once, with **Hire** in the
bottom bar, buildings or not. Who they are depends on the land the city is
in: each offers one basic, one advanced and one elite unit. That stays the
same whoever holds the city. Hover a city's or a tile's owner in the bottom
bar to see who is for hire there.

| Land | Basic | Advanced | Elite |
|---|---|---|---|
| Italy and Sicily | Hoplites (spearmen) | Mamertines (swordsmen) | Tarentine horse (cavalry) |
| Iberia | Iberian horse (cavalry) | Mercenary Balearic slingers (skirmishers) | Celtiberians (swordsmen) |
| The north (Gaul, Germania, Britain) | Gallic swordsmen (swordsmen) | Gallic horse (cavalry) | Gaesatae (spearmen) |
| Greece and Macedon | Hoplites (spearmen) | Agrianians (skirmishers) | Mercenary Cretan archers (archers) |
| The Danube and the steppe | Triballi (skirmishers) | Steppe archers (archers) | Steppe riders (cavalry) |
| The east (Asia, Syria) | Cappadocian horse (cavalry) | Syrian archers (archers) | Galatians (swordsmen) |
| Africa and Egypt | Gaetulian horse (cavalry) | Nubian archers (archers) | Moorish javelinmen (skirmishers) |

They join the army
straight away, with the army's moves left, so they march on with it, and
take no people (hired into an empty city, they can't move until your next
turn). They cost twice as much as trained ones of the same tier, to hire and to keep, and are
marked with a gold dot:

| Gold to hire (upkeep a turn) | Basic | Advanced | Elite |
|---|---|---|---|
| Spearmen | 720 (18) | — | 1,512 (39) |
| Swordsmen | 756 (17) | 1,134 (25) | 1,588 (35) |
| Skirmishers | 640 (19) | 960 (29) | 1,344 (40) |
| Archers | — | 1,296 (29) | 1,815 (40) |
| Cavalry | 864 (20) | 1,296 (31) | 1,815 (43) |

Each hire takes its soldiers from the territory's supply, which grows back
by 40 a round. Mercenaries are never retrained in a city: an army **tops up**
its damaged mercenary regiments from the territory it stands in, at the hire
price of their own tier, as far as the supply goes, whichever land it's in.
They merge only with mercenaries of the same name. A besieged city can't hire.

**Upkeep** is paid at the end of each of your turns, after income. If the
treasury can't cover it, gold goes below zero: while in debt you can't train
or hire new regiments, but your armies (mercenaries too) stay intact.

**Disbanding.** Regiments standing in your own territory can be disbanded: tick
them and click **Disband** in the bar's Army tab, then confirm. Their upkeep stops at
once and their soldiers go home, one person each, to the city whose land they stand
in, hired mercenaries as much as trained ones. There's no refund, and their experience
is lost. Not outside your own territory, not in a besieged city (its garrison is shut
in), and never a general's bodyguard. The AI doesn't disband.

**Stacks.** An **army** is a stack of up to 10 regiments on one tile, and
only one army can stand on a tile. Selecting an army chooses every regiment
in it, so a stack moves at the pace of its slowest regiment. Leave some out
(click their boxes) to send the rest on alone, which splits the army.
Stopping on a friendly army merges into it, if the combined stack has room.

**Experience.** Regiments earn experience from the enemy soldiers they kill:
a point for every 15, won or lost, if they survive. A regiment's kills are its
own: the enemy's losses in the battle are shared out by what each regiment dealt
(archers' arrows and skirmishers' javelins count), and the winners also share the rout, the horsemen
taking those they ride down. A regiment that barely fought earns little, and
chasing a small band earns little, since there's little to kill. At 2, 3, 6, 8, 13 and 17 points a regiment
reaches levels 1 to 6, each adding +5 attack and +5 armor, shown as pips on
its box. It costs nothing to keep. Arrows ignore armor, so veterans fear archers
most. Retraining's recruits dilute experience in proportion, and merged regiments
share theirs out by soldiers.

**Generals.** Every faction starts with one general, in its capital's army.
Seven start with the man history gives them in 218 BC (the rest roll one):

| Faction | General | Age | Command / Authority / Loyalty | Trait |
|---|---|---|---|---|
| Rome | Publius Cornelius Scipio, consul | about 50 | 5 / 6 / 9 | Wary |
| Carthage | Hannibal Barca | 29 | 8 / 7 / 9 | Swift |
| Macedon | Philip V, king | 20 | 5 / 6 / 10 | Swift |
| Greeks | Aratus of Sicyon | 53 | 3 / 7 / 8 | Wary |
| Seleucids | Antiochus III, king | 23 | 5 / 6 / 10 | Besieger |
| Egypt | Ptolemy IV, king | 26 | 3 / 5 / 10 | Wary |
| Numidia | Syphax, king | about 32 | 5 / 5 / 10 | Swift |

When an army without a general wins a battle, a **general** may
rise to lead it. Your faction can have one general per city it holds, and the
chance is highest while few of those places are filled: 70% after an even
fight with no generals yet, 35% with half your places filled, none once
they're all filled. It's then scaled by the odds before the battle (each
side's strength, as in the battle preview):

- **Against a weaker enemy** you get between half the chance and all of it:
  beating a force a quarter your strength gives 5/8 of it (44% with no
  generals yet). An enemy under about a seventh of your strength gives
  nothing: chasing down stragglers makes no general.
- **Against the odds** the chance climbs to a certainty: a win against an
  enemy 1.5 times your strength or more always brings a general while you
  have a place free.

The army needs room for one more regiment; if a full army would have gained
one, you're told it had no room. He rides in his own
regiment, a **bodyguard** of 60 riders (movement 16, attack 80, armor 40,
charge +30, mounted), shown by his portrait in his box (a face of his own,
from his name and culture) and a star on the army's banner.
On the map his army's soldier wears a dark cloak and a white crest or a gold
plume on his helmet, by culture (Hellenistic generals also a bronze cuirass).
He's never trained, hired, retrained or merged. His bodyguard gets 6 riders
back at the start of each of your turns, free, while it's in your own
territory; abroad it stays as worn down as it is. He's paid a
flat 6 gold a turn in wages. While he's on the field he **steadies** his
side: every unit in the battle gets +9% morale, and +0.5% more for each point
of his Command (+10% for a general of Command 2; several generals on a side
don't add up: the best counts). Each round he may be **struck down**, about 5% of the time
over a battle of usual length (more in long ones). The first time, he's
**wounded**: carried off the field with his bodyguard, riders kept. The
second time, he **falls**, and his bodyguard with him. Either way his side
loses his steadying, and every unit still fighting is **shaken** by another 25%,
which can break it. A wound never heals: his card marks him Wounded, and the
first one leaves him **Scarred** (1 less Command, 1 more Authority). He
also dies if his bodyguard is wiped out, as when his whole army is
destroyed. When his army is beaten and flees, his bodyguard loses riders on
the way like any regiment; if the pursuit would cut it down, he gets away
**wounded** with 10 riders instead, unless he's wounded already. His
bodyguard never merges with another general's. A side that loses a general in a battle
doesn't gain a new one from it.

**Stats.** Every general has three stats, from 0 to 10, shown on his card
(his card's tooltip says what each does):

| Stat      | A new general | Effect |
|-----------|---------------|--------|
| Command   | 1–3 | Per point, his army deals 1.5% more in melee and takes 1.5% less when defending; it also adds to his steadying (above) |
| Authority | 1–3 | +1 order per point in your city his army stands in; his regiments gain 1 more experience point from a battle for every 5 points |
| Loyalty   | 5–8 | At 8 or more he refuses every bribe; below 8, each point less makes him likelier to take one (see Diplomacy). Under 6 he may **rebel** (below). Deeds and triumphs change it |

He also starts with one **trait**, and each battle his side wins may teach
him something: a trait he hasn't got, or a point of Command or Authority,
rolled among what's left. The harder the win, the better the chance, by the
beaten enemy's strength against his side's:

| Beaten enemy's strength | Chance he learns something |
|---|---|
| 80% of his side's or more | 50% |
| 50–80% | 25% |
| 25–50% | 10% |
| 15–25% | 5% |
| Under 15% (stragglers) | None |

His stats and traits work for his whole army while he leads it. An army can
have several generals, like any other regiment, but only its leader's count:
the one with the most Command, then the most traits, then the most
experience, then the one who has been in the army longest. In a battle fought
by several armies, the side's best general leads it (his Authority counts
for the order of a city wherever he stands in it, leading or not):

| Trait       | Effect |
|-------------|--------|
| Swift       | His army moves 3 points further a turn (never above 16) |
| Besieger    | Walls count 15% less when his army storms a city |
| Wary        | His army loses 40% fewer soldiers while fleeing |
| Scarred     | From his first wound: 1 less Command, 1 more Authority |

**Deeds.** What he does gives him a name, good or bad, each once: a change to
his stats when he earns it, listed with his traits.

| Trait     | Earned when | Chance | Change |
|-----------|-------------|--------|--------|
| Renowned  | He wins against an enemy at least 1.2 times his side's strength | 50% | +1 Command, +1 Authority |
| Veteran   | He wins his 5th battle | Always | +1 Command |
| Timid     | His army flees for the 3rd time (routed, or withdrawn from an attack) | Always | −2 Command |
| Butcher   | His army takes a city you enslave or put to the sword | 50% | +1 Command, −2 Authority |
| Just      | His army takes a city you occupy | 25% | +1 Authority |
| Idle      | 30 turns (15 years) in a row in one of your cities, without a battle | Always | −1 Command |
| Ambitious | 5 turns in a row outside your land, with 2 wins in that time | Always | −2 Loyalty, +1 Authority |
| Honoured  | He holds a triumph (below) | Always | +2 Loyalty |
| Resentful | 6 turns in a row in an army led by a younger general | Always | −1 Loyalty |

**Events.** At the end of your turn each general may draw an **event
card** (5% a turn, about one every 20 turns): a small story that changes his
traits or stats, your gold, or the order of the city he stands in, told in
your reports, e.g. "Marcus Varro takes to wine in Capua's taverns: now
drunkard, −1 Command." Each card comes to a general once, and only when he
fits it: where he is, his traits, his record, age and Loyalty. Stories chain
through traits: a Drunkard may brawl in the forum, or swear off wine. A card
costs gold only if your treasury keeps this turn's upkeep. Its order shows in
the city's tooltip under the card's name and fades over 4 turns. Cards give
five traits of their own:

| Trait    | From | Change |
|----------|------|--------|
| Drunkard | Taking to wine after 4 idle turns in a city (lost if he swears off it) | −1 Command |
| Pious    | Sacrificing at a temple | +1 Authority |
| Popular  | His soldiers hailing him on campaign | +1 Authority, −1 Loyalty |
| Corrupt  | Dipping into the pay chest on campaign | −1 Loyalty |
| Learned  | Studying the great campaigns, while under 30 | +1 Command |

The deck's 27 cards are in `src/data/generalEvents.ts`.

**Triumphs.** At the end of your turn, a general whose army stands in your
capital holds a **triumph** if he has won a battle and has 2 or more traits:
he's Honoured, and every city of yours gains +10 order, fading over 8 turns.
Each general holds one at most.

**Rebellion.** A general with Loyalty under 6 who leads an army may
**rebel** at the end of your turn: his army goes over to the Rebels where it
stands, general and all, with the city it's in if it's yours. The chance is
1% a turn for each point of Loyalty under 6, raised by a tenth for each point
of his Authority and by a twentieth for each tile between his army and your
capital. His army card marks him ⚠ while he's disloyal. Only an army's
leader can rebel: a loyal leader holds a disloyal general in check.

**Age.** A new general is 25 to 40, and two turns make a year: his card shows
his age. At 55 he's **Old** (1 less Command, 1 more Authority), and from then he
may die of old age at the start of each of your turns: 4% at 55, 2% more for
each year after (16% at 61), his bodyguard with him.

**Family.** While you have a general's place free, a young man of your
family may **come of age** at the start of each of your turns (5% a turn):
a general of 18 to 25, with a new general's stats and trait. He joins the
army in your capital, or forms one there; if that army is full, he goes to
your largest city with room. Factions that start with a historical general
draw his kin first (Hannibal's brothers Hasdrubal and Mago, Philip V's sons
Perseus and Demetrius…), then their culture's names.

**Merging.** Damaged regiments of the same type and tier can be merged into fuller
ones: 120 and 140 Spearmen become 180 and 80. Full regiments are left alone.
It's free and takes no movement, but a merged regiment moves at the pace of
the slowest one that went into it.

**Movement** is in points. Entering a tile costs 2 on plains, 3 in forest,
hills or desert, and 4 in mountains, so infantry cover 6 tiles of open
ground, 4 of rough ground or 3 of mountains a turn, and cavalry 8, 5 or 4. An
army may enter a tile only if it has the points, except that it can always
take one step at the start of its turn.

**Roads** run between every two cities whose regions border on the map,
however far apart they stand: the cheapest way from one city to the other
through their two regions, laid out when the game starts. A city's Roads
building builds the half that runs through its own region, and the map draws
it, from a dirt track to a paved road. On a built
road, every tile costs the same whatever the terrain, for every army that
marches on it, enemies included; off the road, land costs what its terrain
does:

| City's roads      | A tile of its road |
|-------------------|--------------------|
| None              | the terrain's cost |
| Tracks (1)        | 1.5                |
| Roads (2)         | 1                  |
| Paved roads (3)   | 0.5                |

A city whose region borders no other city's (an island's) has no roads to build.

**Zone of control.** Every army controls the tiles next to it. An army of a
faction at war with its owner that moves into one of those tiles must stop
there for the rest of the turn: it can still attack from there, but it can't
walk past. Factions at peace put out none: their armies walk past each other
(though never onto each other's tile) and through each other's land.

**March orders.** Right-click a tile beyond this turn's reach to send the
chosen regiments marching there. They move as far as they can at once, then
take their next step **at the end of each of your turns** with whatever
movement they have left, so you can still use the army during your turn. The
route is drawn in a different colour for each turn of the journey, with a dot
where each turn's march ends. A march stops when the army arrives, when its
way is blocked, or when an army it's at war with is next to it.

**Boats.** A city with a Port trains boats from its Recruitment tab, one unit
in three tiers, the Port's level the best it builds:

| Boat        | Needs         | Cost     | Upkeep | Speed (sea tiles a turn) |
|-------------|---------------|----------|--------|--------------------------|
| Barges      | Jetty         | 120 gold | 2      | 8                        |
| Transports  | Harbour       | 180 gold | 3      | 10                       |
| Galleys     | Great harbour | 252 gold | 4      | 12                       |

A boat takes 2 turns, then is launched on the sea nearest the city (it waits
in the queue while every such tile is taken). Boats on one sea tile are a
**fleet**, of up to 10 boats; one fleet per tile, and never onto another
faction's. A fleet sails at its slowest boat, sees 3 tiles, and **carries one
army** of up to 10 regiments, whether it has one boat or ten (extra boats
add nothing yet). Fleets never fight: they can't attack or be attacked and
put out no zone of control. Select a fleet and right-click a highlighted sea
tile to sail it (onto your own fleet, they join).

**Boarding:** with an army selected, your empty fleet next to it is
highlighted; right-click it and the ticked regiments board, ending their move
(the fleet can still sail that turn). The rest stay ashore. Not out of a
besieged city.

**Landing:** on a later turn, select the fleet and right-click a highlighted
shore: open land next to the fleet, or your own city there (joining its army
if there's room), never another faction's city or an army. **Landing takes the
army's whole turn**: it has no moves left, and can't attack or lay siege until
your next turn. Regiments aboard pay upkeep as usual and can't be retrained.
A faction that falls loses its fleets and the armies aboard. The sea crossings
still stand alongside boats.

## Battles

Armies attack an enemy army, or an enemy city with no army in it, which
captures the city. The target can be anywhere the army can reach this turn:
it marches up, then attacks if it has movement left when it arrives.

A battle is fought in **rounds**:

1. **Missiles.** Before the lines meet, missile troops shoot, one round for
   each point of their **range**: archers for 2 rounds, skirmishers' javelins
   for 1. The lines meet once the longest range on the field has been shot,
   so a battle without missile troops starts in melee. Arrows and javelins
   ignore armor, which is why archers beat armored swordsmen. Horsemen close
   fast: only the first round reaches them, at half effect. **Shields** block
   their share of missiles: skirmishers' block 72%. Spearmen raise theirs
   only in Skirmish (23%), so archers wear them down otherwise.
2. **Melee.** Then every regiment fights each round, killing soldiers by its
   attack over the target's armor. A unit adds its bonus against **mounted**
   units (spearmen) or units on **foot** (cavalry). The **armor-piercing**
   share of its attack strikes as if the target wore only the lightest armor
   (10), so it's worth more the heavier the target's armor: it's how
   swordsmen cut through armored lines. Attacking cavalry add their charge
   in the first melee round, on open ground (plains or desert) and never
   against a city. **Extra men strike less:** each soldier a side has beyond
   the enemy's number adds only a quarter of a soldier's blows, since few of
   them find someone to fight. They still make the army harder to wear down,
   so the bigger army usually wins, but it pays for it.
3. Each regiment's blows are spread over the enemy's regiments by size, and
   each round has a large element of luck.
4. **Units break one by one.** A side's regiments of one type fight as one
   unit ("the spearmen"). Each unit's **morale** is the share of its
   soldiers it will lose before it runs: Militia 30%, line units 70%,
   advanced 80%, elite 90%, a general's bodyguard 80% (a unit of mixed
   tiers averages them by soldiers; never above 95%, a general's bonus
   included). A unit that breaks leaves the field,
   and the enemy's blows fall on the units still fighting. Its break
   **shakes** the rest of its side: each loses a quarter of the broken
   unit's share of the side's soldiers from its morale, so militia half the
   army running take 12.5% off everyone else's. A unit shaken past what it has already
   lost breaks at once, and shakes the rest in turn. A side loses when all
   its units have broken (if both run out together, the defenders hold).
   The winner keeps the losses it took, so a one-sided win is cheap and a
   close one costly; its broken units' survivors stay with it.
5. **Nowhere to flee: no breaking.** Troops that couldn't flee if beaten (a
   garrison defending its city, a besieged garrison that sallies, an army
   with nowhere to go) never break: they fight until the last of them
   falls or the enemy runs.

The battle result tells **how it went**, round by round: each unit that
broke, ran early because it was shaken, or was cut down to the last man, and
any general wounded or fallen.

**Routs.** A beaten army **flees** up to 3 tiles **toward home**: to its
nearest own city in reach, or else to a tile nearer to one, as far from the
enemy as it can get. Cut off from home, it flees wherever it can, but never
stops in the winner's land: an army caught deep in enemy land with no way
home has nowhere to flee. It can't pass enemy armies or cities, or cross the
sea, and arrives with no movement left. On
the way it loses another 10% of its survivors, plus half a soldier for each
of the winner's surviving horsemen (an elite one counts 1.6). A regiment cut
down below a tenth of its strength scatters. An army with **nowhere to
flee fights to the death** and is destroyed, and so is a garrison defending
its city and a besieged garrison whose sally fails. An army that attacked
from its own city falls back inside its walls.

The defender gets its terrain's defense bonus (forest +7.5%, hills +11.25%,
mountains +18.75%), plus 10% in a city and its walls (+15%, +30% or +50%).
They're all added, so a hill city with stone walls defends at
11.25% + 10% + 30% = +51.25%. The defenders deal that much more and take that much
less, so +50% makes a garrison fight like one nearly twice its size.

**Joint battles.** Every army on a tile next to the attacker or the
defender joins the battle on its own side (two armies can fight across a sea
crossing, but no one joins them from across one): the attacker's other armies bring
their regiments that can still move, the defender's bring all of theirs.
**Allies join too**: an ally's army always joins the defenders (attacking one
ally is war with both), but joins the attackers only if that ally is already
at war with the defender, so a pact never drags an ally into a war. Each army's
survivors go back to their own army, and a city taken goes to the leading army's owner. A
beaten side's armies each flee (or fight to the death). **Attacking costs 6
movement** for every regiment that attacks, so a winner can move on or attack
again with what's left, while taking a city or fleeing ends its move. An army that marches through one of your own on its way
to attack fights alongside it. If the attackers win a battle for a city, the leading army marches
in and captures it.

**Battle stances.** Each side picks a **stance** before a battle, and
each unit takes its own formation under it. The defender picks first, when it
answers the attack, then the attacker; neither sees the other's until the
battle is fought.

| Unit | **Steady**: hold the line | **Aggressive**: close fast | **Skirmish**: keep your distance |
|---|---|---|---|
| Spearmen | as usual | attack ×1.1, bonus against mounted ×0.51 | shields +15%, armor ×0.55 |
| Swordsmen | as usual | attack ×1.1, armor-piercing +10%, armor ×0.65 | shields +41%, attack ×0.64 |
| Archers | as usual | range 1 (one round), arrows ×1.3 | range 3 (three rounds), armor ×0.55 |
| Skirmishers | as usual | javelins ×1.3, armor ×0.75 | range 2 (two throws), javelins ×0.65, attack ×0.8 |
| Cavalry and bodyguards | as usual | charge ×2.3, attack ×1.13, armor ×0.8 | armor ×1.24, charge ×0.3, attack ×0.78 |
| Militia | as usual | as usual | as usual |

Steady is the battle as it always was. Range decides how long the missiles
last, so Aggressive archers shorten that phase and Skirmish archers lengthen
it. The right stance depends on both armies: archers facing slow infantry
want Skirmish, which Aggressive answers; spearmen facing cavalry are best
Steady. The battle panel shows each stance's chance as a range, from the
enemy's best reply to its worst, and the likely losses averaged over their
three replies. The AI picks the stance whose worst case is best, attacking
or defending, from what it can see; it never sees yours. Rebels always fight
Steady.

**Withdrawing.** An army that's attacked may **withdraw** instead of
fighting: it falls back 3 tiles toward home, the way a beaten army flees,
but loses nothing. The attacker keeps its movement, since no battle was fought, and may
follow. Withdrawing costs the army time: it starts its owner's next turn
with only a quarter of its movement, so it can't march straight back and
attack. An army can withdraw once until its owner's next turn: a second
attack before then must be fought. The same goes for an army that fled a lost
battle: if the winner, or anyone else, catches it before its owner's next
turn, it must fight. It can't withdraw if it's a garrison in its
own city (besieged or not), if it's besieging a city, or if it has nowhere to
go: besiegers hold their lines and fight, or lift the siege first. In a joint
battle the defending armies all fall back or all fight, so a garrison that
joins in means no one withdraws. Whether the
attacker can catch up depends on the movement it has left: fresh infantry on
open ground just can, fresh cavalry easily, and an army that marched in from
afar can't. When an enemy attacks one of your armies, garrisons included, its
turn pauses and the battle panel asks you, from your side: your stance
(Steady is picked), then Fight, or Withdraw where the army may. The AI picks
its stance with its attack, so the battle is fought as soon as you answer. The
Overview's Game tab can let the AI answer every attack for you. The AI withdraws when its chance of holding is under 40%.
Rebels never withdraw, and their attacks are always fought, Steady.

When you attack an army, the defender answers first: if it withdraws, you're
told so and there's no battle. If it stands, the **battle panel** shows the
three stances, each with your chance of victory as a range over their hidden
replies (estimated by fighting the battle out 200 times for each), who would
fight, each side's strength, the defender's bonuses, and what each side would
likely lose if you win and if you lose, and whether the loser could flee. Pick a
stance, then Fight or Cancel: cancelling calls the attack off with nothing
lost. Attacking a faction you're at peace with opens the panel before they
answer, with the war it starts; your stance is then set before they
answer. After any battle you take part in, including
an AI's attack on you, a **result screen** shows who won, both stances, and
what each side lost.

## Sieges

Right-click an enemy city with an army selected, and the army marches up to
it and lays siege (declaring the siege uses no movement). The siege screen
shows when the city surrenders, your siege works, when you can storm, the odds
at full works, its garrison and your forces around it. Once you can storm, it
leads with the odds of doing so now:

- **Continue the siege** keeps the siege going.
- **Storm the city** opens the battle panel. A walled city with a garrison
  can't be stormed until your siege works are ready (below).
- **Withdraw** lifts the siege, and the city's supplies are refilled.

Clicking a city you're already besieging reopens the screen. A city in sight
with no garrison is simply taken.

On the map a besieged city is ringed with stakes, with pennants in the
besieger's colours, and the besieging soldiers strike once as the siege
starts, then face it with weapons raised.

A besieged city earns no gold, doesn't grow and can't train or build. The
turn a siege is laid costs it nothing more. From the first full turn it suffers
**attrition**: its garrison loses 5% of its soldiers and the city 1% of its
people each turn. Every city holds supplies: 3 turns at level 1, 4 at level 2
and 5 at level 3, the capital included. Each full turn under siege
uses one, and **when they run out the city surrenders**: its garrison is destroyed and the besieger's strongest army
next to it marches in. The siege holds as long as the besieger ends its turn
with an army next to the city; otherwise it's lifted. It's also **broken at
once if the besiegers lose a battle** at the city or next to it: a failed
storm, a successful sally or a relief force beating them. A faction that
falls ends all its sieges. If the **garrison
dies**, in a failed sally, beside a relief force or to attrition, the besieger's
strongest army next to the city marches in at once and takes it, whoever's turn
it is; a city taken on another's turn has its fate decided on your own. However a siege
ends, the city's supplies are refilled at once, so another siege starts from
full stores.

**Siege works.** A garrisoned city with walls can only be stormed by its
besieger, and only with enough siege works: 1 point for a palisade, 2 for
stone walls, 3 for great walls. An empty walled city and a city with no walls
can be taken at once. At the end of each of your turns, starting with the turn
the siege is laid, your soldiers next to the city build 1 point per 1,000
soldiers (horsemen count half), up to 5: ladders, rams, a siege tower, two
towers, full siege works. Each whole point takes 20% off the walls' bonus, so
at 5 they add nothing; the city's own +10% and the terrain stay. More works
mean better odds, and the siege screen shows the odds now and at full works.
All works are lost when the siege ends for any reason.

| Besiegers | Works a turn | Palisade | Stone walls | Great walls | Full works |
|---|---|---|---|---|---|
| 400 soldiers | 0.4 | 3 turns | 5 | 8 | 13 |
| 750 soldiers | 0.75 | 2 | 3 | 4 | 7 |
| 1,300 soldiers | 1.3 | 1 | 2 | 3 | 4 |
| 1,900 soldiers | 1.9 | 1 | 2 | 2 | 3 |

A besieged garrison is shut in: it can't leave the city, and can only attack
the besiegers next to it and join battles against them. The city is sealed
the other way too: no army can march in, yours included, so a relief army
must beat the besiegers from outside. The defenders can break a siege by attacking the
besiegers, and a relief army can do the same from outside.

## Taking cities

Whenever you take a city (storming it, walking into an empty one, or a
surrender), you choose its fate:

| Choice          | Its people                                              | Plunder            |
|-----------------|---------------------------------------------------------|--------------------|
| **Occupy**      | Kept as they are                                        | 10 gold per 1,000  |
| **Enslave**     | 25% sent to your other cities (shared evenly), 4% lost  | 30 gold per 1,000  |
| **Exterminate** | 40% killed                                              | 60 gold per 1,000  |

Plunder grows by 50% for each city level above 1, and is always worked out
from the city's population when it falls, so a city that's already been
sacked yields much less. A 10,000-person level-2 city gives 150, 450 or 900
gold.

Every fate leaves the people restless for a while (see Public order), and
fewer people need fewer soldiers to keep down: each card shows the garrison
the city would need to be content. A 10,000-person city just taken near your
capital needs 1,500 soldiers in it to be content after occupying, 1,050 after
enslaving and 900 after exterminating. With none it's Uneasy on normal
taxes, and after 20 turns it's content with none. You must decide before ending your turn; a city that surrenders at the
end of your turn is decided at the start of your next. A faction with no
cities left is eliminated.

## Events

From turn 5, a little luck beyond battles. Every roll comes from the game's
seed, so the same seed brings the same events while the game plays the same.

**Harvests**, rolled for each city as its owner's turn ends:

| Harvest | Chance a turn | Effect |
|---|---|---|
| Good | 1%, never while besieged | +5% people (up to capacity), +20 gold per city level, order +10 |
| Poor | 1%, 2% while besieged | −5% people (never below 1,000), −20 gold per city level (debt allowed), order −10 |

The order change shows at once and fades evenly over 4 turns ("Poor harvest
−8" in the order tooltip). A new harvest replaces the last. The owner hears
about it in the reports.

**Rebel armies.** Each round there's a 3% chance that a **rebel army** rises
on a free land tile 2–6 tiles from some city (never on a city, and never on or
next to an army). The owner of the nearest city hears of it ("Rebels have
risen near Apulum"). It
has 1 regiment if it rises before turn 15 and one more every 10 turns, up to 6
from turn 55: the first is militia, the others are basic militia, spearmen,
archers or cavalry, all full and green, with no general.

It does nothing the round it rises. From the next, at the start of each round
(the **Rebels turn**, before the first faction), it marches with all its
movement on the nearest city by path, whoever holds it, attacks any army in
its way, storms an unwalled city, and besieges a walled one. If its target
falls to someone else first, it keeps it only if it would still win there
(50% or better); otherwise it marches on the weakest city it would beat within
3 turns' march, or waits where it stands until there is one. A city it takes
becomes a rebel city (no plunder, no fate), raising militia like any other.
Rebel armies cost nobody anything, never raise a general, and are gone when
destroyed. Any faction, you included, can be hit.

## Diplomacy

Every faction starts **at peace** with every other; the Rebels are at war with
everyone. Two factions are either at peace or at war, and two at peace may also
be **allies** and have a **trade pact**. The Overview's Factions tab shows where
each faction stands with you (War, Peace or Ally, and trade), and its wars and
pacts in the row's tooltip.

**War** needs no declaration: **attacking or laying siege to a faction at peace
starts it**, before the battle, and brings in that faction's allies too. An army
marching up to strike moves at peace first, so a neighbour's army can walk up to
a border city and attack. Targets at peace are marked in amber rather than red,
the battle panel says what the attack would start, and before taking or besieging
a city at peace you're asked once. War ends any alliance or trade pact between
the two.

**Diplomats** carry every offer. A city with a Market trains one from its
Recruitment tab, for 100 gold and 3 gold a turn: an envoy in a pale robe with a
white flag of truce. He moves 16 points a turn, goes anywhere on land through
armies and his own faction's cities (never into another faction's city), never
fights, blocks nothing and can't be caught. He's moved
as scouts are (in the bottom bar's **Agents** tab when he's inside an army or a
city), and dismissed the same way. Standing in another faction's land, his
**Treaty** order opens a window offering it:

- **Peace**, to a faction you're at war with: the war ends, and sieges between
  you are lifted (the cities' supplies refill).
- **An alliance**, at peace: shared sight, free passage, and each other's armies
  join a battle when one of you is attacked (see Joint battles).
- **A trade pact**, at peace: your cities and theirs can trade, by today's rules.

Each option says what it does, or why it can't be offered now. The other side
answers on its turn. An offer made to you opens by itself as your turn starts,
a report with **Accept** and **Decline**; it never holds up your turn, and lapses
unanswered when your turn ends. Only one offer between two factions waits at a
time, and after a refusal neither side may offer the other anything for 5 turns.
The diplomat stays where he is and can make the next offer.

**Bribes.** A diplomat standing on or next to another faction's army in the field
(not in a city, not laying siege), led by a general, can offer him gold with his
**Bribe** order. The price is 30% of what the army would cost to train as it
stands, plus 10% of that for each point of the general's Authority. A general
with Loyalty 8 or more always refuses; below that, each point less gives a 15%
chance (45% at Loyalty 5). If he takes it, his army is yours where it stands,
its moves spent for this turn, and you pay; if he refuses, you pay nothing. The
diplomat is used up either way. You need room for another general (one for
every city you hold). A bribe starts no war and breaks no faith, and the Rebels can't be
bribed.

**Ending a pact.** The **End pact** button in your row for a faction on the
Overview's Factions tab ends your alliance and trade pact with it, on your turn,
at no cost and with no diplomat.

**Breaking faith.** Attacking an ally, a trade partner, a faction you made peace
with under 10 turns ago, or one whose pact you ended under 5 turns ago, is
allowed, but it costs you 50 reputation, and they think worse of you than after
an ordinary attack (see below).

**Opinions.** Each faction has its own opinion of every other, and every faction
has a **reputation** with everyone, all from -100 to 100 and starting at 0. The
Overview's **View** column shows how each faction views you: its opinion of you
plus your reputation (hover for the two). A share below is of the way left to
-100 or 100, so each deed counts for less the further things have gone.

| Deed | Opinion | Reputation |
|---|---|---|
| Attacking a faction at peace | theirs of you falls by 1/5 | |
| ...breaking faith | falls by another 1/5 | -50 |
| Taking one of its cities | falls by 1/5 | |
| ...and each time | its allies' falls, and its enemies' rises, by 1/20 | |
| Signing an alliance | +20 on both sides | |
| Signing a trade pact | +7 on both sides | |
| Fighting in an ally's battle | the ally's of you +20; its other allies' rises by 1/20 | +10 |
| Enslaving a city | | -2 |
| Exterminating a city | | -5 |

Every round opinions and reputations fade by 1/50 toward 0; opinions rise by
1/50 for each pact two factions hold, and everyone's of the **leader** (the
faction with the most cities, 6 or more) falls by 1/50. Being attacked changes
your opinion of the attacker, not theirs of you.

## Your opponents

The AI factions play by the same rules and under the same fog as you. What
to expect from them:

- **They go to war with a neighbour when they're strong enough**: soldiers at
  least 0.6 times its own and its allies' together (as the scoreboard shows
  them), and 0.3 more for each war they're already fighting, so few take on
  more than two fronts. How they view it shifts that by 1% a point: at -50 they
  need half as many, at 50 half as many again (never under a quarter or over
  double). Never an ally or a trade partner, nor a faction they
  made peace with lately: they don't break faith. A neighbour is a faction
  whose land touches theirs or whose city lies within 6 tiles of one of
  theirs; a faction with none (out on the edge of the map) counts the two
  nearest factions instead, however far. When pacts and truces cover every
  neighbour, they look to the two nearest factions they're free to fight. At peace, they train field
  armies against the neighbour they'd fight first. They offer and accept
  **peace** when losing to an enemy (it took a city from them in the last 10
  turns and they haven't taken one back, or they have under two thirds of its
  soldiers) or when fighting two wars, but never while besieging one of its
  cities. They ally with a faction that borders the same much stronger
  neighbour (half again their soldiers) if they view it at -20 or better, or
  with anyone they view at 40 or better, and sign a **trade pact** (one at most)
  with factions a route could join that they view at -10 or better, except one
  they mean to fight. They end their pacts with a faction they view below -15,
  and, when pacts leave them nobody at all to fight, with the neighbour they
  view worst. On **Hard** they're
  readier for war with you (see The scenario), so fewer will sign a pact with you.
  They keep two diplomats and
  send them to the factions they want something from. A diplomat that can
  reach an army of a faction they're at war with or mean to fight, led by a
  general who might take the gold, offers it a bribe if they can spare the price.
- **They sail** when landing beside the city they're after is at least 2 turns
  quicker than marching: a field army boards an empty fleet next to it (or
  waits for one up to 2 turns' sailing away), sails for the target's shore,
  lands beside it and lays siege the next turn. With no fleet to send, their
  port nearest the army builds a boat out of spare income.
- They attack when the odds are good (about 10% stronger, counting every army
  that would join in), march a field army up to a city they can't see into
  before storming it (a garrison never marches out just to look: scouts do
  that), retreat from stronger armies, gather armies that can reach
  each other into one, bring battered armies (under half strength) home to
  refill, and march on the enemy
  city that's cheapest to take. **They gang up on the leader:** the faction
  holding the most cities (6 or more, strictly the most), you included,
  has its cities count as half as hard to take. A faction campaigns against
  one more city for every 4 it holds, each army marching on the nearest.
  They besiege it and wait for it to surrender or for good odds to storm it once their siege works allow,
  and once they're camped outside a city they stick with it.
- **They defend their cities hard.** When one is besieged, they raise taxes,
  train a relief force suited to the besiegers (hiring mercenaries when the
  muster city can't train), and march every field
  army within 12 tiles to it, while the others carry on with their campaigns.
  The garrison sallies at even odds, attacks at poor odds once
  surrender is two turns away, and makes a **last stand** at any odds on its
  final turn of supplies.
- **Their generals don't die with a city that can't hold.** When an enemy army
  they can see within 6 tiles would take a city by storm (60% or better), a
  general in its garrison rides out to the nearest own city or field army he
  can reach that turn: one farther from that army, or a city that would hold
  with him inside. With nowhere to go, he stays.
- **A faction with 4 or more cities keeps a reserve** of 3 regiments in its
  most central city, on top of its garrison. When an enemy army within 6 tiles
  of one of its other cities would take it, and the reserve can reach it that
  turn and turn the odds, the reserve rides there.
- They keep 2 regiments in each city (3 in the capital, 1 in a city with no
  foreign city within 6 tiles), and garrison cities against nearby enemies (a city under 2,000 people
  trains only when it's empty or threatened, and an empty or threatened city
  that can't train hires mercenaries, and a damaged mercenary regiment is
  topped up where it stands), build walls near their
  borders, advance their cities, build farms, then a barracks, archery
  range and stables, then mines and ports, then a temple where a city would
  be under Content without its garrison, then a market once a city has a
  trade route, then walls and roads (roads come with the port where a city
  borders one of their own, since they carry trade there). They train
  the best tier of a unit they can afford to keep, and militia only where
  they have no unit building or in an emergency. Armies gather in the nearest
  city with a unit building and the people to train, counting a better building
  as a shorter march, and any city with 4 regiments to spare sends them out.
  Fewer spare regiments march to the muster city, however far, and a field
  army too small to launch regroups there rather than march on alone.
  With 2,000 gold and upkeep under 30% of its income, a faction also raises
  armies in other cities: one for every 2 it holds, those nearest its target.
  With gold to spare and upkeep a small part of their income, field regiments
  come before other buildings. Once a border city's
  buildings are seen to, they keep two scouts (one more per 5 cities) a few
  tiles from the city they're after (dismissing scouts when they can't pay
  their upkeep), and put one watchtower in its region, on the
  tile nearest the closest foreign city.
- When a city has the people for its next level, they save for its Forum or
  Senate, buying no other buildings, watchtowers or new scouts, and training
  no new regiments once they have 3 per city. Armies still march and fight,
  regiments still retrain, and a besieged city ends the saving.
- They raise taxes when in debt and lower them once recovered (and if upkeep
  still outruns income, disband their costliest regiment, spare ones first), and tax a
  city high once it's full (it can't grow anyway), but never so high that
  its order would fall into unrest: a city that would sink into unrest even
  on normal taxes gets low taxes. They keep enough soldiers in a city to
  hold it out of unrest, up to 4 regiments, and lower its taxes past that.
  When they
  take a city, they exterminate only when nearly out of gold, enslave it if enemy
  armies are near, and otherwise occupy.

## Roadmap

- [x] Phase 0: Project setup
- [x] Phase 1: The map
- [x] Phase 2: Game state and turn loop
- [x] Phase 3: Armies and movement
- [x] Phase 4: Cities and economy
- [x] Phase 5: Combat
- [x] Phase 6: AI
- [x] Phase 7: Game structure (last faction standing, key cities or a time
  limit chosen at the start, victory and defeat screens)
- [ ] Phase 8: Fog of war and polish (done: fog of war, battle preview, march
  orders, next-army hotkey; to do: animations, balance passes)
- [x] Phase 9: Save and load (an autosave, 3 slots, download and upload)

## Development

Working on the code? See `AGENTS.md` for the commands, architecture, testing
and the rules the code must keep, and `docs/DECISIONS.md` for why the game
works the way it does.
