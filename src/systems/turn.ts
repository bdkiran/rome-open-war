import type { GameContext } from "@/core/context.js";
import { currentFaction, type FactionId, type GameState } from "@/core/state.js";
import { continueTravels } from "@/systems/travel.js";
import { continueMarches, payUpkeep, refreshMovement } from "@/systems/armies.js";
import { progressConstruction } from "@/systems/buildings.js";
import { replenishBodyguards, turnDeeds } from "@/systems/generals.js";
import { holdTriumphs, rebellions } from "@/systems/loyalty.js";
import { drawCards } from "@/systems/generalEvents.js";
import { refillMercenaries } from "@/systems/mercenaries.js";
import { processRecruitment } from "@/systems/recruitment.js";
import { processCities } from "@/systems/cities.js";
import { processSieges } from "@/systems/siege.js";
import { processOrder } from "@/systems/order.js";
import { processEvents, rebelTurn } from "@/systems/events.js";
import { raiseRebelMilitia } from "@/systems/rebels.js";
import { trackVictory } from "@/systems/victory.js";
import { recordHistory } from "@/systems/chronicle.js";
import { lapseOffers } from "@/systems/diplomacy.js";
import { driftOpinions } from "@/systems/opinions.js";

/**
 * Ends the current faction's turn: runs its end-of-turn processing, then
 * passes play to the next living faction. When play wraps back to the first
 * faction, the turn number goes up, every territory's mercenaries
 * refill a little, rebel cities may raise militia, the Rebels turn is
 * played (systems/events.ts): rebel armies march and fight, and a new one
 * may rise. Then each faction's cities and soldiers are recorded for the
 * chronicle.
 */
export function endTurn(ctx: GameContext, state: GameState): GameState {
  const finished = endFactionTurn(ctx, state, currentFaction(state).id);

  const count = finished.factions.length;
  let index = finished.currentFactionIndex;
  let turn = finished.turn;
  for (let step = 0; step < count; step++) {
    index = (index + 1) % count;
    if (index === 0) turn += 1;
    if (finished.factions[index].alive) break;
  }

  // A new round: mercenaries refill, rebel cities raise militia, the Rebels take their turn,
  // and the chronicle takes its snapshot.
  const rounded: GameState =
    turn > finished.turn ? driftOpinions(recordHistory(rebelTurn(ctx, raiseRebelMilitia({ ...refillMercenaries(finished), turn })))) : finished;
  const next: GameState = { ...rounded, currentFactionIndex: index, turn };
  return startFactionTurn(ctx, next, next.factions[index].id);
}

/**
 * Runs as a faction ends its turn: its marching armies and travelling agents move, and its cities pay income, grow, build and recruit,
 * its sieges tighten (or lift, if it has walked away), its cities may have a
 * good or poor harvest, cities in Unrest
 * riot or revolt, its generals may hold a triumph or rebel, its army is paid, and
 * its hold on the key cities is counted, and the offers made to it lapse.
 * Doing it here gives every faction exactly one tick per round, whatever its
 * turn order.
 */
function endFactionTurn(ctx: GameContext, state: GameState, factionId: FactionId): GameState {
  // Marching armies take their step first, with whatever movement they have left.
  let next = continueMarches(ctx, state, factionId);
  next = continueTravels(ctx, next, factionId);
  next = processCities(ctx, next, factionId);
  next = progressConstruction(next, factionId);
  next = processRecruitment(ctx, next, factionId);
  next = processSieges(ctx, next, factionId);
  next = processEvents(ctx, next, factionId);
  // Generals may draw an event card: its order counts this turn, and a card that costs Loyalty can lead to a rebellion below.
  next = drawCards(ctx, next, factionId);
  next = processOrder(ctx, next, factionId);
  // Generals in the capital may hold a triumph; then the disloyal may rebel.
  next = rebellions(ctx, holdTriumphs(next, factionId), factionId);
  // Offers made to it lapse unanswered: nothing ever holds up a turn.
  return lapseOffers(trackVictory(payUpkeep(next, factionId), factionId), factionId);
}

/**
 * Runs at the start of each faction's turn: its armies get their movement
 * back, its generals' bodyguards some riders, and its generals a year older
 * (idle or away for longer, perhaps Old, perhaps dead of it).
 */
function startFactionTurn(_ctx: GameContext, state: GameState, factionId: FactionId): GameState {
  return turnDeeds(replenishBodyguards(refreshMovement(state, factionId), factionId), factionId);
}
