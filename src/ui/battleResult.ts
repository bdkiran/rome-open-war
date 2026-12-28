import { getFaction, type BattleReport, type Faction, type FactionId, type Forces, type GameState } from "@/core/state.js";
import { STANCE_NAMES, VERDICT } from "@/data/combat.js";
import { formatNumber, formatYear } from "@/render/format.js";
import { escapeHtml } from "@/ui/html.js";
import { shield, versus } from "@/ui/versus.js";

export interface BattleResultElements {
  root: HTMLElement;
  title: HTMLElement;
  body: HTMLElement;
  close: HTMLButtonElement;
}

/**
 * Shows how a battle the player took part in turned out: who won and how
 * closely, what each side lost, and whether a city changed hands.
 */
export function showBattleResult(el: BattleResultElements, state: GameState, report: BattleReport, playerId: string): void {
  const attacker = getFaction(state, report.attacker);
  const defender = getFaction(state, report.defender);
  const playerAttacked = report.attacker === playerId;
  const playerWon = playerAttacked === report.attackerWon;

  el.root.dataset.outcome = playerWon ? "victory" : "defeat";
  el.title.textContent = `${verdict(report, playerWon)} ${report.place}, ${formatYear(report.turn)}`;
  el.title.title = `Turn ${report.turn}`;

  const enemy = escapeHtml((playerAttacked ? defender : attacker)?.name ?? "the enemy");
  const fled = report.loserFled;
  const headline = playerAttacked
    ? playerWon
      ? report.cityCaptured
        ? `Your troops broke the defenders and took ${escapeHtml(report.cityCaptured)}.`
        : fled
          ? `Your troops broke the army of ${enemy}, and it fled.`
          : `Your troops destroyed the army of ${enemy}: it had nowhere to flee.`
      : report.cityCaptured
        ? `Your attack was thrown back, and ${enemy} took ${escapeHtml(report.cityCaptured)}.`
        : fled
        ? `Your attack was thrown back, and your troops fled.`
        : `Your attack was thrown back, and with nowhere to flee your troops fought to the last.`
    : playerWon
      ? report.cityCaptured
        ? `${enemy} attacked, and your troops destroyed them and took ${escapeHtml(report.cityCaptured)}.`
        : fled
        ? `${enemy} attacked, and your troops held and drove them off.`
        : `${enemy} attacked, and your troops held and destroyed them.`
      : report.cityCaptured
        ? `${enemy} broke your defenders and took ${escapeHtml(report.cityCaptured)}.`
        : fled
          ? `${enemy} broke your army, and it fled.`
          : `${enemy} destroyed your army: it had nowhere to flee.`;

  const yours = playerAttacked ? report.attackerStance : report.defenderStance;
  const theirs = playerAttacked ? report.defenderStance : report.attackerStance;
  const attackSide = { faction: attacker, allies: report.attackerAllies, forces: report.attackerForces, losses: report.attackerLosses };
  const defendSide = { faction: defender, allies: report.defenderAllies, forces: report.defenderForces, losses: report.defenderLosses };
  const [you, they] = playerAttacked ? [attackSide, defendSide] : [defendSide, attackSide];
  el.body.innerHTML = `
    ${versus(outcome(state, you), outcome(state, they))}
    <p class="battle-headline" title="You fought ${STANCE_NAMES[yours]}; they fought ${STANCE_NAMES[theirs]}">${headline}</p>`;

  el.root.hidden = false;
  el.close.focus();
}

/** A side's name with its allies who fought, e.g. "Carthage and Numidia". */
function withAllies(state: GameState, name: string, allies: readonly string[] = []): string {
  const names = [name, ...allies.map((id) => getFaction(state, id)?.name ?? id)];
  return names.length <= 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

export function hideBattleResult(el: BattleResultElements): void {
  el.root.hidden = true;
}

/** One side of a battle that's been fought. */
interface FoughtSide {
  faction: Faction | undefined;
  allies: readonly FactionId[];
  forces: Forces;
  losses: number;
}

/** "Close victory", "Crushing defeat", or plain "Victory": by how much the winner paid for it (VERDICT). */
export function verdict(report: BattleReport, playerWon: boolean): string {
  const [forces, losses] = report.attackerWon ? [report.attackerForces, report.attackerLosses] : [report.defenderForces, report.defenderLosses];
  const share = losses / Math.max(1, soldiersIn(forces));
  const word = playerWon ? "victory" : "defeat";
  return share >= VERDICT.close ? `Close ${word}` : share < VERDICT.crushing ? `Crushing ${word}` : playerWon ? "Victory" : "Defeat";
}

function soldiersIn(forces: Forces): number {
  return Object.values(forces).reduce((sum, n) => sum + (n ?? 0), 0);
}

/** A side after the battle: its shield, its name, and how many of its men it lost. */
function outcome(state: GameState, side: FoughtSide): string {
  return `
    <section class="commander">
      ${shield(side.faction)}
      <h3>${escapeHtml(withAllies(state, side.faction?.name ?? "", side.allies))}</h3>
      <p class="commander-lost"><strong>${formatNumber(side.losses)}</strong> of ${formatNumber(soldiersIn(side.forces))} men lost</p>
    </section>`;
}
