/**
 * What the panel figures are drawn with: a painter whose calls on a 64 x 64
 * box (ground at y = 62) become an SVG string, and the colours they share.
 */
export interface Painter {
  /** An SVG path in the figure's 64 x 64 box. */
  path(d: string, fill: string | null, stroke?: string | null, width?: number): void;
  circle(cx: number, cy: number, r: number, fill: string | null, stroke?: string | null, width?: number): void;
  ellipse(cx: number, cy: number, rx: number, ry: number, fill: string, stroke?: string | null, width?: number): void;
  line(x1: number, y1: number, x2: number, y2: number, stroke: string, width: number): void;
}

export const INK = "#1b252b";
export const SKIN = "#e3c29b";
export const SKIN_SHADE = "#c9a47c";
export const BRONZE = "#c39a52";
export const BRONZE_SHADE = "#8f6c34";
export const IRON = "#c9ccd1";
export const WOOD = "#7d5530";
export const LEATHER = "#5a3e26";
export const LEGS = "#2f3a40";
export const BOOTS = "#3b2c1e";
export const SEA_LINE = "#5f8ea3";
export const HAIR = "#5b3b22";
export const HORSE = "#7a5232";
export const HORSE_SHADE = "#5e3d24";
export const MANE = "#2f2219";
export const STRING = "#efe6cf";
export const SCOUT_CLOAK = "#3f3529";
export const ROBE = "#ece4d2";
export const PARCHMENT = "#e8d9a8";
export const SHADOW = "rgba(0, 0, 0, 0.22)";

/** Lightens (amount > 0) or darkens (amount < 0) a hex color. */
export function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const channel = (c: number) => Math.round(Math.min(255, Math.max(0, amount < 0 ? c * (1 + amount) : c + (255 - c) * amount)));
  const r = channel((n >> 16) & 255);
  const g = channel((n >> 8) & 255);
  const b = channel(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

/** Runs a drawing and returns it as an inline SVG string. */
export function svgOf(draw: (painter: Painter) => void, className: string): string {
  const parts: string[] = [];
  const attrs = (fill: string | null, stroke?: string | null, width?: number) =>
    `fill="${fill ?? "none"}"${stroke ? ` stroke="${stroke}" stroke-width="${width ?? 1}"` : ""} stroke-linecap="round" stroke-linejoin="round"`;
  const painter: Painter = {
    path: (d, fill, stroke, width) => parts.push(`<path d="${d}" ${attrs(fill, stroke, width)}/>`),
    circle: (cx, cy, r, fill, stroke, width) => parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" ${attrs(fill, stroke, width)}/>`),
    ellipse: (cx, cy, rx, ry, fill, stroke, width) =>
      parts.push(`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" ${attrs(fill, stroke, width)}/>`),
    line: (x1, y1, x2, y2, stroke, width) =>
      parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${attrs(null, stroke, width)}/>`),
  };
  draw(painter);
  return `<svg class="${className}" viewBox="0 -4 64 68" overflow="visible" aria-hidden="true">${parts.join("")}</svg>`;
}
