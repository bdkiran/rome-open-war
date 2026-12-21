import { applyAction, type Action, type ActionResult } from "@/core/actions.js";
import type { GameContext } from "@/core/context.js";
import type { GameState } from "@/core/state.js";

/**
 * applyAction, with any attack it pauses for the defender's answer fought out
 * at once: for tests of what a battle does, written before an army that's
 * attacked could withdraw.
 */
export function applyFighting(ctx: GameContext, state: GameState, factionId: string, action: Action): ActionResult {
  const result = applyAction(ctx, state, factionId, action);
  if (!result.ok || !result.state.pendingAttack) return result;
  const pending = result.state.pendingAttack;
  const answered = pending.defenderStance ? result : applyAction(ctx, result.state, pending.defender, { type: "answerAttack", choice: "fight" });
  if (!answered.ok || !answered.state.pendingAttack) return answered;
  return applyAction(ctx, answered.state, pending.attacker, { type: "pressAttack", stance: "steady" });
}
