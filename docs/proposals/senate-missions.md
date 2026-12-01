# Decision: Senate missions

- **Status:** Proposed. Not implemented yet.
- **Decides:** whether the player gets short goals with a deadline and a reward, which
  kinds, how often, and what they pay.
- **Where it goes once agreed:** an entry under Game structure in `docs/DECISIONS.md`
  with the measured numbers, and a Missions section in `README.md`.
- **Related:** [Play any faction](play-any-faction.md) (who gives missions to a faction
  that isn't Rome).

## Context

The game sets one long goal (key cities or conquest) and leaves the rest to the player.
After the opening there's little to steer by from turn to turn. A mission now and then
gives the middle game a direction and a small reward, and suits a Republic run by its
Senate. Missions only reward what the player does anyway (taking cities, growing them,
winning battles), so they push the player one way or another without new rules.

## Choices to make

| Question | Options | Recommended |
|---|---|---|
| Who gets missions | The player only. Every faction. | **The player only.** It's guidance, not a rule of the world. The AI wouldn't chase missions, so giving them to the AI would only hand out random gold. |
| Penalty for failing | None. A small order malus. | **None.** A missed mission simply lapses. A penalty turns a nudge into a chore. |
| How many at once | One. Up to three to choose from. | **One at a time.** The next comes 5 turns after the last one ends. |
| Reward | Gold. Order. Both. | **Gold, sized to the task**, and for the bigger ones also +10 order in every city for 5 turns (a fading cause, "Senate pleased"). |
| Who gives them to other factions | The Senate for everyone. A name per culture. | **A name per culture**: Senate (Roman), Council (Punic), King (Hellenistic), Elders (Celtic and Thracian). Only matters once [Play any faction](play-any-faction.md) is built. |

## Proposal

From turn 5. Each mission is drawn from the seeded RNG among those that make sense now
(a mission to take a city needs one within reach).

| Mission | Example | Deadline | Reward |
|---|---|---|---|
| **Take a city** | "Take Messana." The nearest enemy city on our landmass. | 12 turns | 15 gold per 1,000 of its people at the start, at least 150; +10 order |
| **Raise a city** | "Raise Capua to level 2." A city that has the people for it. | 10 turns | Half the government's cost back |
| **Win a battle** | "Defeat an army of at least 4 regiments." | 10 turns | 150 gold |
| **Build** | "Build a Market in Arretium." | 8 turns | The building's cost back |
| **Hold the line** | "Lift the siege of Ariminum." Only while one of our cities is besieged. | Until it falls | 200 gold; +10 order |

The mission shows as one line under the turn panel ("Senate: take Messana · 7 turns"),
with the reward in its tooltip. Success and lapse each make a report.

## How it would be built

- `core/state.ts`: `mission: { kind, target, deadline, reward } | null` on the faction.
- `systems/missions.ts`: draw, check at the end of the player's turn, pay. Called from
  `endTurn`, so it goes through `applyAction`. Numbers in `src/data/missions.ts`.
- The AI ignores missions; AI factions never get one.

## How we'd measure it

Balance is about how much gold the missions hand out. Count it in browser play over
50 turns: a mission every 10–15 turns at about 150–300 gold each is roughly 1–2 turns of
Rome's mid-game income spread over 50 turns. Small enough not to matter for balance,
big enough to be worth going for.
