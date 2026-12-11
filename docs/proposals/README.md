# Proposals

Decision docs for ideas that would add depth to the game, each written before any code.
Each doc says what it decides, the choices to make (with a recommended pick), the current
numbers, the proposed rules, how it would be built, and how we'd measure it.

To apply one:

1. Agree its choices and numbers.
2. Implement it from the doc.
3. Move the outcome into `docs/DECISIONS.md` (the why and the measured numbers) and
   `README.md` (the rules).
4. Delete the doc and its row here. `docs/DECISIONS.md` and git history keep the record.

A rejected idea also becomes a line in `docs/DECISIONS.md` (so it isn't proposed again),
and its doc is deleted. This folder only holds open proposals.

| Proposal | Status | In short |
|---|---|---|
| [Culture traits](culture-traits.md) | Proposed | Each culture gets a unit edge, an economic edge and a drawback |
| [Diplomacy](diplomacy.md) | Built, except bribes (need generals' Loyalty) and tribute | Diplomats who bribe disloyal generals; tribute as an optional later step |
| [Sea battles](sea-battles.md) | Proposed (concept) | Fleets fight fleets; boats and their tier are the strength, and sunk boats drown part of the army aboard |
| [Balance round 2](balance-round-2.md) | Proposed | Cavalry charging shooters as a rule, stance picks that hold under small number changes, army guards over 4 seeds; one more retune |
| [Sieges and battle feel](sieges-and-battle-feel.md) | Proposed (playtest first) | Whether storming stays near-hopeless, longer battles, a general's fall at 25% or 40% |
| [Battles](battles.md) | Proposed | Frontage by terrain (the line each side fights with, the rest in reserve) on rough ground replaces the terrain defense bonuses, rewarding placement for attacker and defender; a sea-crossing penalty |
| [Region specialties](region-specialties.md) | Proposed | Resources on the land that make some cities worth more |
| [Late-game pressure](late-game-pressure.md) | Proposed | The AI turns on whoever is about to win, a fallen capital shakes its empire, strong factions go for key cities |
| [Senate missions](senate-missions.md) | Proposed | Short goals with a deadline and a reward, for the player only |
| [Generals as characters](generals-as-characters.md) | Step 1 built (stats); steps 2–5 proposed | Three stats (Command, Loyalty, Authority); good and bad traits from deeds; an event deck; rebellion and triumphs; aging; historical generals at the start |
| [AI spends its surplus](ai-surplus.md) | Proposed | Edge factions with no neighbour never go to war and hoard most of the AI's late gold; the nearest faction counts as their neighbour |
| [AI defence](ai-defence.md) | Proposed (measured again after diplomacy) | Why AI cities fall to storms (spread thin, broke, a quarter of attackers unseen since diplomacy); generals ride out of garrisons that can't hold; a reserve army that rides to threatened cities |
| [Ambushes](ambushes.md) | Proposed | Small armies waiting in a forest are hidden; the owner chooses whether to spring on an enemy who walks into them, who then fights unprepared. The AI moves only on what it sees |
| [Wonders](wonders.md) | Proposed | Each key city has a wonder from the start, giving its holder a bonus |
| [Difficulty](difficulty.md) | Proposed | Easy, Normal or Hard: the AI's city gold ×0.8, ×1 or ×1.25 |
