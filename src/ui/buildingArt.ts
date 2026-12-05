import type { BuildingType } from "@/data/buildings.js";

/** Small line drawings for each building, in the panel's colours. */
const ART: Record<BuildingType, string> = {
  government: `
    <path d="M8 24 L32 10 L56 24 Z" fill="var(--roof)"/>
    <rect x="10" y="24" width="44" height="4" fill="var(--stone)"/>
    ${[14, 23, 32, 41, 50].map((x) => `<rect x="${x - 2}" y="28" width="4" height="20" fill="var(--stone)"/>`).join("")}
    <rect x="8" y="48" width="48" height="4" fill="var(--stone)"/>
    <rect x="5" y="52" width="54" height="5" fill="var(--stone-dark)"/>`,
  barracks: `
    <path d="M6 30 L32 18 L58 30 Z" fill="var(--roof)"/>
    <rect x="9" y="30" width="46" height="22" fill="var(--wood)"/>
    <rect x="27" y="38" width="10" height="14" fill="var(--ink)"/>
    <path d="M15 36 L21 50 M21 36 L15 50" stroke="#b9c2c7" stroke-width="2"/>
    <ellipse cx="46" cy="43" rx="5" ry="7" fill="#c0392b" stroke="var(--stone)" stroke-width="1.5"/>
    <rect x="5" y="52" width="54" height="5" fill="var(--stone-dark)"/>`,
  archeryRange: `
    <rect x="4" y="52" width="56" height="5" fill="#8fa35a"/>
    <circle cx="40" cy="30" r="15" fill="#f1e3c4" stroke="var(--wood)" stroke-width="2"/>
    <circle cx="40" cy="30" r="10" fill="#c0392b"/>
    <circle cx="40" cy="30" r="5" fill="#f1e3c4"/>
    <path d="M38 52 L40 45 L42 52" stroke="var(--wood)" stroke-width="2" fill="none"/>
    <path d="M8 26 L34 30" stroke="var(--wood)" stroke-width="2"/>
    <path d="M34 30 L29 27 M34 30 L29 33" stroke="var(--wood)" stroke-width="1.5"/>`,
  stables: `
    <path d="M6 28 L32 14 L58 28 Z" fill="var(--roof)"/>
    <rect x="9" y="28" width="46" height="24" fill="var(--wood)"/>
    <rect x="15" y="34" width="14" height="18" fill="var(--ink)"/>
    <rect x="35" y="34" width="14" height="18" fill="var(--ink)"/>
    <path d="M15 40 H29 M35 40 H49" stroke="var(--wood)" stroke-width="2"/>
    <path d="M40 34 Q43 29 47 31 L46 36" fill="#6f4a2c"/>
    <rect x="5" y="52" width="54" height="5" fill="var(--stone-dark)"/>`,
  walls: `
    <path d="M6 56 V24 H12 V18 H18 V24 H24 V18 H30 V24 H34 V18 H40 V24 H46 V18 H52 V24 H58 V56 Z" fill="var(--stone)"/>
    <path d="M26 56 V42 A6 6 0 0 1 38 42 V56 Z" fill="var(--ink)"/>
    <path d="M6 34 H58 M6 45 H26 M38 45 H58" stroke="var(--stone-dark)" stroke-width="1.5"/>`,
  farms: `
    <path d="M4 50 L60 50 L52 36 L12 36 Z" fill="#8fa35a"/>
    <path d="M10 46 L54 46 M14 42 L50 42 M17 39 L47 39" stroke="#6b7f3c" stroke-width="1.5"/>
    <path d="M32 34 V14 M32 20 L25 13 M32 20 L39 13 M32 26 L24 19 M32 26 L40 19 M32 31 L26 25 M32 31 L38 25" stroke="#d9b24a" stroke-width="2.4" stroke-linecap="round"/>`,
  market: `
    <path d="M8 22 H56 L52 30 H12 Z" fill="var(--roof)"/>
    <path d="M16 22 L14 30 M26 22 L25 30 M38 22 L39 30 M48 22 L50 30" stroke="#f1e3c4" stroke-width="3"/>
    <rect x="14" y="30" width="3" height="22" fill="var(--wood)"/>
    <rect x="47" y="30" width="3" height="22" fill="var(--wood)"/>
    <rect x="12" y="40" width="40" height="5" fill="var(--wood)"/>
    <circle cx="22" cy="37" r="3" fill="#d9b24a"/><circle cx="31" cy="37" r="3" fill="#c0392b"/><circle cx="40" cy="37" r="3" fill="#8fa35a"/>
    <rect x="6" y="52" width="52" height="4" fill="var(--stone-dark)"/>`,
  mine: `
    <path d="M4 56 L24 18 L34 30 L42 22 L60 56 Z" fill="var(--stone-dark)"/>
    <path d="M24 18 L30 29 L27 30 Z M42 22 L47 32 L44 32 Z" fill="var(--stone)"/>
    <path d="M22 56 V42 A8 8 0 0 1 38 42 V56 Z" fill="var(--ink)"/>
    <path d="M21 56 V41 M39 56 V41 M20 41 H40" stroke="var(--wood)" stroke-width="3"/>
    <rect x="42" y="47" width="12" height="6" fill="var(--wood)"/>
    <circle cx="45" cy="54" r="2" fill="var(--ink)"/><circle cx="51" cy="54" r="2" fill="var(--ink)"/>
    <circle cx="45" cy="46" r="2" fill="#d9b24a"/><circle cx="50" cy="45.5" r="2.2" fill="#d9b24a"/>`,
  port: `
    <path d="M4 44 Q16 40 28 44 T52 44 T64 44 V60 H0 V44 Z" fill="#4f7f96"/>
    <path d="M6 50 Q14 47 22 50 M30 53 Q38 50 46 53" stroke="#9cc3d4" stroke-width="1.5" fill="none"/>
    <rect x="4" y="34" width="30" height="5" fill="var(--wood)"/>
    <path d="M8 39 V52 M18 39 V52 M28 39 V52" stroke="var(--wood)" stroke-width="3"/>
    <path d="M38 42 H60 L56 48 H42 Z" fill="var(--wood)"/>
    <path d="M49 42 V16" stroke="var(--wood)" stroke-width="2"/>
    <path d="M50 18 L60 38 H50 Z" fill="#f1e3c4"/>`,
  roads: `
    <path d="M22 60 L29 8 H35 L42 60 Z" fill="var(--stone)"/>
    <path d="M32 14 V20 M32 28 V36 M32 44 V54" stroke="var(--stone-dark)" stroke-width="2.5"/>
    <path d="M4 60 L22 60 L29 8 L4 30 Z M60 60 L42 60 L35 8 L60 30 Z" fill="#8fa35a"/>
    <path d="M48 52 V38 A4 4 0 0 1 56 38 V52 Z" fill="var(--stone)" stroke="var(--stone-dark)" stroke-width="1.2"/>`,
  temple: `
    <path d="M14 22 A18 12 0 0 1 50 22 Z" fill="var(--roof)"/>
    <rect x="12" y="22" width="40" height="3" fill="var(--stone)"/>
    ${[16, 24, 32, 40, 48].map((x) => `<rect x="${x - 1.5}" y="25" width="3" height="20" fill="var(--stone)"/>`).join("")}
    <rect x="10" y="45" width="44" height="3" fill="var(--stone)"/>
    <rect x="7" y="48" width="50" height="4" fill="var(--stone-dark)"/>
    <rect x="28" y="52" width="8" height="5" fill="var(--stone)"/>
    <path d="M32 52 Q28 47 31 43 Q32 46 33 44 Q36 48 32 52 Z" fill="#e0782f"/>
    <rect x="4" y="57" width="56" height="3" fill="var(--stone-dark)"/>`,
};

export function buildingSvg(building: BuildingType): string {
  return `<svg class="building-art" viewBox="0 0 64 64" aria-hidden="true">${ART[building]}</svg>`;
}
