# Decision: generals as characters — three stats, deeds, events, loyalty, age

- **Status:** Proposed. Not implemented yet. The player's picks (2026-12-10): three stats
  (Command, Loyalty, Authority); traits from deeds; an event deck; rebellion; aging and
  death; historical generals at the start. No retinue or
  followers: nothing extra to manage.
- **Step 1 built (2026-12-10):** the three stats, Fierce / Stubborn / Drillmaster folded into
  Command and Authority, and Scarred (rules in `README.md`, Generals; numbers in
  `docs/DECISIONS.md`, "Generals have three stats"). Steps 2–5 are still to agree and build.
- **Steps 2–3 built (2026-12-12):** traits from deeds (seven of the nine: Honoured and
  Resentful wait for step 5), age and death of old age, and historical generals at the start
  (the five here plus Ptolemy IV and Syphax; the start only, choice 2a), with two turns a
  year and family members coming of age to keep aging from thinning the generals. High Command doesn't
  protect a general yet: lifetimes are measured first. Rules in `README.md` (Generals);
  numbers in `docs/DECISIONS.md` ("Generals earn names; they age"). Steps 4–5 still to build.
- **Step 5 built (2026-12-12):** rebellion, triumphs (Honoured) and Resentful; no gifts of gold
  (the user's call). Numbers in `docs/DECISIONS.md` ("Generals' loyalty"). Step 4, the event
  deck, is still to build.
- **Builds on:** generals' two hit points (built: `docs/DECISIONS.md`, "Generals have two
  hit points").
- **Replaces:** the Generals and politics proposal (triumphs and ambition). Its triumph is
  kept as a way to raise Loyalty, and its ambition clock becomes low Loyalty.
- **Decides:** what a general is beyond his traits, how he changes over a game, and how a
  faction can lose one, or win one from the enemy.
- **Where it goes once agreed:** the Generals entries in `docs/DECISIONS.md`; the Generals
  paragraph of `README.md`.
- **Related:** Events (built, `systems/events.ts`), Rebels (built), [Diplomacy](diplomacy.md)
  (diplomats, who could bribe a disloyal general, are proposed there, split out for its
  review; nothing here depends on them),
  [Ambushes](ambushes.md).

## Context

The player wants more of a storyline, and generals who feel like characters. Today a
general is a name, up to six traits learned from hard wins, and a 5% chance of dying in
each battle (`data/generals.ts`, `systems/generals.ts`).

- **Generals die young.** A fallen general lived a median of 8 turns in the last
  measurement (`docs/DECISIONS.md`, Generals), and the median general ends with one trait.
  Most die with their army, routed or stormed. A story needs a general who lives long
  enough to have one: two hit points are built (lifetimes 7–8 → 9 turns).
  Lifetimes are watched in every step below.
- **Traits are all good.** A general only gets better, so nothing about him is a choice or
  a risk.
- **Events exist but don't involve generals.** Harvests and rebel armies only.

## The design

### 1. Three stats

Each general has three stats, from 0 to 10 (`GENERALS.statCap`):

| Stat | What it does | Today's traits it absorbs |
|---|---|---|
| **Command** | His side's melee blows and morale in battle, per point | Fierce, Stubborn |
| **Authority** | Order in the city where his army stands; experience his men earn | Drillmaster |
| **Loyalty** | Below `GENERALS.disloyalAt` he may rebel (and, with diplomats, be bribed) | — |

- The stats are what the player reads on his card: three numbers, with his traits listed
  under them showing what each adds or takes.
- **Besieger, Wary and Swift stay as traits with their own effects.** None of them fits a
  stat (siege works, ambush or warning, movement).
- **A new general** rolls a little of each (e.g. Command 1–3, Authority 1–3, Loyalty 5–8).
- **Calibration:** Command per point is set so the median general is worth what he's
  worth today (about 7 points of win chance), so the unit and stance tuning holds.

### 2. Traits from deeds

Traits are named changes to the stats, good and bad, earned from what he does. Each deed
is a trigger with a chance (seeded, like today's trait brackets):

| Deed | Trait (example) | Effect |
|---|---|---|
| Wins against the odds | *Renowned* | +1 Command, +1 Authority |
| Wins many battles | *Veteran* | +1 Command |
| Flees battles, again and again | *Timid* | −2 Command |
| Exterminates or enslaves a city | *Butcher* | +1 Command, −2 Authority |
| Occupies a city mercifully | *Just* | +1 Authority |
| Spends many turns idle in a city | *Idle* | −1 Command |
| Holds a triumph | *Honoured* | +2 Loyalty |
| Long away from home, winning | *Ambitious* | −2 Loyalty, +1 Authority |
| Passed over (a younger general gets the bigger army) | *Resentful* | −1 Loyalty |

- At most `GENERALS.maxTraits` traits (e.g. 5); a new one replaces the oldest of the same
  kind. A good and a bad trait can sit side by side: a *Renowned Butcher*.
- **The deeds the game already tracks are enough to start:** battle odds and results,
  routs, a captured city's fate, turns in a city, the capital.

### 3. The event deck

Events about generals, from a deck of cards, extending `systems/events.ts`:

- **A card** has a trigger (end of the owner's turn, after a battle, in a city), what it
  needs (traits, stats, age, where he is), its weight, and its effect: gain or lose a
  trait, a stat point, gold, or order.
- **Stories chain through traits,** not fixed trees: one card makes a general *Drunkard*,
  and another card needs *Drunkard*. Cards can be added without new rules.
- **Rolls are stateless and seeded** (`mix(seed, turn, …)`), as events are today.
- **One short line in the reports,** e.g. "Marcus Varro was seen drunk in Capua's
  forum: −1 Authority."
- Starting deck: 20–30 cards, each one line in `data/events.ts`.

### 4. Loyalty: rebellion and triumphs

**Rebellion.** At the end of his owner's turn, a general with Loyalty below `disloyalAt`
may rebel: his army goes over to the Rebels where it stands (and the city with it, if
it's in one of ours), by the same code as a revolt (`systems/rebels.ts`). The chance rises
with his Authority and with how far he is from the capital. His card warns when he's
disloyal.

**Raising Loyalty:**
- **A triumph** (from Generals and politics): his army ends its owner's turn in the
  capital after a win, with 2+ traits. +2 Loyalty, and +10 order in every city fading
  over 8 turns. Automatic; no new action.
- **Gold, given from his card:** a fixed price for +1 Loyalty, once every few turns.

**The AI** gives gold to its own disloyal generals and brings them home for triumphs.

**Bribing enemy generals** needs diplomats, which are proposed in
[Diplomacy](diplomacy.md) (Diplomats).

### 5. Aging and death

- Each turn is a year, so a general ages a year a turn. A new general is 25–40.
- **From `GENERALS.oldAge` (e.g. 55)** he may die of old age each turn, at a chance rising
  with age, and gains *Old* (−1 Command, +1 Authority).
- **Honest note:** with a median life of 8 turns, few generals live to old age today. This
  matters mostly for the historical generals and for the long-lived few.

### 6. Historical generals at the start

Where history names one in 218 BC, a faction starts with that man instead of a random
name, with set stats and traits. Others keep today's random start. Ages are to be checked.

| Faction | General | Example stats (C / A / L) |
|---|---|---|
| Carthage | Hannibal Barca (about 29) | 8 / 7 / 9 |
| Rome | Publius Cornelius Scipio, consul (about 50) | 5 / 6 / 9 |
| Macedon | Philip V, king (about 20) | 5 / 6 / 10 |
| Seleucids | Antiochus III, king (about 23) | 5 / 6 / 10 |
| Greeks | Aratus of Sicyon (about 53) | 3 / 7 / 8 |
| Others | today's random start | rolled |

A king is fully loyal: he is the faction. He can still die.

## Choices

1. **Event cards with choices (dilemmas)?**
   - **a) Not at first (recommended).** Cards just happen. Nothing blocks ending a turn,
     and the AI needs no rule to answer.
   - **b) Some cards offer two choices,** e.g. "Pay his debts (−50 gold) or let it go
     (−1 Loyalty)". The AI picks by a fixed preferred answer per card (as `settleAction`).
2. **Historical generals beyond the start** (e.g. the young Scipio and Fabius arriving
   later)?
   - **a) Not yet (recommended):** the start only.
   - **b) By event, at their historical date,** to the faction if it still lives.

## How it would be built, in steps

Each step is merged and measured on its own (`npm run compare -- --base master`, 8 seeds,
both modes), watching generals' lifetimes, how many generals are alive, battles, and the
AI's treasury. `SAVE_VERSION` is bumped where `General` changes.

1. **Stats.** `General` gains `command`, `authority`, `loyalty` and `born`. Fierce,
   Stubborn and Drillmaster fold into the stats; Command calibrated to today's worth. The
   general's card shows the three numbers. A wounded general
   gains *Scarred* (e.g. −1 Command, +1 Authority).
2. **Traits from deeds.** Good and bad traits as stat changes, from the triggers above.
3. **Aging, death and historical generals.**
4. **The event deck.**
5. **Loyalty:** rebellion, triumphs, gifts of gold.

## Open questions for review

- If lifetimes still come out short with two hit points (9 turns), should high Command also
  lower a general's chance to fall?
- How many disloyal generals should there be in a typical game, and how many rebellions: rare and dramatic (a few a game), or a steady pressure?
