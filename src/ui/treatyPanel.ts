import { getFaction, relationOf, type Diplomat, type GameState, type TreatyKind } from "@/core/state.js";
import { canPropose } from "@/systems/diplomacy.js";
import { escapeHtml } from "@/ui/html.js";

export interface TreatyPanelElements {
  root: HTMLElement;
  title: HTMLElement;
  body: HTMLElement;
}

const LABELS: Record<TreatyKind, string> = { peace: "Peace", alliance: "Alliance", trade: "Trade pact" };

/** What each treaty does, under its button. */
const EFFECTS: Record<TreatyKind, string> = {
  peace: "The war ends, and sieges between you are lifted.",
  alliance: "Shared sight, free passage, and each other's armies join battles you're attacked in.",
  trade: "Your cities and theirs can trade by road and sea.",
};

/**
 * Shows the treaty panel for the player's diplomat in another faction's land:
 * peace, an alliance and a trade pact, each with what it does, or why it
 * can't be offered now. False if he isn't in another faction's land.
 */
export function showTreatyPanel(el: TreatyPanelElements, state: GameState, diplomat: Diplomat): boolean {
  const host = state.territory[diplomat.tile]?.owner;
  if (!host || host === diplomat.owner) return false;
  const name = getFaction(state, host)?.shortName ?? "them";
  const relation = relationOf(state, diplomat.owner, host);
  const standing = relation.war ? "at war" : relation.alliance ? "allies" : relation.trade ? "at peace, trading" : "at peace";
  const options = (["peace", "alliance", "trade"] as const).map((kind) => {
    const check = canPropose(state, diplomat.owner, diplomat.id, host, kind);
    return `
      <div class="treaty-option${check.ok ? "" : " disabled"}">
        <button type="button" class="action${check.ok ? "" : " secondary"}" data-propose="${kind}" data-diplomat="${diplomat.id}" data-to="${host}" ${check.ok ? "" : "disabled"}>${LABELS[kind]}</button>
        <span>${escapeHtml(check.ok ? EFFECTS[kind] : check.reason)}</span>
      </div>`;
  });
  el.title.textContent = `Offer ${name} a treaty`;
  el.body.innerHTML = `
    <p class="treaty-standing">You're ${escapeHtml(standing)}. ${escapeHtml(name)} answers on its turn.</p>
    <div class="treaty-options">${options.join("")}</div>`;
  el.root.hidden = false;
  return true;
}

export function hideTreatyPanel(el: TreatyPanelElements): void {
  el.root.hidden = true;
  el.body.innerHTML = "";
}
