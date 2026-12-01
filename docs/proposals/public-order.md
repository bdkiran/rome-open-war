# Decision: public order, reworked

- **Status:** Proposed. Not implemented yet.
- **Decides:** how public order is worked out, shown and acted on, so a player can read a
  city's mood at a glance and always sees a revolt coming.
- **Where it goes once agreed:** the Public order entry in `docs/DECISIONS.md` gets a
  "Reworked" line with the measured numbers, and the Public order section of `README.md`
  is rewritten.

## Context

Public order (#70) works, but it's hard to read:
- **Two numbers.** Each city has an order that drifts 10 points a turn toward a target.
  The panel shows the order, but every choice (taxes, garrison, capital) changes the
  target, which only the tooltip shows.
- **The garrison's worth is hidden maths.** "+4 per 1% of the people under arms" makes
  the same 3 regiments worth +23 in one city and +7 in another, and nothing says why.
- **Four bands, three of them with effects**, and a revolt line (under 10) that sits
  inside the Unrest band. A Restless city can stay Restless for ever. Nothing on screen
  says so, nor how close a revolt is.

## Agreed in review

- **Same weight in the game, made clear.** This is about legibility, not about making
  order harsher or softer.
- **One number, a percentage, worked out fresh each turn.** No target and no drifting:
  a city's order *is* the sum of its causes this turn. Change the taxes and the new
  percentage shows at once. Recovery after a conquest still takes time, because the
  conquest malus fades over 20 turns.
- **Two lines:** above one it's good, below the other it's bad, and the band in between
  does nothing. It's a warning.
- **The garrison still counts as a share of the people.** Shown plainly: "580 soldiers,
  5.8% of the people: +23".
- **Riots before revolts.** A city that stays bad riots, and a riot hurts: it kills
  people and garrison soldiers, and can kill a general. A city that keeps rioting revolts.
- **No bonus for Content.** Its reward is room: a calm city needs a smaller garrison or
  can bear higher taxes.
- **A riot doesn't stop the city's gold.** The owner keeps taxing it, at Unrest's ×0.5.

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| The two lines | 60% and 30%. 50% and 25%. | **Good from 60%, bad under 30%.** The base is 60, so a city with no trouble is Good. Distance and high taxes push a far city into the middle band, where nothing happens. |
| When the riot starts | The first turn a city ends below the line. **After one turn below it** (a turn's warning). | **After one turn below it.** The first end of turn under 30% marks it "Riot next turn". If it's still under 30% at the end of the next turn, it riots. If it's still under at the end of the turn after, it revolts. That gives two turns to act, and both are shown. |
| What a riot does | | **−5% people, −10% soldiers in each garrison regiment, and each general in the garrison has a 25% chance to fall.** Rolled from the game's RNG (`rngState`), like battles. A riot doesn't take the city. |
| What the bad band costs | Today's Unrest (gold ×0.5, no growth, no training). Less. | **Today's Unrest** for every city under 30%, whether or not it's rioting yet. |
| The middle band | | **No effect** (agreed). Today's Restless penalty (gold ×0.8, growth ×0.75) goes. |
| After a revolt the garrison puts down | Order back at 30 (today). The countdown starts over. A cowed city: +20 fading over 10 turns. | **A cowed city, +20 fading over 10 turns**, as one more line in the breakdown. With order instant, "back at 30" has nothing to set, and a bare restart would riot again two turns later. |
| A captured city | Starts at 30 (today). Its causes, from the turn it's taken. | **Its causes**, with the conquest malus (−30) among them. "Starts at 30" was there only for the drift. |
| Names of the bands | Content / Uneasy / Unrest. Good / Uneasy / Bad. | **Content (60%+), Uneasy (30–59%), Unrest (under 30%), Rioting.** |

## The proposal

**Order** is a percentage, 0–100, worked out each turn:

| Cause | Change | Today |
|---|---|---|
| Base | 60 | same |
| Taxes | Low +15, normal 0, high −20 | same |
| Capital | +10 | same |
| Conquered | −30 when taken, fading over 20 turns | same |
| Under siege | −15 | same |
| Distance from the capital | −1 per 2 tiles beyond 10, at most −20 | same |
| Garrison | +4 for each 1% of the people who are soldiers in the city | same |
| Revolt put down | +20, fading over 10 turns | new (today: order set to 30) |

Every cause and number is as today: what was the target is now the order itself.

| Order | Band | Effect |
|---|---|---|
| 60–100% | Content | None |
| 30–59% | Uneasy | None. A warning. |
| Under 30% | Unrest | Gold ×0.5, no growth, no training |

**Riots and revolts**, counted at the end of the owner's turn:

| End of turn under 30% | What happens | Shown as |
|---|---|---|
| 1st | Nothing yet | "Riot next turn" |
| 2nd in a row | **Riot:** −5% people, −10% soldiers in each garrison regiment, each general in the garrison 25% to fall | "Rioting · revolt next turn" |
| 3rd in a row | **Revolt**, as today: rebel militia (1 regiment per 2,000 people, 1–5) attack the garrison. If they win, the city goes to the Rebels. | |

Ending a turn at 30% or more resets the count. Each city keeps one number,
`unrestTurns`, the ends of turn in a row it's been under the line.

**Shown:**
- **City panel:** "Order 52% · Uneasy". The tooltip lists each cause with its points,
  adding up to the 52. The garrison line reads "580 soldiers, 5.8% of the people: +23".
- **Name plate:** yellow fist for Uneasy, red for Unrest, red with "Riot" while rioting.
- **Reports:** "Tarsus will riot next turn", "Tarsus is rioting: it revolts next turn",
  and the riot's losses.
- **The tax buttons and Make capital** say what they'd do to the order percentage, as
  they do now for the target.

## Baseline (current code, 8 seeds, 100 turns; `--garrison` in brackets)

| Measure | Value |
|---|---|
| AI city-turns Restless | 3% (3%) |
| AI city-turns in Unrest | 0% (0%) |
| Revolts | 0 (0) |
| AI garrison regiments, median | 3 |
| Median AI net income | 340 (426) |
| Cities not with their first owner | 35 (32) |
| Factions fallen | 4 (5) |
| Capitals moved by choice | 3 |

Expected change: very little in AI games. AI cities sit in Unrest 0% of the time, so
riots and revolts stay rare. The Restless penalty going gives the AI a sliver more gold
and growth in about 3% of city-turns. What changes is what the player sees.

## How it would be built

1. **`src/data/order.ts`:**
   - Bands become `{ content: 60, unrest: 30 }`.
   - `effects` keeps only Unrest.
   - New `riot: { people: 0.05, soldiers: 0.1, generalFalls: 0.25 }` and
     `cowed: { points: 20, fadeTurns: 10 }`.
   - Goes: `step`, `afterCapture`, `revoltBelow`, `afterRevolt`, and the Restless band.
2. **`src/core/state.ts`:**
   - `City.order` goes, worked out by `cityOrder(ctx, state, city)` instead.
   - New `City.unrestTurns: number`, and `City.cowedOn: number | null` for the cowed
     bonus.
   - Old saves don't matter yet (save/load is Phase 9).
3. **`src/systems/order.ts`:**
   - `orderTarget` becomes `cityOrder`: same parts, plus `cowed`.
   - `nextOrder` and `moveOrder` go.
   - `processOrder` counts `unrestTurns`, warns, riots (`riot(state, city)`, new) and
     revolts.
   - `revolt` sets `cowedOn` and resets `unrestTurns` instead of setting order to 30.
4. **Callers of `city.order`** (`systems/cities.ts` gold and growth,
   `systems/recruitment.ts` training, the AI, the UI) read `cityOrder` instead.
5. **AI** (`ai/ai.ts`): today it keeps cities out of Unrest by their target. It does the
   same with `cityOrder`, now the same number. Tax choice and `soldiersForOrder` are
   unchanged.
6. **UI:** `ui/infoPanel.ts` (order line, tooltip, garrison line), `render/cityPlate.ts`
   (fist colours, Riot), and the reports.
7. **Tests:**
   - `tests/order.test.ts` is rewritten. Order equals the sum of its causes. The count
     goes 1 (warned), 2 (riot: people and soldiers lost, a general can fall) and 3
     (revolt), and resets at 30% or more. A put-down revolt gives the cowed bonus.
   - `tests/invariants.ts`: `unrestTurns` is 0–2 in a city at or above the line.
8. **Docs:**
   - `README.md` Public order section rewritten.
   - `docs/DECISIONS.md` line.
   - `docs/proposals/events.md`: harvests then simply add to order (a fading line), with
     nothing about `processOrder`'s timing.

## Consequences and risks

- **A garrison marching out drops order at once.** With no drift, emptying a city can tip
  it into Unrest the same turn. That's honest, and the riot count still gives two turns
  before a revolt.
- **The AI loses the drift's cushion.** Today order lags, so a brief dip did nothing. Now a
  siege (−15) shows at once. The AI's garrison and tax rules aim at the same number, so it
  should cope. Watch Unrest turns and revolts.
- **Generals dying in riots** is new, but riots are rare in AI games.
- **The events proposal changes** a little (see above).

## How we'll know it works

- `npm run build` clean, `npm test` passes, new invariants hold.
- `npm run compare -- --base master --seeds 8`, with and without `--garrison`.
  **Targets:**
  - AI city-turns in Unrest under 2%.
  - Riots and revolts a handful a game at most.
  - Median AI income within ±5%.
  - Cities taken and factions fallen within ±15%.
- `npm run levers`: conquest choices still balanced (`tests/balance.test.ts`).
- Browser check: a conquered city shows its order percentage, and the tooltip adds up. Put
  high taxes on a far city with no garrison: "Riot next turn", then a riot with its
  losses, then a revolt.
