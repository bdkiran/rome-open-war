# Decision: sea battles

- **Status:** Proposed, as a concept only. Not measured or prototyped. It builds on
  boats (built: see `docs/DECISIONS.md`, Armies and recruitment), which had to ship first. Numbers here are placeholders to tune when
  it's written up in full.
- **Decides:** how fleets fight, what the number of boats and their tier do, and what
  happens to the army aboard a fleet that loses.
- **Where it goes once agreed:** a Sea battles entry in `docs/DECISIONS.md` (Combat), and
  the Battles section of `README.md`.
- **Related:** Boats (`README.md`; fleets, tiers, the army aboard), [Diplomacy](diplomacy.md)
  (who's at war at sea, as on land).

## Context

In the boats proposal a fleet is 1 to 10 boats, and it carries one army at most. A single
boat is enough to carry the army, so extra boats do nothing there. Their job is here:
**a fleet's boats are its strength at sea.** One boat sails an army across cheaply; a
fleet of ten protects it.

## The concept

- **Fleets fight fleets.** A fleet with movement left attacks an enemy fleet next to it,
  as an army attacks an army. Only factions at war fight; attacking a fleet at peace
  starts a war, as on land (diplomacy proposal).
- **Boats are the soldiers.** Each boat has a strength set by its tier, using the same
  multipliers as regiments (`TIERS`: ×1, ×1.3, ×1.6). More boats and better boats win.
- **The army aboard fights a little.** Regiments aboard add part of their strength
  (boarding fights on deck), so a full army aboard isn't helpless, but boats decide it.
- **Losses are boats sunk.** The loser loses boats, the winner fewer. A beaten fleet that
  keeps boats falls back one sea tile, as a beaten army flees.
- **Sunk boats drown soldiers.** The army aboard loses the same share of its soldiers as
  its fleet loses boats. If the whole fleet is sunk, the army is lost. That's what makes an
  escort worth paying for.
- **Nothing fights from the shore.** Armies can't attack fleets, and fleets can't attack
  armies or cities. Both have to land first.

## Choices

| # | Question | Options | Recommended |
|---|---|---|---|
| 1 | How it's fought | **a)** The land battle rounds (`resolveBattle`) with boats as a unit, so the dice, rounds and odds preview come for free. **b)** A separate, simpler sea rule. | **a)**: one battle engine, and `estimateBattle` gives the AI and the battle panel the odds. |
| 2 | The army aboard | **a)** Adds a share of its strength (placeholder: a quarter). **b)** Doesn't fight. | **a)**: carrying an army should count for something. |
| 3 | Drowning | **a)** The army loses the fleet's share of boats sunk. **b)** It's lost only if every boat sinks. | **a)**: escorts matter in every fight, not only the last one. |
| 4 | Kinds of boat | **a)** One boat unit at three tiers, as in the boats proposal. **b)** Transports and warships as separate units. | **a)** to start. Warships could come later if fleets need a role split. |
| 5 | Blockades | In this proposal, or their own. | **Their own.** A blockade needs sea battles to break it, so it comes after (see Boats, *Later*). |

## What it would touch

- `systems/combat.ts`: a sea battlefield (no terrain bonus, no charge), boats as troops,
  drowning applied to the army aboard.
- An `attackFleet` action, and the battle panel and battle report with boat figures.
- AI: attacks an enemy fleet carrying an army when its odds are good, and sends more than
  one boat when it sails near enemy fleets.
- `tools/compare.ts` rows: sea battles, boats sunk, armies drowned.

## How we'd measure it

When written up in full: sea battles happen in most games but don't decide them; armies
drowned stay a small share of armies sailing; boats per fleet grow beyond one in AI fleets
that sail near enemies (otherwise extra boats still have no job).

## Open questions for review

- A quarter of the army's strength aboard: more, less, or none?
- Should a beaten fleet always fall back, or can it be wiped out like a cornered army?
- Warships as their own unit eventually, or only boat tiers?
