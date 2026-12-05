import { contrastText } from "@/render/colors.js";

/**
 * Each faction's emblem, as SVG drawn in a 24 × 24 box: one ink colour on
 * the faction's own colour (`bg` cuts eyes and holes out of a shape). Keyed
 * by faction id; a faction without one gets its initial (see `emblemOrInitial`).
 * Plain art, no game rules: nothing here is read by the systems.
 */

type Point = [number, number];

/** A closed outline from the right half of a shape (top to bottom, x ≥ 12), mirrored onto the left. */
function mirrored(right: Point[]): string {
  const left = right.slice(1, -1).reverse().map(([x, y]): Point => [24 - x, y]);
  return outline([...right, ...left]);
}

/** A closed outline through the given points. */
function outline(points: Point[]): string {
  return `M${points.map(([x, y]) => `${x} ${y}`).join(" L")}Z`;
}

/** A star (or sunburst) of `count` points around a centre, alternating outer and inner radii. */
function star(cx: number, cy: number, count: number, outer: number[], inner: number): string {
  const points: Point[] = [];
  for (let i = 0; i < count * 2; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / count;
    const r = i % 2 === 0 ? outer[(i / 2) % outer.length] : inner;
    points.push([+(cx + Math.cos(angle) * r).toFixed(2), +(cy + Math.sin(angle) * r).toFixed(2)]);
  }
  return outline(points);
}

const fill = (d: string, color: string) => `<path d="${d}" fill="${color}"/>`;
const line = (d: string, color: string, width: number) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const dot = (x: number, y: number, r: number, color: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;

const EMBLEMS: Record<string, (ink: string, bg: string) => string> = {
  // Rome: the legion's eagle, wings raised.
  rome: (ink) =>
    dot(12, 4.8, 1.7, ink) +
    fill("M13.3 4.3L15.4 5.1L13.3 5.9Z", ink) +
    fill(mirrored([[12, 6.2], [13.6, 7.4], [15.2, 8], [21.6, 3.2], [20.6, 7], [22.6, 6.4], [20.6, 10], [22.2, 10.2], [18, 13.6], [14.6, 14], [15.4, 16.6], [17, 18.2], [14.2, 18], [13.2, 20.8], [12, 19]]), ink),
  // The Samnites: the bull of Italy.
  samnites: (ink, bg) =>
    fill(mirrored([[12, 8.4], [14.5, 8.2], [16.5, 7.2], [19, 5.6], [21.2, 3.2], [20.4, 7], [17.6, 9.2], [15.6, 10], [18.8, 10.6], [15.4, 12.4], [14.7, 16.5], [13.7, 19.8], [12, 20.6]]), ink) +
    dot(10.6, 18, 0.75, bg) + dot(13.4, 18, 0.75, bg) + dot(9.8, 12.2, 0.7, bg) + dot(14.2, 12.2, 0.7, bg),
  // Carthage: the sign of Tanit.
  carthage: (ink) =>
    dot(12, 5.6, 2.7, ink) +
    fill("M4.6 7.2h1.8v2.6h11.2V7.2h1.8v4.4H4.6Z", ink) +
    fill("M12 11.2L17.6 21H6.4Z", ink),
  // Macedon: the Vergina sun, sixteen rays.
  macedon: (ink) => fill(star(12, 12, 16, [10.6, 8.2], 4.4), ink) + dot(12, 12, 3, ink),
  // The Greeks: Athena's owl.
  greeks: (ink, bg) =>
    fill(mirrored([[12, 4.8], [14.8, 3.8], [17.6, 2.6], [17.3, 5.6], [18.3, 9], [18.1, 13.6], [16.6, 17.6], [14, 20.2], [12, 20.8]]), ink) +
    dot(9.3, 8.8, 2.4, bg) + dot(14.7, 8.8, 2.4, bg) + dot(9.3, 8.8, 1.1, ink) + dot(14.7, 8.8, 1.1, ink) +
    fill("M12 10.4L13 12L12 13.6L11 12Z", bg) +
    line("M9.5 15.5Q12 17.2 14.5 15.5", bg, 0.8),
  // The Seleucids: the anchor of Seleucus.
  seleucid: (ink) =>
    line("M12 4.4a1.8 1.8 0 1 0 0.01 0", ink, 1.6) +
    fill("M11.1 6.2h1.8v13h-1.8Z", ink) +
    fill("M7.4 7.6h9.2v1.7H7.4Z", ink) +
    line("M5.4 13.6Q6.4 20.4 12 20.4Q17.6 20.4 18.6 13.6", ink, 1.8) +
    fill("M3.6 15.2L5.4 11.6L7.2 15Z", ink) + fill("M16.8 15L18.6 11.6L20.4 15.2Z", ink),
  // Egypt: the ankh.
  ptolemaic: (ink) =>
    line("M12 10.6C9.6 9 8.8 6.8 9.4 5C10 3.4 14 3.4 14.6 5C15.2 6.8 14.4 9 12 10.6Z", ink, 2) +
    fill("M5.6 10.6h12.8v2H5.6Z", ink) +
    fill("M11 12.4h2l1 8.6h-4Z", ink),
  // The Gauls: the war-boar standard.
  arverni: (ink, bg) =>
    `<g transform="translate(12 12) scale(1.18) translate(-12.8 -12)">` +
    fill(outline([[2.8, 13.2], [3.4, 11.4], [6, 9.8], [7.4, 8], [8.8, 9.2], [10, 7.6], [11, 5.6], [12, 7.3], [13, 5.4], [14, 7.2], [15, 5.4], [16, 7.3], [17, 5.8], [17.8, 7.8], [19.6, 8.8], [21, 10.4], [22.8, 9.8], [22.2, 11.8], [21.4, 13.6], [20.6, 15], [20.6, 18.6], [19, 18.6], [18.6, 15.8], [15.8, 16], [14.2, 16], [10, 16], [9.6, 18.6], [8, 18.6], [7.6, 15.4], [5.2, 14.6], [4, 14.2]]), ink) +
    dot(6.4, 11.4, 0.65, bg) +
    line("M4.4 13.4Q4 11.8 5.2 11", bg, 0.7) +
    `</g>`,
  // Numidia: the horse of its famous cavalry.
  numidia: (ink, bg) =>
    fill(outline([[4, 15.6], [4.2, 13.6], [7, 10.2], [9, 7], [10.2, 4.4], [11, 6], [12, 3.6], [12.8, 6.2], [15, 6], [14.4, 7.4], [17, 8], [15.8, 9.2], [18.6, 10.4], [17, 11.6], [19.6, 13.6], [17.8, 14.2], [19.4, 20.6], [12.4, 20.6], [12.4, 17], [10.8, 15.2], [8.4, 16.8], [6, 17.2], [4.6, 16.8]]), ink) +
    dot(9.8, 9.3, 0.7, bg) + dot(5.3, 14.7, 0.55, bg),
  // The Germanic tribes: Tiwaz, the war god's rune.
  germani: (ink) => line("M12 21V3.6M6.2 9.6L12 3.6L17.8 9.6", ink, 2.6),
  // The Scythians: the horse-archer's bow.
  scythians: (ink) =>
    line("M8 3Q4.8 4.2 7.6 6.2Q14.4 9 11 12Q14.4 15 7.6 17.8Q4.8 19.8 8 21", ink, 2) +
    line("M8 3.2V20.8", ink, 0.7) +
    line("M3.6 12H19", ink, 1.2) +
    fill("M21.6 12L18.4 10.2V13.8Z", ink) +
    line("M3.6 12L2.6 10.6M3.6 12L2.6 13.4M5.2 12L4.2 10.6M5.2 12L4.2 13.4", ink, 0.8),
  // Thrace: the pelta, the light crescent shield of its peltasts.
  thrace: (ink, bg) =>
    fill("M2.6 6.6C2.6 15.8 7.8 20.4 12 20.4C16.2 20.4 21.4 15.8 21.4 6.6C18.8 9.4 15.6 10.2 13.6 8.8L12 11.4L10.4 8.8C8.4 10.2 5.2 9.4 2.6 6.6Z", ink) +
    dot(12, 15.2, 1.6, bg),
  // The Iberian tribes: the falcata, their curved sword.
  celtiberians: (ink) =>
    `<g transform="translate(12 12) scale(1.22) rotate(-38) translate(-12.6 -11.6)">` +
    fill("M6.6 10.9C10 10.4 13 12 16 10.2C18 9 20.2 8.4 23 9.6C21.2 11.6 18 13.6 14 13.9C11 14.1 8.4 13.3 6.6 13.1Z", ink) +
    fill("M5.8 9.8h1.1v4.4H5.8Z", ink) +
    fill("M2.2 11.2h3.8v1.8H2.2Z", ink) +
    line("M2.4 12.2Q0.8 11 1.6 9.4Q2.4 8.8 3.2 9.6", ink, 1.2) +
    `</g>`,
  // The Britons: the triskele.
  britons: (ink) => {
    const arm = "M12 12C12 7.8 16.4 5.6 18.6 8.6C20.2 11 17.6 13.6 15.6 12.2";
    return [0, 120, 240].map((a) => `<g transform="rotate(${a} 12 12.6)">${line(arm, ink, 2)}</g>`).join("") + dot(12, 12.6, 1.4, ink);
  },
  // Dacia: the draco, a wolf's head on a serpent's body.
  dacians: (ink, bg) =>
    line("M2.8 19.2C5.6 21.4 8 16.2 10.8 17.2C13.8 18.2 14.2 13.6 16.2 11.6", ink, 2.4) +
    fill(outline([[14.8, 11.4], [15.4, 7.6], [16.8, 5.2], [17.8, 7.2], [19.2, 7], [22.6, 8.4], [22.6, 9.6], [19.8, 10], [21.8, 11.6], [18.4, 11.9], [16.4, 12.8]]), ink) +
    dot(18.1, 8.4, 0.6, bg),
  // Pontus: the star and crescent of its kings.
  pontus: (ink) =>
    fill("M4.58 8A8 8 0 1 0 19.42 8A7.64 7.64 0 1 1 4.58 8Z", ink) +
    fill(star(12, 7.6, 8, [3.8], 1.6), ink),
};

/**
 * A faction's emblem as SVG for a 24 × 24 box, in `ink` on `bg` (the
 * faction's colour), or its initial when it has none.
 */
export function emblemOrInitial(factionId: string, initial: string, ink: string, bg: string): string {
  const draw = EMBLEMS[factionId];
  if (draw) return draw(ink, bg);
  return `<text x="12" y="13" text-anchor="middle" dominant-baseline="middle" fill="${ink}" font-family="Georgia, serif" font-size="15" font-weight="700">${initial.replace(/[<&"]/g, "")}</text>`;
}

/** A heraldic shield in a faction's colour bearing its emblem (or its initial), for the turn bar and the faction picker. */
export function factionShieldSvg(id: string, color: string, initial: string): string {
  const safe = color.replace(/[^#0-9a-fA-F]/g, "");
  return `
    <svg viewBox="0 0 40 46" aria-hidden="true">
      <path d="M3 3h34v17c0 12-8 19-17 23C11 39 3 32 3 20z" fill="${safe}" stroke="#1b252b" stroke-width="2.5"/>
      <path d="M6.5 6.5h27v13.5c0 9.5-6.2 15.3-13.5 18.8C12.7 35.3 6.5 29.5 6.5 20z" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1.2"/>
      <g transform="translate(8 8.4)">${emblemOrInitial(id, initial, contrastText(safe), safe)}</g>
    </svg>`;
}
