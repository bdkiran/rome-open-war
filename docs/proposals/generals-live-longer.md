# Decision: generals live longer — two hit points, no outriding the pursuit

- **Status:** Proposed. Not implemented yet. The player's call (2026-12-10): generals die
  too easily in battle to become characters, and lone bodyguards escaping every rout are
  annoying to chase.
- **Decides:** how a general dies: two hit points in battle, and a beaten bodyguard that
  loses riders in the rout like any regiment.
- **Where it goes once agreed:** the Generals entries in `docs/DECISIONS.md` (it reverses
  "A bodyguard outrides the pursuit"), and the Generals paragraph of `README.md`.
- **Related:** [Generals as characters](generals-as-characters.md), which builds on it
  (a wound gives a *Scarred* trait there).

## Context

- A fallen general lived a median of 8 turns in the last measurement, and the median
  general ends with one trait (`docs/DECISIONS.md`, Generals). Most die with their army.
- Each round on the line he falls at `GENERALS.fallPerRound` 0.0098, about 5% a battle;
  his fall shakes his side by `deathShock` 0.25 and decides about 2.5% of battles.
- A beaten bodyguard loses no riders in the rout (`bodyguardRoutShare` 0), so lone
  bodyguards survive 9 times in 10 when attacked and are chased again and again.

## Proposal

| Rule | Today | Proposed |
|---|---|---|
| A general struck down in battle (the per-round roll, `GENERALS.fallPerRound`) | dies, his bodyguard with him | **Two hit points** (`GENERALS.hitPoints` 2): the first time he's **wounded**, the second time he dies |
| Chance to be struck down each round on the line | 0.0098 (about 5% a battle) | **unchanged: 0.0098** (chosen 2026-12-10, see below) |
| A fleeing bodyguard's share of the rout's losses (`GENERALS.bodyguardRoutShare`) | 0: it outrides the pursuit and loses no riders | **1: it loses riders like any regiment** |

**Wounded.** He's carried off the field: his bodyguard leaves the battle with him, keeps
its riders, and his side is shaken by `deathShock` as when a general falls today. His card
marks him *Wounded*, and the report says so: "Hannibal Barca was wounded at
Trebia." The next time he's struck down, he dies. **A wound doesn't heal:** it's
part of his story, and the player sees it on his card.

**A bodyguard wiped out still means death,** wounded or not (his army destroyed, stormed,
or caught in the rout): no general reappears somewhere else, which the player found
confusing before.

- **Outriding the pursuit goes.** It kept a beaten general alive, but left lone
  bodyguards on the map to be chased again and again, which the player found annoying.
  Withdrawing and the home refill (6 riders a turn in his own territory) stay.
- **Together:** fewer generals die in battle, but a beaten one is caught more often. When a
  share of 1 was tried before, lifetimes fell to 6–8 turns, with the 5% fall chance. The
  measurement checks the changes together come out longer than today's 8.

## Decided: the chance to be struck down stays at 5%

The player chose (a) on 2026-12-10.

- **a) Keep 5% a battle (chosen).** Being struck down still shakes battles as often
  as today (it decides about 2.5% of them), but kills only on the second time: battle
  deaths fall to a fraction, and most generals will carry a scar.
- **b) Halve it to 2.5%** (not taken). With two hit points as well, a general almost
  never dies in battle; nearly all deaths would come from wiped-out bodyguards. Battles
  are decided by a general's fall half as often.

## How it would be built

- `General` gains `wounds` (a number, 0 to start); `SAVE_VERSION` bumped.
- `resolveBattle`: a general struck down with hit points to spare leaves the line with his
  bodyguard, riders kept (out of the battle, not fallen); one on his last falls as today.
  The battle's account says "wounded" or "fell".
- `systems/generals.ts`: the wound is marked after the battle and reported; his card shows
  it.
- `data/generals.ts`: `hitPoints` 2 and `bodyguardRoutShare` 1; `fallPerRound` unchanged.
- Tests: a first strike wounds and the second kills; a wounded general's bodyguard keeps
  its riders; a beaten bodyguard loses riders in the rout.

## How we'd measure it

`npm run compare -- --base master` (and `--garrison`), 8 seeds × 100 turns: a fallen
general's lifetime (today 8 / 8), generals alive at the end, generals wounded and killed
per battle, how often a general being struck down changes the winner, and battles against
lone bodyguards. The aim is longer lives than today; if they come out shorter (more caught
in routs than saved by the second hit point), we look again before merging.
