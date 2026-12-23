# Decision: mercenaries by land

- **Status:** Proposed, wanted by the user (2026-12-23). Not implemented yet.
- **Decides:** whether each part of the map has its own mercenaries for hire, which, and
  whether that limits what an army can hire there.
- **Where it goes once agreed:** Armies and recruitment in `docs/DECISIONS.md` with the
  measured numbers; Mercenaries in `README.md`.

## Context

Every territory offers the same five mercenaries, whoever owns it: Hoplites, Mamertines,
Agrianians, Syrian archers and Tarentine horse. So where an army stands never matters to
what it can hire. Culture rosters now leave gaps (Rome trains no basic spearmen), and
mercenaries are how a faction fills one. If the land decided who is for hire, filling a
gap could mean marching somewhere, or holding on to a place.

## Baseline (current code, 6 seeds × 150 turns, open / garrisoned)

| Measure | Value |
|---|---|
| Regiments the AIs hire in a game, median (range) | 178 (17–314) / 140 (103–234) |
| Regiments they train, median | 652 / 649 |
| Hired by turn 50, median | 4.5 / 5 |
| What they hire | swordsmen 55%, cavalry 15%, skirmishers 13%, spearmen 11%, archers 5% |
| Hired units the hirer's culture can't train at basic | 33% |

- **Hiring is a late-game habit**, about one regiment for every four trained.
- **Swordsmen are most of it**, so where swordsmen are for hire matters most to the AI.

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| What the land changes | Names and figures only. Which units are for hire. Also their tier. | **Which units are for hire**, with their own names and figures. Names alone would change nothing in play; better tiers would let gold skip the buildings. |
| How many units each land offers | All five. Three. One or two. | **Three.** Enough that an army can usually hire something useful, few enough that lands differ. |
| What sets a city's land | Its first owner's culture. A tag on each city in the scenario. | **A tag in the scenario**, written beside its people and buildings. Culture would put Tarentum's horsemen and Corinth's hoplites on the wrong side of the line. |
| Does it change when the city falls | Follows the owner. Stays. | **Stays**: it's the land's people. This is the opposite of a roster, which follows the owner. |
| A name a roster already has | Another name. The same name. "Mercenary" in front. | **"Mercenary" in front** (the user's pick): Cretan archers and Balearic slingers are also Hellenistic elite archers and Punic advanced skirmishers. |
| Prices, upkeep, supply | As today. Tuned by land. | **As today**, always basic, at double price and upkeep. |

## Proposal (starting picks; the user is fine with the lands and units for now)

| Land | Cities | Spearmen | Swordsmen | Skirmishers | Archers | Cavalry |
|---|---|---|---|---|---|---|
| **Italy and Sicily** | 10 | Hoplites | Mamertines | — | — | Tarentine horse |
| **Iberia** | 5 | — | Celtiberians | Mercenary Balearic slingers | — | Iberian horse |
| **The north** (Gaul, Germania, Britain) | 12 | Gaesatae | Gallic swordsmen | — | — | Gallic horse |
| **Greece and Macedon** | 4 | Hoplites | — | Agrianians | Mercenary Cretan archers | — |
| **The Danube and the steppe** | 9 | — | — | Triballi | Steppe archers | Steppe riders |
| **The east** (Asia, Syria) | 9 | — | Galatians | — | Syrian archers | Cappadocian horse |
| **Africa and Egypt** | 8 | — | — | Moorish javelinmen | Nubian archers | Gaetulian horse |

- **Italy and Sicily:** Roma, Arretium, Ariminum, Capua, Tarentum, Croton, Messana,
  Syracusae, Lilybaeum, Carales
- **Iberia:** Corduba, Carthago Nova, Osca, Asturica, Numantia
- **The north:** Alesia, Lemonum, Mediolanum, Patavium, Narbo Martius, Batavodurum,
  Gutones, Marcomannia, Londinium, Eburacum, Deva, Samarobriva
- **Greece and Macedon:** Pella, Bylazora, Corinthus, Pergamum
- **The Danube and the steppe:** Tylis, Getae, Byzantion, Porolissum, Iazyges, Bastarnia,
  Tanais, Alania, Sarmatia
- **The east:** Antiochia, Seleucia, Damascus, Sardis, Tarsus, Sidon, Amaseia, Sinope,
  Trapezus
- **Africa and Egypt:** Carthago, Thapsus, Cirta, Tingis, Gaetulia, Alexandria, Memphis,
  Cyrene

What it would mean at home: Rome can still fill its missing spearmen in Italy. Carthage
can't hire swordsmen in Africa, but can in Iberia (Corduba). Thracian factions have no
basic swordsmen, and none for hire at home either.

## How it would be built

1. **`src/data/scenarios/`**: a `land` on each `ScenarioCity`; `City` keeps it, so
   `SAVE_VERSION` goes up.
2. **`src/data/cultures.ts`**: `MERCENARY_NAMES` becomes one table per land; a unit with no
   name there isn't for hire.
3. **`src/systems/mercenaries.ts`**: `canHire` refuses a unit the land doesn't offer. A
   regiment remembers the land it was hired in, for its name and figure, and is topped up
   anywhere, as today.
4. **AI** (`hireAction` in `ai/ai.ts`): its fallback, the cheapest unit, becomes the
   cheapest one the land offers.
5. **UI**: the Hire panel shows only the land's three.
6. **`src/render/unitKits.ts`**: a figure for each of the 20 names, five of them drawn already.
7. **Tests**: every city has a land; every land offers three units; `canHire` by land.

## How we'll know it works

8 seeds, 150 turns, open and garrisoned, against master:

| Metric | Target |
|---|---|
| What the AIs hire | swordsmen under 40% |
| Regiments hired | no more than about a third fewer |
| Mean cities held, by culture | within the spread between seeds |
| AI debt, invalid orders, stuck turns | none |

## Risks

- **It removes choices.** Where no land nearby offers what an army needs, it's worse off
  than today. That's the point, but it could feel like a rule in the way.
- **Relief of besieged cities.** The AI hires when a city can't train. In Africa, on the
  Danube and in Greece it could no longer get swordsmen that way.

## Open question

- Should top-ups need the land the regiment came from? I'd say no: one more thing to track.
