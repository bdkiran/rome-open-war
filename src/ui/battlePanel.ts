import { getFaction, type Faction, type FactionId, type GameState, type Regiment } from "@/core/state.js";
import { DIPLOMACY } from "@/data/diplomacy.js";
import { breaksFaith, warWith } from "@/systems/diplomacy.js";
import { COMBAT, STANCE_NAMES, STANCES, type Stance } from "@/data/combat.js";
import { ALL_UNITS, UNITS } from "@/data/units.js";
import { generalLine } from "@/ui/generalCard.js";
import { formatNumber } from "@/render/format.js";
import { oddsRange, type BattleOdds, type BattlePreview } from "@/systems/combat.js";
import { escapeHtml } from "@/ui/html.js";

export interface BattlePanelElements {
  root: HTMLElement;
  title: HTMLElement;
  body: HTMLElement;
  fight: HTMLButtonElement;
}

/** What each stance does, for its button's tooltip. */
const STANCE_TIPS: Record<Stance, string> = {
  steady: "Hold the line: everyone fights as usual.",
  aggressive: "Close fast. Archers loose one harder round, then the lines meet. Swordsmen, spearmen, skirmishers and cavalry hit harder and guard less.",
  skirmish: "Keep your distance. Archers shoot a third round; skirmishers throw twice. Spearmen and swordsmen raise shields against missiles; spearmen guard less, swordsmen strike less. Cavalry screen.",
};

/** The odds of several battles averaged: a stance's odds over the enemy's three possible replies. */
function averageOdds(list: readonly BattleOdds[]): BattleOdds {
  const mean = (pick: (o: BattleOdds) => number) => list.reduce((sum, o) => sum + pick(o), 0) / list.length;
  return {
    winChance: mean((o) => o.winChance),
    lossesIfWin: Math.round(mean((o) => o.lossesIfWin)),
    defenderLossesIfHold: Math.round(mean((o) => o.defenderLossesIfHold)),
    lossesIfBeaten: Math.round(mean((o) => o.lossesIfBeaten)),
    defenderLossesIfBeaten: Math.round(mean((o) => o.defenderLossesIfBeaten)),
  };
}

/** A chance range as a label: "41–59%", or "50%" when the replies don't move it. */
function rangeLabel(low: number, high: number): string {
  const lo = Math.round(low * 100);
  const hi = Math.round(high * 100);
  return lo === hi ? `${lo}%` : `${lo}–${hi}%`;
}

/** The three stance buttons, each with its chance as a range over the enemy's replies. */
function stanceButtons(ranges: readonly { low: number; high: number }[], selected: Stance): string {
  const buttons = STANCES.map((stance, i) => {
    const r = ranges[i];
    return `<button type="button" class="stance${stance === selected ? " stance-selected" : ""}" data-stance="${stance}" aria-pressed="${stance === selected}" title="${escapeHtml(STANCE_TIPS[stance])}">
      <span class="stance-name">${STANCE_NAMES[stance]}</span><span class="stance-odds">${rangeLabel(r.low, r.high)}</span>
    </button>`;
  }).join("");
  return `<div class="stances" role="group" aria-label="Stance" title="Their stance is hidden until the battle: each range runs from their best reply to their worst.">${buttons}</div>`;
}

/**
 * Fills in and shows the battle panel for one of the player's attacks. With
 * no stance (the attack proposed), it shows the odds over every pair of
 * stances, both sides, Attack or Cancel: the defender answers first. With a
 * stance (the defender stands), the three stances to pick from, each with its
 * odds as a range over the defender's hidden three (BattlePreview.byStance),
 * the chosen one's likely losses as their average, and Fight.
 */
export function showBattlePanel(
  el: BattlePanelElements,
  state: GameState,
  preview: BattlePreview,
  options: { marchesFirst: boolean; stance: Stance | null },
): void {
  const attacker = getFaction(state, ownerOfAttack(state, preview));
  const defender = getFaction(state, preview.defender.owner);
  const { stance } = options;
  const rows = preview.byStance;
  const odds: BattleOdds = rows ? averageOdds(stance ? rows[STANCES.indexOf(stance)] : rows.flat()) : preview;
  const ranges = rows ? rows.map((row) => oddsRange(row.map((o) => o.winChance))) : null;
  const chosen = !ranges
    ? { low: preview.winChance, high: preview.winChance }
    : stance
      ? ranges[STANCES.indexOf(stance)]
      : { low: Math.min(...ranges.map((r) => r.low)), high: Math.max(...ranges.map((r) => r.high)) };
  const chance = Math.round(odds.winChance * 100);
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
      ? `they flee, losing about ${formatNumber(odds.defenderLossesIfBeaten)} of ${formatNumber(theirs)}`
      : "destroy their army: with nowhere to flee, they fight to the last";
  const win = `If you win, you'll likely lose about ${formatNumber(odds.lossesIfWin)} soldiers and ${outcome}.`;
  const lose = preview.attackersCanFlee
    ? `If you lose, your army flees, losing about ${formatNumber(odds.lossesIfBeaten)} of ${formatNumber(regimentTotal(preview.attackers))}; they lose about ${formatNumber(odds.defenderLossesIfHold)}.`
    : `If you lose, all ${formatNumber(regimentTotal(preview.attackers))} of your attacking soldiers fall: with nowhere to flee, they fight to the last. They lose about ${formatNumber(odds.defenderLossesIfHold)}.`;

  const mayWithdraw = stance
    ? `<p class="battle-outcome">They stand and fight. Pick your stance: theirs is hidden until the battle.</p>`
    : preview.defendersMayWithdraw
      ? `<p class="battle-outcome" title="An army that's attacked can fall back ${COMBAT.withdrawTiles} tiles instead of fighting, once until its next turn, which it starts with ${Math.round(COMBAT.withdrawMovement * 100)}% of its movement. With movement left you can follow.">They answer first: they may withdraw. If they stand, you pick your stance.</p>`
      : `<p class="battle-outcome">If they stand, you pick your stance.</p>`;

  el.body.innerHTML = `
    ${ranges && stance ? stanceButtons(ranges, stance) : ""}
    <div class="odds odds-${verdict}">
      <strong>${rangeLabel(chosen.low, chosen.high)}</strong>
      <span title="Estimated by fighting the battle out ${COMBAT.previewBattles} times for each ${stance ? "of their replies" : "pair of stances"}">estimated chance of victory</span>
    </div>
    <div class="sides">
      ${forceSummary("Your forces", attacker, preview.attackers, preview.strength.attacker, yourNotes)}
      ${forceSummary(preview.cityAtStake ? "The garrison" : "Their forces", defender, preview.defenders, preview.strength.defender, theirNotes)}
    </div>
    <p class="battle-outcome">${win} ${lose}</p>
    ${mayWithdraw}
    ${warWarning(state, ownerOfAttack(state, preview), preview.defender.owner)}`;

  el.root.hidden = false;
  el.fight.focus();
}

/**
 * What attacking a faction at peace means, in a line: the war it starts, its
 * allies who join, and, if it breaks faith, that AIs won't deal with you for
 * a while. Empty if you're already at war with it.
 */
export function warWarning(state: GameState, attacker: FactionId, target: FactionId): string {
  const text = warWarningText(state, attacker, target);
  return text ? `<p class="battle-warning">${escapeHtml(text)}</p>` : "";
}

/** warWarning as plain text, for a notice. */
export function warWarningText(state: GameState, attacker: FactionId, target: FactionId): string {
  const enemies = warWith(state, attacker, target);
  if (enemies.length === 0) return "";
  const name = (id: FactionId) => getFaction(state, id)?.shortName ?? id;
  const allies = enemies.slice(1).map(name);
  const war = `This starts a war with ${name(target)}${allies.length > 0 ? ` and ${allies.length === 1 ? "its ally" : "its allies"} ${allies.join(" and ")}` : ""}.`;
  const faith = breaksFaith(state, attacker, target) ? ` It breaks faith: the other factions won't deal with you for ${DIPLOMACY.distrustTurns} turns.` : "";
  return war + faith;
}

/**
 * The battle panel from the defender's side, when an enemy attacks one of
 * the player's armies: a stance to pick (each with its chance of holding as
 * a range over the attacker's three), both sides, Fight, and Withdraw where
 * the army may (`fallBack` says where: "to Capua" or "3 tiles"; null if it
 * can't).
 */
export function showDefencePanel(
  el: BattlePanelElements,
  state: GameState,
  preview: BattlePreview,
  options: { fallBack: string | null; stance: Stance },
): void {
  const attacker = getFaction(state, ownerOfAttack(state, preview));
  const defender = getFaction(state, preview.defender.owner);
  const { fallBack, stance } = options;
  const rows = preview.byStance;
  const column = (j: number) => rows!.map((row) => row[j]);
  const odds: BattleOdds = rows ? averageOdds(column(STANCES.indexOf(stance))) : preview;
  const ranges = rows ? STANCES.map((_, j) => oddsRange(column(j).map((o) => 1 - o.winChance))) : null;
  const chosen = ranges ? ranges[STANCES.indexOf(stance)] : { low: 1 - preview.winChance, high: 1 - preview.winChance };
  const chance = Math.round((1 - odds.winChance) * 100);
  const verdict = chance >= 65 ? "good" : chance >= 35 ? "even" : "poor";

  el.title.textContent = `${attacker?.shortName ?? "The enemy"} attacks ${preview.place}`;
  const theirNotes = [preview.armies > 1 ? `${preview.armies} armies attacking together` : ""].filter(Boolean);
  const yourNotes = [
    preview.defendingArmies > 1 ? `${preview.defendingArmies} armies defending together` : "",
    preview.terrainBonus > 0 ? `Terrain +${Math.round(preview.terrainBonus * 100)}%` : "",
  ].filter(Boolean);
  const yours = regimentTotal(preview.defenders);
  const hold = `If you hold, you'll likely lose about ${formatNumber(odds.defenderLossesIfHold)} soldiers.`;
  const lose = preview.defendersCanFlee
    ? `If you're beaten, your army flees, losing about ${formatNumber(odds.defenderLossesIfBeaten)} of ${formatNumber(yours)}.`
    : `If you're beaten, all ${formatNumber(yours)} fall: with nowhere to flee, they fight to the last.`;
  const withdraw = fallBack !== null
    ? `<p class="battle-outcome" title="Once until your next turn. With movement left, they can follow and force a battle.">Withdraw: fall back ${escapeHtml(fallBack)}, losing nothing. They may follow. Next turn: ${Math.round(COMBAT.withdrawMovement * 100)}% movement.</p>`
    : "";

  el.body.innerHTML = `
    ${ranges ? stanceButtons(ranges, stance) : ""}
    <div class="odds odds-${verdict}">
      <strong>${rangeLabel(chosen.low, chosen.high)}</strong>
      <span title="Estimated by fighting the battle out ${COMBAT.previewBattles} times for each of their stances">estimated chance of holding</span>
    </div>
    <div class="sides">
      ${forceSummary("The attackers", attacker, preview.attackers, preview.strength.attacker, theirNotes)}
      ${forceSummary("Your forces", defender, preview.defenders, preview.strength.defender, yourNotes)}
    </div>
    <p class="battle-outcome">${hold} ${lose}</p>
    ${withdraw}`;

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
