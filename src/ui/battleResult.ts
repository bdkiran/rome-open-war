import { cityAt, getFaction, type BattleEvent, type BattleReport, type Forces, type GameState } from "@/core/state.js";
import { STANCE_NAMES } from "@/data/combat.js";
import { ALL_UNITS, UNITS } from "@/data/units.js";
import { formatNumber, formatYear } from "@/render/format.js";
import { escapeHtml } from "@/ui/html.js";

export interface BattleResultElements {
  root: HTMLElement;
  title: HTMLElement;
  body: HTMLElement;
  close: HTMLButtonElement;
}

/**
 * Shows how a battle the player took part in turned out: who won, both sides'
 * forces, what each lost, whether a city changed hands, and how it went
 * (units breaking, generals falling).
 */
export function showBattleResult(el: BattleResultElements, state: GameState, report: BattleReport, playerId: string): void {
  const attacker = getFaction(state, report.attacker);
  const defender = getFaction(state, report.defender);
  const playerAttacked = report.attacker === playerId;
  const playerWon = playerAttacked === report.attackerWon;

  el.root.dataset.outcome = playerWon ? "victory" : "defeat";
  el.title.textContent = `${playerWon ? "Victory" : "Defeat"} ${report.place}, ${formatYear(report.turn)}`;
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

  // Only a battle for a city has walls in it: a sally or a field battle is fought on open land.
  const source = cityAt(state, report.tile) ? "the city, its walls and terrain" : "terrain";
  const bonus = report.defenseBonus > 0 ? `Defending with +${Math.round(report.defenseBonus * 100)}% from ${source}` : "";

  const yours = playerAttacked ? report.attackerStance : report.defenderStance;
  const theirs = playerAttacked ? report.defenderStance : report.attackerStance;
  el.body.innerHTML = `
    <p class="battle-headline">${headline} ${report.rounds === 1 ? "One round" : `${report.rounds} rounds`} of fighting.</p>
    <p class="battle-stances">You fought ${STANCE_NAMES[yours]}; they fought ${STANCE_NAMES[theirs]}.</p>
    <div class="sides">
      ${side(playerAttacked ? "Your forces" : "The attackers", withAllies(state, attacker?.name ?? "", report.attackerAllies), attacker?.color ?? "#000",
        report.attackerForces, report.attackerLosses, report.attackerWon,
        report.attackingArmies > 1 ? `${report.attackingArmies} armies attacking together` : "")}
      ${side(playerAttacked ? "The defenders" : "Your forces", withAllies(state, defender?.name ?? "", report.defenderAllies), defender?.color ?? "#000",
        report.defenderForces, report.defenderLosses, !report.attackerWon,
        [report.defendingArmies > 1 ? `${report.defendingArmies} armies defending together` : "", bonus].filter(Boolean).join(". "))}
    </div>
    ${howItWent(report.events, playerAttacked ? "attacker" : "defender")}`;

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

function side(heading: string, name: string, color: string, forces: Forces, losses: number, won: boolean, note: string): string {
  const total = Object.values(forces).reduce((sum, n) => sum + (n ?? 0), 0);
  const rows = ALL_UNITS.filter((u) => forces[u]).map((u) => `<dt>${UNITS[u].name}</dt><dd>${formatNumber(forces[u]!)}</dd>`).join("");
  return `
    <section class="side ${won ? "side-won" : "side-lost"}">
      <h3>${heading}</h3>
      <p class="owner"><span class="swatch" style="background:${color}"></span>${escapeHtml(name)}</p>
      <dl>
        ${rows}
        <dt class="total">Fought</dt><dd class="total">${formatNumber(total)}</dd>
        <dt>Lost</dt><dd class="loss">${formatNumber(losses)}</dd>
        <dt>Survived</dt><dd>${formatNumber(total - losses)}</dd>
      </dl>
      <p class="side-verdict">${won ? "Won the field" : total - losses > 0 ? "Fled" : "Destroyed"}</p>
      ${note ? `<p class="side-note">${escapeHtml(note)}</p>` : ""}
    </section>`;
}

/**
 * The battle's moments, round by round, from the player's side: "Round 3:
 * their militia broke." Nothing if no unit broke and no general fell (the
 * battle ran its rounds out, or a side was gone at once).
 */
function howItWent(events: readonly BattleEvent[], playerSide: BattleEvent["side"]): string {
  if (events.length === 0) return "";
  const lines = events.map((e) => {
    const whose = e.side === playerSide ? "your" : "their";
    const unit = e.unit === "bodyguard" ? "general's bodyguard" : UNITS[e.unit].name.toLowerCase();
    const text =
      e.what === "fell"
        ? `${whose === "your" ? "Your" : "Their"} general${e.general ? ` ${escapeHtml(e.general)}` : ""} fell, and his side was shaken.`
        : e.what === "wounded"
          ? `${whose === "your" ? "Your" : "Their"} general${e.general ? ` ${escapeHtml(e.general)}` : ""} was wounded and carried off the field, and his side was shaken.`
        : e.what === "cut down"
          ? `${capital(whose)} ${unit} were cut down to the last man.`
          : e.what === "shaken"
            ? `${capital(whose)} ${unit}, shaken, broke early.`
            : `${capital(whose)} ${unit} broke.`;
    return `<li class="${e.side === playerSide ? "event-yours" : "event-theirs"}"><span class="event-round">Round ${e.round}</span> ${text}</li>`;
  });
  return `<section class="battle-events"><h3>How it went</h3><ol>${lines.join("")}</ol></section>`;
}

function capital(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}
