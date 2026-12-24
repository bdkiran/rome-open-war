import type { FactionId, GameState, LogEntry, LogKind } from "@/core/state.js";
import { factionShieldSvg } from "@/render/emblems.js";
import { formatYear, formatYearOnly } from "@/render/format.js";
import { escapeHtml } from "@/ui/html.js";

/**
 * The reports. At the start of each of the player's turns, what happened
 * since their last one arrives as notifications: events involving them, and
 * world news (cities changing hands, factions falling). Each is a token in a
 * stack at the bottom left; clicking one opens it in the report screen, which
 * steps through the rest and dismisses them. They last only that turn.
 * What finished in the player's cities (buildings, regiments) comes as two
 * summaries, Construction and Recruitment, after the rest.
 */

/** One report: a single log entry, or a kind's summary (Construction, Recruitment) of several. */
export interface Report {
  /** Its first entry's id. */
  id: number;
  kind: LogKind;
  entries: LogEntry[];
}

/** The kinds that come as one summary report each, in this order, after the rest. */
const SUMMARIZED: readonly LogKind[] = ["construction", "recruitment"];

/**
 * Turns this turn's log entries into reports: each entry its own report,
 * except construction and recruitment, which are gathered into one summary
 * each at the end.
 */
export function groupReports(entries: readonly LogEntry[]): Report[] {
  const single = entries.filter((e) => !SUMMARIZED.includes(e.kind)).map((e): Report => ({ id: e.id, kind: e.kind, entries: [e] }));
  const summaries = SUMMARIZED.flatMap((kind): Report[] => {
    const of = entries.filter((e) => e.kind === kind);
    return of.length > 0 ? [{ id: of[0].id, kind, entries: of }] : [];
  });
  return [...single, ...summaries];
}

/** A report's one-line text: its entry's, or a summary's count. */
function reportText(report: Report): string {
  if (!SUMMARIZED.includes(report.kind)) return report.entries[0].text;
  const n = report.entries.length;
  return report.kind === "construction" ? `${n} ${n === 1 ? "work" : "works"} completed` : `${n} ${n === 1 ? "order" : "orders"} completed`;
}

/** How many tokens the stack shows; past that, one more token says how many are left. */
export const STACK_SHOWN = 8;

/** Whether the player hears about a log entry: it concerns them, or it's world news. */
export function concerns(entry: LogEntry, playerId: FactionId): boolean {
  return entry.factions.includes(playerId) || entry.major;
}

/**
 * The stack of this turn's reports, oldest at the top: one token per report,
 * in its kind's colour, the ones not yet read marked. Past STACK_SHOWN, the
 * newest are folded into a "+N" token that opens the first of them.
 */
export function renderReportStack(unread: readonly Report[], read: ReadonlySet<number>, openId: number | null): string {
  if (unread.length === 0) return "";
  const shown = unread.length > STACK_SHOWN ? unread.slice(0, STACK_SHOWN - 1) : unread;
  const tokens = shown.map((entry, i) => {
    const classes = ["report-token", `report-${entry.kind}`];
    if (!read.has(entry.id)) classes.push("unread");
    if (entry.id === openId) classes.push("open");
    return `
      <li style="--i: ${i}">
        <button type="button" class="${classes.join(" ")}" data-report="${entry.id}" title="${escapeHtml(`${TITLES[entry.kind]}: ${reportText(entry)}`)}" aria-label="${escapeHtml(`${TITLES[entry.kind]}: ${reportText(entry)}`)}">
          ${ICONS[entry.kind]}
        </button>
      </li>`;
  });
  const rest = unread.slice(shown.length);
  if (rest.length > 0) {
    const anyUnread = rest.some((e) => !read.has(e.id));
    const open = rest.some((e) => e.id === openId);
    tokens.push(`
      <li style="--i: ${shown.length}">
        <button type="button" class="report-token report-more${anyUnread ? " unread" : ""}${open ? " open" : ""}" data-report="${rest[0].id}" title="${rest.length} more reports">+${rest.length}</button>
      </li>`);
  }
  return `<ol class="report-stack-list">${tokens.join("")}</ol>`;
}

/**
 * The report screen: one report in full, under its kind's heading and
 * picture, with the factions it concerns and arrows to the others. Its
 * check mark dismisses it and opens the next. A treaty offered to the
 * player that's still waiting carries Accept and Decline.
 */
export function renderReportScreen(state: GameState, unread: readonly Report[], id: number, playerId: FactionId | null = null): string {
  const at = unread.findIndex((e) => e.id === id);
  const report = unread[at];
  if (!report) return "";
  const entry = report.entries[0];
  const summary = SUMMARIZED.includes(report.kind);
  // A summary lists what finished; the player's own cities, so no factions row.
  const body = summary
    ? `<ul class="report-lines">${report.entries.map((e) => `<li>${ICONS[e.kind]}<span>${escapeHtml(e.text)}</span></li>`).join("")}</ul>`
    : `<p class="report-message">${escapeHtml(entry.text)}</p>`;
  const factions = summary ? "" : entry.factions
    .map((fid) => state.factions.find((f) => f.id === fid))
    .filter((f) => f !== undefined)
    .map((f) => `
      <li class="report-faction">
        <span class="report-faction-shield">${factionShieldSvg(f.id, f.color, f.shortName.charAt(0))}</span>
        <span>${escapeHtml(f.name)}</span>
      </li>`)
    .join("");
  const prev = unread[at - 1];
  const next = unread[at + 1];
  // A treaty offered to the player, still waiting: answered here. Unanswered, it lapses when the turn ends.
  const offer = !summary && playerId ? state.offers.find((o) => o.logId === entry.id && o.to === playerId) : undefined;
  const from = offer && state.factions.find((f) => f.id === offer.from);
  const title = from ? `Offer from ${escapeHtml(from.shortName)}` : TITLES[entry.kind];
  const answer = offer
    ? `<div class="report-answer">
        <button type="button" class="action" data-answer-offer="${offer.id}" data-accept="true" data-then-dismiss="${report.id}">Accept</button>
        <button type="button" class="action secondary" data-answer-offer="${offer.id}" data-accept="false" data-then-dismiss="${report.id}">Decline</button>
      </div>`
    : "";
  return `
    <div class="report-card report-${entry.kind}" role="dialog" aria-labelledby="report-title">
      <header class="report-header">
        <h2 id="report-title">${title}</h2>
        <span class="report-date" title="${formatYear(entry.turn)}">${formatYearOnly(entry.turn)}</span>
        <button type="button" class="city-screen-close" data-report-close aria-label="Close">&times;</button>
      </header>
      <div class="report-picture" aria-hidden="true">${PICTURES[entry.kind]}</div>
      ${body}
      ${answer}
      ${factions ? `<ul class="report-factions" aria-label="Factions concerned">${factions}</ul>` : ""}
      <footer class="report-footer">
        <div class="report-nav">
          <button type="button" class="secondary" ${prev ? `data-report="${prev.id}"` : "disabled"} aria-label="Previous report">&#9664;</button>
          <span class="report-count">${at + 1} of ${unread.length}</span>
          <button type="button" class="secondary" ${next ? `data-report="${next.id}"` : "disabled"} aria-label="Next report">&#9654;</button>
        </div>
        <button type="button" class="report-done" data-report-dismiss="${report.id}" title="Dismiss (Enter)" aria-label="Dismiss">${CHECK}</button>
      </footer>
    </div>`;
}

/** Each kind's heading in the report screen. */
const TITLES: Record<LogKind, string> = {
  battle: "Battle",
  general: "Generals",
  siege: "Siege",
  city: "Cities",
  construction: "Construction",
  recruitment: "Recruitment",
  war: "News of the world",
};

/** Each kind's mark, drawn in a 16 × 16 box: small in the tokens, large in the screen's picture. */
const MARKS: Record<LogKind, string> = {
  battle: `<path d="M3 3 L13 13 M13 3 L3 13 M2 11 L5 14 M11 14 L14 11"/>`,
  general: `<path d="M8 14 C3.5 12 2.5 7 4 3 M8 14 C12.5 12 13.5 7 12 3 M4 6 L2.5 5.5 M4.6 9 L3 9.2 M6 11.6 L4.8 12.4 M12 6 L13.5 5.5 M11.4 9 L13 9.2 M10 11.6 L11.2 12.4"/>`,
  siege: `<path d="M4 14 V6 H6 V4 H8 V6 H10 V4 H12 V6 V14 Z M7 14 V11 H9 V14"/>`,
  city: `<path d="M4 14 V2 M4 3 H12 L10 5.5 L12 8 H4"/>`,
  construction: `<path d="M3 13 L9 7 M8 3 L13 8 L11 10 L6 5 Z"/>`,
  recruitment: `<path d="M4 9 A4 4 0 0 1 12 9 V11 H4 Z M8 5 V2 M3 13 H13"/>`,
  war: `<path d="M3 12 L2 5 L5.5 8 L8 3 L10.5 8 L14 5 L13 12 Z M3 14 H13"/>`,
};

const ICONS = mapKinds((mark) => `<svg class="report-icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${mark}</svg>`);

/**
 * The screen's picture for each kind: a band with a key-pattern border, the
 * kind's mark faint across it and large in a medallion at its centre.
 */
const PICTURES = mapKinds((mark) => {
  const faint = [40, 120, 200, 400, 480, 560]
    .map((x, i) => `<g transform="translate(${x - 14} ${i % 2 ? 58 : 38}) scale(1.75)">${mark}</g>`)
    .join("");
  // A running key pattern along the top and bottom edges.
  const key = (y: number, flip: number) =>
    Array.from({ length: 30 }, (_, i) => {
      const x = i * 20 + 2;
      return `<path d="M${x} ${y} h16 v${8 * flip} h-12 v${-4 * flip} h8"/>`;
    }).join("");
  return `
    <svg viewBox="0 0 600 132" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="report-glow" cx="50%" cy="50%" r="60%">
          <stop offset="0" stop-color="currentColor" stop-opacity="0.32"/>
          <stop offset="1" stop-color="currentColor" stop-opacity="0.04"/>
        </radialGradient>
      </defs>
      <rect width="600" height="132" fill="url(#report-glow)"/>
      <g fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round">
        <g stroke-width="1" opacity="0.18">${faint}</g>
        <g stroke-width="1.4" opacity="0.5">${key(6, 1)}${key(126, -1)}</g>
        <circle cx="300" cy="66" r="40" fill="rgba(20,15,10,0.82)" stroke-width="2"/>
        <circle cx="300" cy="66" r="34" stroke-width="1" opacity="0.5"/>
        <g transform="translate(282 48) scale(2.25)" stroke-width="1.5">${mark}</g>
      </g>
    </svg>`;
});

const CHECK = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 L10 17.5 L19 7"/></svg>`;

function mapKinds(draw: (mark: string) => string): Record<LogKind, string> {
  const out = {} as Record<LogKind, string>;
  for (const kind of Object.keys(MARKS) as LogKind[]) out[kind] = draw(MARKS[kind]);
  return out;
}
