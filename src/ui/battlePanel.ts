import { getFaction, type Faction, type GameState, type Regiment } from "@/core/state.js";
import { COMBAT } from "@/data/combat.js";
import { ALL_UNITS, UNITS } from "@/data/units.js";
import { generalLine } from "@/ui/generalCard.js";
import { formatNumber } from "@/render/format.js";
import type { BattlePreview } from "@/systems/combat.js";
import { escapeHtml } from "@/ui/html.js";

export interface BattlePanelElements {
  root: HTMLElement;
  title: HTMLElement;
  body: HTMLElement;
  fight: HTMLButtonElement;
}

/** Fills in and shows the battle panel for a proposed attack: the odds, both sides, Fight or Withdraw. */
export function showBattlePanel(
  el: BattlePanelElements,
  state: GameState,
  preview: BattlePreview,
  options: { marchesFirst: boolean },
): void {
  const attacker = getFaction(state, ownerOfAttack(state, preview));
  const defender = getFaction(state, preview.defender.owner);
  const chance = Math.round(preview.winChance * 100);
  const verdict = chance >= 65 ? "good" : chance >= 35 ? "even" : "poor";

  el.title.textContent = preview.cityAtStake ? `Storming ${preview.cityAtStake}` : `Battle ${preview.place}`;

  const yourNotes = [
    preview.armies > 1 ? `${preview.armies} armies attacking together` : "",
    options.marchesFirst ? "Marches up to them first" : "",
  ].filter(Boolean);
  const theirNotes = [
    preview.defendingArmies > 1 ? `${preview.defendingArmies} armies defending together` : "",
    preview.terrainBonus > 0 ? `Terrain +${Math.round(preview.terrainBonus * 100)}%` : "",
    preview.cityBonus > 0 ? `City walls +${Math.round(preview.cityBonus * 100)}%` : "",
  ].filter(Boolean);

  const theirs = regimentTotal(preview.defenders);
  const outcome = preview.cityAtStake
    ? `take ${escapeHtml(preview.cityAtStake)}`
    : preview.defendersCanFlee
      ? `they flee, losing about ${formatNumber(preview.defenderLossesIfBeaten)} of ${formatNumber(theirs)}`
      : "destroy their army: they can't flee";
  const win = `If you win, you'll likely lose about ${formatNumber(preview.lossesIfWin)} soldiers and ${outcome}.`;
  const lose = preview.attackersCanFlee
    ? `If you lose, your army flees, losing about ${formatNumber(preview.lossesIfBeaten)} of ${formatNumber(regimentTotal(preview.attackers))}; they lose about ${formatNumber(preview.defenderLossesIfHold)}.`
    : `If you lose, all ${formatNumber(regimentTotal(preview.attackers))} of your attacking soldiers are lost: nowhere to flee. They lose about ${formatNumber(preview.defenderLossesIfHold)}.`;

  const mayWithdraw = preview.defendersMayWithdraw
    ? `<p class="battle-outcome" title="An army that's attacked can fall back ${COMBAT.withdrawTiles} tiles instead of fighting, once until its next turn, which it starts with ${Math.round(COMBAT.withdrawMovement * 100)}% of its movement. With movement left you can follow.">They may withdraw.</p>`
    : "";

  el.body.innerHTML = `
    <div class="odds odds-${verdict}">
      <strong>${chance}%</strong>
      <span title="Estimated by fighting the battle out ${COMBAT.previewBattles} times">estimated chance of victory</span>
    </div>
    <div class="sides">
      ${forceSummary("Your forces", attacker, preview.attackers, preview.strength.attacker, yourNotes)}
      ${forceSummary(preview.cityAtStake ? "The garrison" : "Their forces", defender, preview.defenders, preview.strength.defender, theirNotes)}
    </div>
    <p class="battle-outcome">${win} ${lose}</p>
    ${mayWithdraw}`;

  el.root.hidden = false;
  el.fight.focus();
}

/**
 * The battle panel from the defender's side, when an enemy attacks one of
 * the player's armies that could withdraw: the odds of holding, both sides,
 * where it would fall back to, Fight or Withdraw. `fallBack` says where:
 * "to Capua" or "3 tiles".
 */
export function showDefencePanel(el: BattlePanelElements, state: GameState, preview: BattlePreview, fallBack: string): void {
  const attacker = getFaction(state, ownerOfAttack(state, preview));
  const defender = getFaction(state, preview.defender.owner);
  const chance = Math.round((1 - preview.winChance) * 100);
  const verdict = chance >= 65 ? "good" : chance >= 35 ? "even" : "poor";

  el.title.textContent = `${attacker?.shortName ?? "The enemy"} attacks ${preview.place}`;
  const theirNotes = [preview.armies > 1 ? `${preview.armies} armies attacking together` : ""].filter(Boolean);
  const yourNotes = [
    preview.defendingArmies > 1 ? `${preview.defendingArmies} armies defending together` : "",
    preview.terrainBonus > 0 ? `Terrain +${Math.round(preview.terrainBonus * 100)}%` : "",
  ].filter(Boolean);
  const yours = regimentTotal(preview.defenders);
  const hold = `If you hold, you'll likely lose about ${formatNumber(preview.defenderLossesIfHold)} soldiers.`;
  const lose = preview.defendersCanFlee
    ? `If you're beaten, your army flees, losing about ${formatNumber(preview.defenderLossesIfBeaten)} of ${formatNumber(yours)}.`
    : `If you're beaten, all ${formatNumber(yours)} are lost: nowhere to flee.`;
  const withdraw = `Withdraw: fall back ${escapeHtml(fallBack)}, losing nothing. They may follow. Next turn: ${Math.round(COMBAT.withdrawMovement * 100)}% movement.`;

  el.body.innerHTML = `
    <div class="odds odds-${verdict}">
      <strong>${chance}%</strong>
      <span title="Estimated by fighting the battle out ${COMBAT.previewBattles} times">estimated chance of holding</span>
    </div>
    <div class="sides">
      ${forceSummary("The attackers", attacker, preview.attackers, preview.strength.attacker, theirNotes)}
      ${forceSummary("Your forces", defender, preview.defenders, preview.strength.defender, yourNotes)}
    </div>
    <p class="battle-outcome">${hold} ${lose}</p>
    <p class="battle-outcome" title="Once until your next turn. With movement left, they can follow and force a battle.">${withdraw}</p>`;

  el.root.hidden = false;
  el.fight.focus();
}

export function hideBattlePanel(el: BattlePanelElements): void {
  el.root.hidden = true;
}

/** One side of a fight: its soldiers by unit type, strength if known, its general, and any notes. */
export function forceSummary(
  heading: string,
  side: Pick<Faction, "name" | "color" | "culture"> | undefined,
  regiments: readonly Regiment[],
  strength: number | null,
  notes: string[],
): string {
  const name = side?.name ?? "";
  const color = side?.color ?? "#000";
  const rows = ALL_UNITS.map((unit) => {
    const soldiers = regiments.filter((r) => r.unit === unit).reduce((sum, r) => sum + r.soldiers, 0);
    return soldiers > 0 ? `<dt>${UNITS[unit].name}</dt><dd>${formatNumber(soldiers)}</dd>` : "";
  }).join("");

  return `
    <section class="side">
      <h3>${heading}</h3>
      <p class="owner"><span class="swatch" style="background:${color}"></span>${escapeHtml(name)}</p>
      <dl>
        ${rows}
        <dt class="total">Soldiers</dt><dd class="total">${formatNumber(regimentTotal(regiments))}</dd>
        ${strength !== null ? `<dt>Strength</dt><dd>${formatNumber(Math.round(strength))}</dd>` : ""}
      </dl>
      ${side ? generalLine(regiments, side.culture, color) : ""}
      ${notes.map((n) => `<p class="side-note">${escapeHtml(n)}</p>`).join("")}
    </section>`;
}

export function regimentTotal(regiments: readonly Regiment[]): number {
  return regiments.reduce((sum, r) => sum + r.soldiers, 0);
}

/** The attacking faction: whoever owns the army holding the first attacking regiment. */
function ownerOfAttack(state: GameState, preview: BattlePreview): string {
  const id = preview.attackers[0].id;
  return Object.values(state.armies).find((a) => a.regiments.some((r) => r.id === id))?.owner ?? "";
}
