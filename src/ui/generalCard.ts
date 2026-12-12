import { isDisloyal } from "@/systems/loyalty.js";
import { BRIBE } from "@/data/diplomacy.js";
import type { General, Regiment } from "@/core/state.js";
import type { Culture } from "@/data/cultures.js";
import { GENERALS, TRAIT_INFO } from "@/data/generals.js";
import { portraitSvg } from "@/render/portraits.js";
import { ageOf, generalMorale, generalOf } from "@/systems/generals.js";
import { escapeHtml } from "@/ui/html.js";

/** Whether he's been wounded: the next blow in battle may be his last. */
function wounded(general: General): boolean {
  return (general.wounds ?? 0) > 0;
}

/** "Wounded, Scarred, Swift". */
export function traitNames(general: General): string {
  return [...(wounded(general) ? ["Wounded"] : []), ...general.traits.map((t) => TRAIT_INFO[t].name)].join(", ");
}

/** His three stats in a short line for the bar: "Cmd 3 · Auth 2 · Loy 6" (the tooltip names them in full). */
export function statLine(general: General): string {
  return `Cmd ${general.command} · Auth ${general.authority} · Loy ${general.loyalty}`;
}

/** What his stats do, one per line: for tooltips. */
function statEffects(general: General): string[] {
  const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;
  const drill = Math.floor(general.authority / GENERALS.authorityPerDrill);
  return [
    `Command ${general.command}: his army deals ${pct(GENERALS.meleePerCommand * general.command)} more in melee and takes ${pct(GENERALS.defencePerCommand * general.command)} less defending; morale +${pct(generalMorale(general.command))} while he's on the line.`,
    `Authority ${general.authority}: +${general.authority * GENERALS.orderPerAuthority} order in your city his army stands in${drill > 0 ? `; his regiments gain ${drill} more experience a battle` : ""}.`,
    general.loyalty >= BRIBE.loyalAt
      ? `Loyalty ${general.loyalty}: he refuses every bribe.`
      : `Loyalty ${general.loyalty}: offered a bribe, he takes it ${Math.round((BRIBE.loyalAt - general.loyalty) * BRIBE.chancePerPoint * 100)}% of the time.${isDisloyal(general) ? " Disloyal: he may rebel, taking his army over to the Rebels." : ""}`,
  ];
}

/** His stats, his wound if he has one, then each trait and what it does, one per line: for tooltips. */
export function traitEffects(general: General): string {
  const wound = (general.wounds ?? 0) >= GENERALS.hitPoints - 1 ? ["Wounded: struck down again in battle, he dies"] : wounded(general) ? ["Wounded"] : [];
  return [...statEffects(general), ...wound, ...general.traits.map((t) => `${TRAIT_INFO[t].name}: ${TRAIT_INFO[t].effect}`)].join("\n");
}

/** A general's bodyguard, described for its box's tooltip. */
export function generalTitle(r: Regiment & { general: General }, leads: boolean, turn: number): string {
  return (
    `${r.general.name}, general, aged ${ageOf(r.general, turn)}${leads ? ", leads this army" : ", not leading: only the leader's stats and traits count"}. Bodyguard of ${r.soldiers} of ${GENERALS.bodyguardSize} riders, ` +
    `refilling ${GENERALS.bodyguardRefill} a turn in your own territory; wages ${GENERALS.wages} gold a turn. Struck down in battle, he's wounded and carried off ${GENERALS.hitPoints - 1 === 1 ? "the first time" : `the first ${GENERALS.hitPoints - 1} times`} and killed after; he dies at once if his bodyguard is wiped out.\n` +
    traitEffects(r.general)
  );
}

/** "Led by Hanno (Scarred, Swift)" with his portrait, for a side with a general (its leader); nothing without one. */
export function generalLine(regiments: readonly Regiment[], culture: Culture, color: string): string {
  const general = generalOf(regiments)?.general;
  if (!general) return "";
  const names = traitNames(general);
  const traits = names ? ` (${escapeHtml(names)})` : "";
  return `<p class="side-note general-line" title="${escapeHtml(traitEffects(general))}"><span class="general-portrait" style="border-color:${color}">${portraitSvg(general.name, culture, color)}</span><span>Led by ${escapeHtml(general.name)}${traits}</span></p>`;
}
