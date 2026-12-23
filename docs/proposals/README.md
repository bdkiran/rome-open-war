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

The user's order of work (2026-12-23): recruitment pools, then culture rosters, then
campaign goals. Ambushes, missions, a leader and heir and gold sinks are wanted but not
a priority.

| Proposal | Status | In short |
|---|---|---|
| [Recruitment pools](recruitment-pools.md) | Proposed, **next** | Each unit in a city has a stock of men ready to train (2 regiments, one more every 6 turns), so no unit can be trained without end; people still leave the city when a regiment is trained |
| [Culture rosters](culture-rosters.md) | Proposed, after pools | The same six units for everyone under each culture's own names and looks; each culture has plenty of two and few of two. Replaces culture traits |
| [Campaign goals](campaign-goals.md) | Proposed | A short campaign won when your rivals have fallen and you hold 12 cities; a long one at 20 cities and 4 key cities; conquest stays |
| [Diplomacy](diplomacy.md) | Built, except tribute | Tribute as an optional later step |
| [Sea battles](sea-battles.md) | Proposed (concept) | Fleets fight fleets; boats and their tier are the strength, and sunk boats drown part of the army aboard |
| [Sieges and battle feel](sieges-and-battle-feel.md) | Proposed (playtest first) | Whether storming stays near-hopeless, longer battles, a general's fall at 25% or 40% |
| [Battles](battles.md) | Proposed | Frontage by terrain (the line each side fights with, the rest in reserve) on rough ground replaces the terrain defense bonuses, rewarding placement for attacker and defender; a sea-crossing penalty |
| [Region specialties](region-specialties.md) | Proposed | Resources on the land that make some cities worth more |
| [Senate missions](senate-missions.md) | Proposed, wanted, not a priority | Short goals with a deadline and a reward, for the player only |
| [Ambushes](ambushes.md) | Proposed, wanted, not a priority | Small armies waiting in a forest are hidden; the owner chooses whether to spring on an enemy who walks into them, who then fights unprepared. The AI moves only on what it sees |
| [A leader and his heir](leader-and-heir.md) | Proposed (concept), wanted, not a priority | One general leads the faction: his Authority steadies the others' Loyalty, and his death shakes it |
| [More to spend gold on](gold-sinks.md) | Proposed (concept), wanted, not a priority | Games for order, repairs after riots and storms, a smith, gold in a treaty |
| [Wonders](wonders.md) | Proposed | Each key city has a wonder from the start, giving its holder a bonus |
| [Difficulty](difficulty.md) | Proposed | Easy, Normal or Hard: the AI's city gold ×0.8, ×1 or ×1.25 |
