import { citiesOf, type FactionId, type GameState, type HistorySnapshot } from "@/core/state.js";
import { VICTORY } from "@/data/gameSetup.js";
import { isRebels } from "@/data/rebels.js";
import { formatNumber, formatYear, formatYearOnly } from "@/render/format.js";
import { snapshotOf } from "@/systems/chronicle.js";
import { factionPopulation } from "@/systems/cities.js";
import type { Outcome } from "@/systems/victory.js";
import { escapeHtml } from "@/ui/html.js";

export interface GameOverElements {
  root: HTMLElement;
  title: HTMLElement;
  text: HTMLElement;
  /** The Chronicle tab's panel: the chart and the key moments. */
  chronicle: HTMLElement;
  playAgain: HTMLButtonElement;
}

/** The game-over screen's tabs. */
export type GameOverTab = "outcome" | "chronicle";

/** Fills in and shows the victory or defeat screen: how the game was won or lost, and its chronicle. */
export function showGameOver(el: GameOverElements, state: GameState, outcome: Outcome): void {
  const turns = `${state.turn} turn${state.turn === 1 ? "" : "s"}`;
  el.root.dataset.outcome = outcome.kind;
  const keyCities = state.victory.keyCities.length;

  if (outcome.kind === "victory") {
    const name = escapeHtml(outcome.faction.name);
    const cities = citiesOf(state, outcome.faction.id).length;
    const how =
      outcome.reason === "long"
        ? `${VICTORY.longCities} cities and ${VICTORY.keyCitiesNeeded} of the ${keyCities} key cities held by ${name} for ${VICTORY.holdTurns} turns.`
        : outcome.reason === "rivals"
          ? `The rivals of ${name} have fallen.`
          : `${name} is the last standing.`;
    el.title.textContent = "Victory";
    el.text.innerHTML = `${how} After ${turns} you hold ${cities} cities and ${formatNumber(factionPopulation(state, outcome.faction.id))} people.`;
  } else {
    const leader = outcome.leader;
    const won = outcome.winner;
    el.title.textContent = "Defeat";
    if (won && won.reason !== "conquest") {
      const rival = escapeHtml(won.faction.name);
      el.text.innerHTML =
        won.reason === "long"
          ? `${VICTORY.longCities} cities and ${VICTORY.keyCitiesNeeded} of the ${keyCities} key cities held by ${rival} for ${VICTORY.holdTurns} turns: victory for them.`
          : `The rivals of ${rival} have fallen, and it holds ${citiesOf(state, won.faction.id).length} cities: victory for them.`;
    } else {
      el.text.innerHTML =
        `${escapeHtml(outcome.faction.name)} fell after ${turns}.` +
        (leader ? ` The strongest left standing: ${escapeHtml(leader.name)}, with ${citiesOf(state, leader.id).length} cities.` : "");
    }
  }
  el.chronicle.innerHTML = chronicleHtml(state, outcome.faction.id);
  showGameOverTab(el, "outcome");

  el.root.hidden = false;
  el.playAgain.focus();
}

/** Switches the game-over screen between how the game ended and its chronicle. */
export function showGameOverTab(el: GameOverElements, tab: GameOverTab): void {
  el.text.hidden = tab !== "outcome";
  el.chronicle.hidden = tab !== "chronicle";
  el.root.dataset.tab = tab;
  for (const button of el.root.querySelectorAll<HTMLButtonElement>("[data-game-over-tab]")) {
    button.setAttribute("aria-selected", String(button.dataset.gameOverTab === tab));
  }
}

/** The chart of each faction's cities by year, a legend, and the key moments, newest last. */
function chronicleHtml(state: GameState, playerId: FactionId): string {
  // The last snapshot was taken as this round began: show where things stand now instead.
  const history = [...state.history.filter((h) => h.turn !== state.turn), snapshotOf(state)];
  const factions = state.factions.filter((f) => !isRebels(f.id) && history.some((h) => (h.cities[f.id] ?? 0) > 0));
  const legend = factions
    .map((f) => {
      const peak = peakOf(history, f.id);
      return `<li class="${f.id === playerId ? "chronicle-player" : ""}" title="${escapeHtml(`${f.name}: at most ${peak.cities} cities, in ${formatYear(peak.turn)}`)}">
        <span class="swatch" style="background:${f.color}"></span>${escapeHtml(f.shortName)}</li>`;
    })
    .join("");
  const moments = state.chronicle
    .map((m) => `<li><span class="chronicle-year" title="${formatYear(m.turn)}, turn ${m.turn}">${formatYearOnly(m.turn)}</span> ${escapeHtml(m.text)}</li>`)
    .join("");
  return `
    ${chart(state, history, factions.map((f) => f.id), playerId)}
    <ul class="chronicle-legend">${legend}</ul>
    <h3 class="chronicle-heading">Key moments</h3>
    ${moments ? `<ol class="chronicle-moments">${moments}</ol>` : `<p class="hint">Nothing of note.</p>`}`;
}

/** When a faction held the most cities (the first time, if it did more than once). */
function peakOf(history: readonly HistorySnapshot[], id: FactionId): { turn: number; cities: number } {
  let best = { turn: history[0]?.turn ?? 1, cities: 0 };
  for (const h of history) if ((h.cities[id] ?? 0) > best.cities) best = { turn: h.turn, cities: h.cities[id] };
  return best;
}

/** An inline SVG line chart: cities held by year, one line per faction in its colour, the player's thicker and on top. */
function chart(state: GameState, history: readonly HistorySnapshot[], ids: readonly FactionId[], playerId: FactionId): string {
  const width = 640;
  const height = 240;
  const left = 34;
  const right = 12;
  const top = 10;
  const bottom = 26;
  const first = history[0].turn;
  const last = Math.max(history[history.length - 1].turn, first + 1);
  const most = Math.max(1, ...history.flatMap((h) => ids.map((id) => h.cities[id] ?? 0)));
  const x = (turn: number) => left + ((turn - first) / (last - first)) * (width - left - right);
  const y = (cities: number) => top + (1 - cities / most) * (height - top - bottom);

  const step = Math.max(1, Math.ceil(most / 5));
  const grid: string[] = [];
  for (let n = 0; n <= most; n += step) {
    grid.push(`<line x1="${left}" x2="${width - right}" y1="${y(n)}" y2="${y(n)}" class="chronicle-grid"/>`,
      `<text x="${left - 6}" y="${y(n) + 4}" text-anchor="end">${n}</text>`);
  }
  // Years along the bottom: the first, the last and a few between.
  const ticks = [...new Set([0, 1, 2, 3, 4].map((i) => Math.round(first + ((last - first) * i) / 4)))];
  for (const turn of ticks) {
    const anchor = turn === first ? "start" : turn === last ? "end" : "middle";
    grid.push(`<text x="${x(turn)}" y="${height - 8}" text-anchor="${anchor}">${formatYearOnly(turn)}</text>`);
  }

  const ordered = [...ids.filter((id) => id !== playerId), ...ids.filter((id) => id === playerId)];
  const lines = ordered.map((id) => {
    const faction = state.factions.find((f) => f.id === id)!;
    const points = history.map((h) => `${x(h.turn).toFixed(1)},${y(h.cities[id] ?? 0).toFixed(1)}`).join(" ");
    const peak = peakOf(history, id);
    return `<polyline points="${points}" fill="none" stroke="${faction.color}" stroke-width="${id === playerId ? 4 : 1.75}"
      stroke-linejoin="round" stroke-linecap="round" class="${id === playerId ? "chronicle-player-line" : ""}">
      <title>${escapeHtml(`${faction.name}: at most ${peak.cities} cities, in ${formatYear(peak.turn)}`)}</title></polyline>`;
  });
  return `<svg class="chronicle-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Cities held by each faction, by year">
    ${grid.join("")}${lines.join("")}</svg>`;
}
