import { getFaction, type FactionId, type GameState } from "@/core/state.js";
import { STANCE_NAMES, STANCES, type Stance } from "@/data/combat.js";
import { OPINIONS } from "@/data/opinions.js";
import { TERRAIN } from "@/data/terrain.js";
import type { BattlePreview, BattleSide } from "@/systems/combat.js";
import { breaksFaith, warWith } from "@/systems/diplomacy.js";
import { escapeHtml } from "@/ui/html.js";
import { commander, joining, versus } from "@/ui/versus.js";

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

/** The three stance buttons. The enemy's own pick stays hidden until the battle. */
function stanceButtons(selected: Stance): string {
  const buttons = STANCES.map(
    (stance) => `<button type="button" class="stance${stance === selected ? " stance-selected" : ""}" data-stance="${stance}" aria-pressed="${stance === selected}" title="${escapeHtml(STANCE_TIPS[stance])}">${STANCE_NAMES[stance]}</button>`,
  ).join("");
  return `<div class="stances" role="group" aria-label="Stance">${buttons}</div>`;
}

/** What the ground gives the defender, in a line: "Defender's edge: hills, walls". Nothing on open ground. */
function groundLine(state: GameState, preview: BattlePreview): string {
  const edges = [
    preview.terrainBonus > 0 ? TERRAIN[state.tiles[preview.defender.tile].terrain].name.toLowerCase() : "",
    preview.cityBonus > 0 ? ((preview.field.walls ?? 0) > 0 ? "walls" : "the city") : "",
  ].filter(Boolean);
  if (edges.length === 0) return "";
  const bonus = Math.round((preview.terrainBonus + preview.cityBonus) * 100);
  return `<p class="battle-ground" title="+${bonus}% to the defender">Defender's edge: ${edges.join(", ")}</p>`;
}

/** The two sides facing each other, the player's on the left, with the armies joining each. */
function facing(state: GameState, preview: BattlePreview, playerAttacks: boolean): string {
  const column = (sides: readonly BattleSide[], canFlee: boolean) =>
    commander(getFaction(state, sides[0].army.owner), sides[0].regiments, canFlee ? "" : "Nowhere to flee");
  const attackers = column(preview.attackingSides, preview.attackersCanFlee);
  // A garrison never flees: only worth saying of an army in the field.
  const defenders = column(preview.defendingSides, preview.defendersCanFlee || preview.cityBonus > 0);
  const helpers = [preview.attackingSides, preview.defendingSides].map((sides) => joining(state, sides.slice(1)));
  const ordered = playerAttacks ? helpers : [helpers[1], helpers[0]];
  return `
    ${playerAttacks ? versus(attackers, defenders) : versus(defenders, attackers)}
    ${helpers.some(Boolean) ? `<div class="joining">${ordered.map((h) => `<div>${h}</div>`).join("")}</div>` : ""}
    ${groundLine(state, preview)}`;
}

/**
 * Fills in and shows the battle panel for one of the player's attacks: the
 * two armies facing each other and the three stances to pick from. It gives
 * no odds: the player judges the armies. `stood`: the defender has already
 * chosen to stand.
 */
export function showBattlePanel(el: BattlePanelElements, state: GameState, preview: BattlePreview, options: { stance: Stance; stood: boolean }): void {
  const attacker = preview.attackingSides[0].army.owner;
  el.title.textContent = preview.cityAtStake ? `Storming ${preview.cityAtStake}` : `Battle ${preview.place}`;
  el.body.innerHTML = `
    ${facing(state, preview, true)}
    ${!options.stood && preview.defendersMayWithdraw ? `<p class="battle-ground">They may withdraw</p>` : ""}
    ${warWarning(state, attacker, preview.defender.owner)}
    ${stanceButtons(options.stance)}`;
  el.root.hidden = false;
  el.fight.focus();
}

/**
 * What attacking a faction at peace means, in a line: the war it starts, its
 * allies who join, and, if it breaks faith, what your reputation loses. Empty if you're already at war with it.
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
  const faith = breaksFaith(state, attacker, target) ? ` It breaks faith: your reputation falls by ${-OPINIONS.reputation.brokeFaith}.` : "";
  return war + faith;
}

/** The battle panel from the defender's side, when an enemy attacks one of the player's armies: both armies, and a stance to pick. */
export function showDefencePanel(el: BattlePanelElements, state: GameState, preview: BattlePreview, options: { stance: Stance }): void {
  const attacker = getFaction(state, preview.attackingSides[0].army.owner);
  el.title.textContent = `Attack by ${attacker?.shortName ?? "the enemy"} ${preview.place}`;
  el.body.innerHTML = `
    ${facing(state, preview, false)}
    ${stanceButtons(options.stance)}`;
  el.root.hidden = false;
  el.fight.focus();
}

export function hideBattlePanel(el: BattlePanelElements): void {
  el.root.hidden = true;
}
