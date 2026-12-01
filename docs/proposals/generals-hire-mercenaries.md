# Decision: only generals hire mercenaries, out in the field

- **Status:** Proposed. Baseline measured, not prototyped.
- **Decides:** who can hire and top up mercenaries, and where.
- **Where it goes once agreed:** the Mercenaries entry in `docs/DECISIONS.md` (Armies and
  recruitment) and the Mercenaries section of `README.md`.
- **Related:** [Generals build watchtowers](generals-build-watchtowers.md) (the same idea:
  generals get jobs off the battlefield).

## Context

Mercenaries were meant for campaigns: "a campaign can be reinforced far from home." But
any army can hire, or an empty city of yours, and in practice the AI only hires to fill
city garrisons. Generals, meanwhile, do nothing except fight.

The proposal: **a general recruits the mercenaries, and he has to be out of the city to do
it.** Mercenaries become a general's tool for campaigns, not a way to buy an instant
garrison.

## Current numbers

8 games, seeds 1–4, 100 turns, without and with `--garrison`:

| | Without garrison | With garrison |
|---|---|---|
| AI hires a game | 14–31 | 31–50 |
| …made in a city | **100%** | **100%** |
| …with a general in the army | 1–6 (4–25%) | 4–11 (10–31%) |
| AI top-ups a game | 12–26 | 14–29 |
| …with a general in the army | 3–8 (21–38%) | 5–11 (31–38%) |
| AI factions with a general at turn 10 / 25 | 3–7 / 8–12 | 4–7 / 9–10 |
| AI factions still without one at turn 50 | about 5 of 13 | about 5 of 13 |
| Turn a faction gets its first general (median) | 10–14 | 10–12 |

(Two of the games without a garrison were won before turn 50.)

What this means:

- **Every AI hire today would be refused.** The AI hires only into a city's garrison, in an
  emergency that training can't meet (a relief force, or an empty or threatened city). That
  use goes away completely, and the AI's hiring has to be rewritten for the field.
- **Mercenaries come later in the game.** A faction starts with no general, gets its first
  around turn 10–14, and about a third of factions still have none at turn 50. Until then it
  can't hire at all.

## Choices

| # | Question | Options | Recommended |
|---|---|---|---|
| 1 | Who hires | **a)** An army with a general in it. **b)** Any army, but only one with a general can hire more than one regiment a turn. | **a)**, as asked. |
| 2 | Where | **a)** Any tile of a city's territory except the city itself, anyone's territory, as now. **b)** Only your own territory. | **a)**. Hiring in foreign land is what makes it a campaign tool. |
| 3 | Top-ups | **a)** Also need a general, out of the city. **b)** Any army can top up its mercenaries. | **a)**: one rule for buying mercenaries. Without a general they still fight, but can't be refilled. |
| 4 | Into an empty city | Dropped: there's no general there. | Dropped. |
| 5 | The AI's garrison emergencies | **a)** Training only, as when it has no gold to hire. **b)** A general in the field near the city hires, then marches in. | **a)** to start, with **b)** as the relief force's own choice if relief gets weaker. |

## Proposed rules

- **Hiring:** a regiment of mercenaries can be hired only into an army that has a general,
  standing on a land tile of a city's territory that isn't a city. Everything else stays:
  the territory's supply, the price, the room in the army, no hiring in debt, and the hire
  keeps pace with the army.
- **Topping up:** the same. An army without a general can't refill its mercenaries.
- **Refused, with a reason:** "Only a general can hire mercenaries." and "Step out of the
  city to hire."
- **AI:** it hires for a field army with a general when it's short of strength for its
  target or would otherwise fall back, keeping `AI.buildReserve`, as now. It tops up when a
  general's army has mercenary regiments at half strength or less. City emergencies are
  met by training only.

## How it would be built

- `systems/mercenaries.ts`: `canHire` and `canTopUp` add the two checks (`hasGeneral` from
  `systems/generals.ts`, and no city on the tile). `hire` loses the empty-city branch, so
  every hire joins an army.
- `ai/ai.ts`: `hireAction` moves from garrisons to field armies with a general; the relief
  and threatened-garrison paths call training only.
- UI: the hire buttons show on an army with a general out of a city, and show the reason
  otherwise.
- `README.md`: the Mercenaries section; DECISIONS: the line on hiring into an empty city
  goes.

## Tests

In `tests/mercenaries.test.ts`:

- **Change** "hires a basic regiment of any unit into an army in the field": the field army
  gets a general.
- **Change** "marches on with the army it joins; hired into an empty city, it waits a turn":
  the empty city half becomes a refusal.
- **Change** "needs an army there, or your own city; a besieged city can't hire": now
  "needs a general's army out of a city".
- **Add** "is refused to an army without a general, and to a general in a city".
- **Add** "tops up only for an army with a general, out of a city".
- The other tests (foreign territory, supply, merging, debt) get a general in their army
  and are otherwise unchanged.

```ts
const general: Regiment = {
  id: "regGeneral", unit: "bodyguard", tier: 1, soldiers: GENERALS.bodyguardSize,
  experience: 0, movementLeft: 0, pinned: false, general: { name: "Testus", traits: [] },
};
/** Rome's starting garrison, moved out into the field, with or without a general. */
function fieldArmy(s: GameState, withGeneral = true): { s: GameState; army: Army } {
  const garrison = armyAt(s, roma(s).tile)!;
  const regiments = [...garrison.regiments.slice(0, 1), ...(withGeneral ? [general] : [])];
  const army: Army = { ...garrison, tile: fieldTile(s), regiments };
  return { s: withArmy(s, army), army };
}

it("is refused to an army without a general, and to a general in a city", () => {
  const { s, army } = fieldArmy(withGold(newGame(), 5000), false);
  assert.match(reason(canHire(s, "rome", army.tile, "militia")), /Only a general/);
  const inCity = withArmy(s, { ...army, tile: roma(s).tile, regiments: [...army.regiments, general] });
  assert.match(reason(canHire(inCity, "rome", roma(s).tile, "militia")), /Step out of the city/);
});

it("tops up only for an army with a general, out of a city", () => {
  const hurt = (r: Regiment) => ({ ...r, id: "regMerc", mercenary: true as const, soldiers: 10 });
  const { s, army } = fieldArmy(withGold(newGame(), 5000), false);
  const without = withArmy(s, { ...army, regiments: army.regiments.map(hurt) });
  assert.match(reason(canTopUp(without, "rome", army.id)), /Only a general/);
  const withIt = withArmy(s, { ...army, regiments: [...army.regiments.map(hurt), general] });
  assert.equal(canTopUp(withIt, "rome", army.id).ok, true);
});
```

`tests/simulation.test.ts` already fails on any invalid AI hire, so it checks the AI's new
hiring every game.

## How we'd measure it

With `npm run compare -- --base master` (and `--garrison`), 8 seeds:

- AI hires a game: down, but not to zero once generals appear (target: half of today's or
  more, all in the field).
- Cities lost while their garrison is empty or threatened: no clear rise. Hiring was the
  emergency answer, so this is the knock-on to watch.
- AI soldiers, treasuries, cities taken and factions fallen: within the spread between
  seeds.

## Open questions for review

- Factions without a general (about a third at turn 50) can't hire at all. Is that the
  point, or should something else let them (a city's own Barracks, say)?
- Should top-ups really need a general too (choice 3)?
- Is losing the instant garrison fine, or should the AI's relief force be the exception
  that lets a general hire then march in (choice 5b)?
