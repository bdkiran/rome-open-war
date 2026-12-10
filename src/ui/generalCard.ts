import type { General, Regiment } from "@/core/state.js";
import type { Culture } from "@/data/cultures.js";
import { GENERALS, TRAIT_INFO } from "@/data/generals.js";
import { portraitSvg } from "@/render/portraits.js";
import { generalOf } from "@/systems/generals.js";
import { escapeHtml } from "@/ui/html.js";

/** Whether he's been wounded: the next blow in battle may be his last. */
function wounded(general: General): boolean {
  return (general.wounds ?? 0) > 0;
}

/** "Wounded, Fierce, Swift". */
export function traitNames(general: General): string {
  return [...(wounded(general) ? ["Wounded"] : []), ...general.traits.map((t) => TRAIT_INFO[t].name)].join(", ");
}

/** Each trait and what it does, one per line, after his wound if he has one: for tooltips. */
export function traitEffects(general: General): string {
  const wound = (general.wounds ?? 0) >= GENERALS.hitPoints - 1 ? ["Wounded: struck down again in battle, he dies"] : wounded(general) ? ["Wounded"] : [];
  return [...wound, ...general.traits.map((t) => `${TRAIT_INFO[t].name}: ${TRAIT_INFO[t].effect}`)].join("\n");
}

/** A general's bodyguard, described for its box's tooltip. */
export function generalTitle(r: Regiment & { general: General }, leads: boolean): string {
  return (
    `${r.general.name}, general${leads ? ", leads this army" : ", not leading: only the leader's traits count"}. Bodyguard of ${r.soldiers} of ${GENERALS.bodyguardSize} riders, ` +
    `refilling ${GENERALS.bodyguardRefill} a turn in your own territory; wages ${GENERALS.wages} gold a turn. Struck down in battle, he's wounded and carried off ${GENERALS.hitPoints - 1 === 1 ? "the first time" : `the first ${GENERALS.hitPoints - 1} times`} and killed after; he dies at once if his bodyguard is wiped out.\n` +
    traitEffects(r.general)
  );
}

/** "Led by Hanno (Fierce, Swift)" with his portrait, for a side with a general (its leader); nothing without one. */
export function generalLine(regiments: readonly Regiment[], culture: Culture, color: string): string {
  const general = generalOf(regiments)?.general;
  if (!general) return "";
  const names = traitNames(general);
  const traits = names ? ` (${escapeHtml(names)})` : "";
  return `<p class="side-note general-line" title="${escapeHtml(traitEffects(general))}"><span class="general-portrait" style="border-color:${color}">${portraitSvg(general.name, culture, color)}</span><span>Led by ${escapeHtml(general.name)}${traits}</span></p>`;
}
