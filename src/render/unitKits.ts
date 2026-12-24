import { inRoster, type Culture, type RosterUnit } from "@/data/cultures.js";
import type { Land } from "@/data/lands.js";
import type { Tier, UnitType } from "@/data/units.js";
import {
  BOOTS, BRONZE, BRONZE_SHADE, HAIR, HORSE, HORSE_SHADE, INK, IRON, LEATHER, LEGS, MANE, SHADOW, SKIN, SKIN_SHADE, STRING, WOOD,
  shade, type Painter,
} from "@/render/painter.js";

/**
 * Each culture's own units for the panels, dressed from shared parts: a
 * helmet, a shield, a weapon, armour and legwear (KITS says who wears what).
 * Everyone wears his faction's colour somewhere large: tunic, shield, crest
 * or cloak; mercenaries only on their shields, crests and cloaks. Militia look the same everywhere, so they aren't here.
 */

type Helmet =
  | "hair" | "fairHair" | "headband" | "feather" | "turban" | "wolfskin" | "feltHat" | "hunterCap" | "pointedCap" | "sinewCap"
  | "feathered" | "plumed" | "legion" | "phrygian" | "phrygianCrest" | "brimmed" | "attic" | "atticCrest" | "conical" | "conicalPlume"
  | "celticHelmet" | "wingedHelmet" | "corinthian";
type Shield =
  | "ovalScutum" | "tallScutum" | "roundSmall" | "roundBronze" | "sunburst" | "silver" | "thureos" | "crescentMoon" | "caetra" | "hide"
  | "celticLong" | "celticSwirl" | "pelta" | "buckler";
type Weapon = "spear" | "pike" | "shortSword" | "longSword" | "falcata" | "falx" | "javelin" | "sling" | "bow" | "recurve";
type Armour = "none" | "bare" | "pectoral" | "disc" | "linen" | "mail" | "banded" | "scale" | "bronze";
type Legs = "bare" | "greaves" | "trousers" | "checked";

interface Kit {
  helmet: Helmet;
  weapon: Weapon;
  armour: Armour;
  legs: Legs;
  shield?: Shield;
  cloak?: "plain" | "checked" | "patterned";
  /** The tunic, if not in the faction's colour: white with a coloured border, a paler shade, or a mercenary's undyed wool. */
  tunic?: "white" | "pale" | "undyed";
}

interface RiderKit {
  helmet: Helmet;
  weapon: "lance" | "javelin" | "longLance";
  armour: Armour;
  legs: Legs;
  shield?: "round" | "oval" | "pelta" | "hide";
  cloak?: boolean;
  /** What the horse carries: a cloth in the faction's colour, a spotted hide, nothing, or its own scale armour. */
  tack: "cloth" | "hide" | "none" | "armoured";
  horse: "bay" | "grey" | "black" | "dun";
  /** A mercenary's undyed tunic, instead of one in the faction's colour. */
  undyed?: boolean;
}

type FootUnit = Exclude<RosterUnit, "militia" | "cavalry">;

const KITS: Record<Culture, { foot: Record<FootUnit, Partial<Record<Tier, Kit>>>; cavalry: Partial<Record<Tier, RiderKit>> }> = {
  roman: {
    foot: {
      spearmen: {
        2: { helmet: "plumed", weapon: "spear", armour: "mail", legs: "bare", shield: "ovalScutum" },
        3: { helmet: "atticCrest", weapon: "spear", armour: "bronze", legs: "greaves", shield: "ovalScutum", cloak: "plain" },
      },
      swordsmen: {
        1: { helmet: "feathered", weapon: "shortSword", armour: "pectoral", legs: "bare", shield: "ovalScutum" },
        2: { helmet: "plumed", weapon: "shortSword", armour: "mail", legs: "greaves", shield: "ovalScutum" },
        3: { helmet: "legion", weapon: "shortSword", armour: "banded", legs: "greaves", shield: "tallScutum", cloak: "plain" },
      },
      skirmishers: { 1: { helmet: "wolfskin", weapon: "javelin", armour: "none", legs: "bare", shield: "roundSmall", tunic: "pale" } },
      archers: {
        1: { helmet: "hair", weapon: "bow", armour: "none", legs: "bare" },
        2: { helmet: "conical", weapon: "recurve", armour: "mail", legs: "trousers" },
      },
    },
    cavalry: { 1: { helmet: "plumed", weapon: "lance", armour: "mail", legs: "bare", shield: "round", tack: "cloth", horse: "bay" } },
  },
  hellenistic: {
    foot: {
      spearmen: {
        1: { helmet: "feltHat", weapon: "pike", armour: "none", legs: "bare", shield: "roundSmall" },
        2: { helmet: "phrygian", weapon: "pike", armour: "linen", legs: "greaves", shield: "sunburst" },
        3: { helmet: "phrygianCrest", weapon: "pike", armour: "bronze", legs: "greaves", shield: "silver", cloak: "plain" },
      },
      swordsmen: {
        1: { helmet: "brimmed", weapon: "shortSword", armour: "none", legs: "bare", shield: "thureos" },
        2: { helmet: "atticCrest", weapon: "shortSword", armour: "mail", legs: "greaves", shield: "thureos" },
      },
      skirmishers: { 1: { helmet: "headband", weapon: "javelin", armour: "none", legs: "bare", shield: "hide", tunic: "pale" } },
      archers: {
        2: { helmet: "attic", weapon: "bow", armour: "linen", legs: "bare" },
        3: { helmet: "atticCrest", weapon: "recurve", armour: "bronze", legs: "greaves", shield: "buckler", cloak: "plain" },
      },
    },
    cavalry: {
      1: { helmet: "feltHat", weapon: "javelin", armour: "none", legs: "bare", tack: "cloth", horse: "dun" },
      2: { helmet: "brimmed", weapon: "longLance", armour: "linen", legs: "bare", cloak: true, tack: "cloth", horse: "bay" },
      3: { helmet: "atticCrest", weapon: "longLance", armour: "bronze", legs: "greaves", cloak: true, tack: "hide", horse: "black" },
    },
  },
  punic: {
    foot: {
      spearmen: {
        1: { helmet: "conical", weapon: "spear", armour: "none", legs: "bare", shield: "roundBronze" },
        2: { helmet: "conicalPlume", weapon: "spear", armour: "linen", legs: "greaves", shield: "crescentMoon", cloak: "plain" },
      },
      swordsmen: { 2: { helmet: "sinewCap", weapon: "falcata", armour: "disc", legs: "bare", shield: "caetra", tunic: "white" } },
      skirmishers: {
        1: { helmet: "feather", weapon: "javelin", armour: "none", legs: "bare", shield: "hide" },
        2: { helmet: "headband", weapon: "sling", armour: "none", legs: "bare", tunic: "white" },
      },
      archers: { 1: { helmet: "turban", weapon: "bow", armour: "none", legs: "bare" } },
    },
    cavalry: {
      1: { helmet: "hair", weapon: "javelin", armour: "none", legs: "bare", shield: "hide", tack: "none", horse: "dun" },
      2: { helmet: "conical", weapon: "lance", armour: "linen", legs: "bare", shield: "round", tack: "cloth", horse: "bay" },
      3: { helmet: "conicalPlume", weapon: "lance", armour: "bronze", legs: "greaves", shield: "round", cloak: true, tack: "hide", horse: "grey" },
    },
  },
  celtic: {
    foot: {
      spearmen: { 1: { helmet: "hair", weapon: "spear", armour: "none", legs: "checked", shield: "celticLong" } },
      swordsmen: {
        1: { helmet: "fairHair", weapon: "longSword", armour: "bare", legs: "checked", shield: "celticLong" },
        2: { helmet: "celticHelmet", weapon: "longSword", armour: "none", legs: "checked", shield: "celticSwirl", cloak: "checked" },
        3: { helmet: "wingedHelmet", weapon: "longSword", armour: "mail", legs: "checked", shield: "celticSwirl", cloak: "checked" },
      },
      skirmishers: {
        1: { helmet: "fairHair", weapon: "javelin", armour: "none", legs: "checked", shield: "hide", tunic: "pale" },
        2: { helmet: "celticHelmet", weapon: "javelin", armour: "none", legs: "checked", shield: "roundSmall", cloak: "checked" },
      },
      archers: { 1: { helmet: "hunterCap", weapon: "bow", armour: "none", legs: "checked" } },
    },
    cavalry: {
      1: { helmet: "fairHair", weapon: "lance", armour: "none", legs: "checked", shield: "oval", tack: "cloth", horse: "dun" },
      2: { helmet: "wingedHelmet", weapon: "lance", armour: "mail", legs: "checked", shield: "oval", cloak: true, tack: "cloth", horse: "grey" },
    },
  },
  thracian: {
    foot: {
      spearmen: { 1: { helmet: "pointedCap", weapon: "spear", armour: "none", legs: "trousers", shield: "pelta", cloak: "patterned" } },
      swordsmen: {
        2: { helmet: "pointedCap", weapon: "falx", armour: "bare", legs: "trousers" },
        3: { helmet: "phrygian", weapon: "falx", armour: "scale", legs: "trousers", cloak: "patterned" },
      },
      skirmishers: {
        1: { helmet: "pointedCap", weapon: "javelin", armour: "none", legs: "trousers", shield: "hide" },
        2: { helmet: "phrygian", weapon: "javelin", armour: "none", legs: "greaves", shield: "pelta", cloak: "patterned" },
        3: { helmet: "phrygianCrest", weapon: "javelin", armour: "bronze", legs: "greaves", shield: "pelta", cloak: "patterned" },
      },
      archers: { 1: { helmet: "pointedCap", weapon: "recurve", armour: "none", legs: "trousers" } },
    },
    cavalry: {
      1: { helmet: "pointedCap", weapon: "javelin", armour: "none", legs: "trousers", shield: "pelta", tack: "cloth", horse: "dun" },
      2: { helmet: "phrygian", weapon: "longLance", armour: "scale", legs: "trousers", tack: "cloth", horse: "bay" },
      3: { helmet: "phrygianCrest", weapon: "longLance", armour: "scale", legs: "trousers", cloak: true, tack: "armoured", horse: "black" },
    },
  },
};

/** Mercenaries, by the land they're from and their tier (data/lands.ts): dressed as they came, in undyed wool, with their employer's colour on shield, crest and cloak. */
const MERCENARY_KITS: Record<Land, Record<Tier, Kit | RiderKit>> = {
  italy: {
    1: { helmet: "corinthian", weapon: "spear", armour: "linen", legs: "greaves", shield: "roundBronze", tunic: "undyed" },
    2: { helmet: "attic", weapon: "shortSword", armour: "disc", legs: "greaves", shield: "ovalScutum", tunic: "undyed" },
    3: { helmet: "atticCrest", weapon: "javelin", armour: "bronze", legs: "greaves", shield: "round", cloak: true, tack: "cloth", horse: "grey", undyed: true },
  },
  iberia: {
    1: { helmet: "sinewCap", weapon: "javelin", armour: "none", legs: "bare", shield: "round", tack: "cloth", horse: "bay", undyed: true },
    2: { helmet: "headband", weapon: "sling", armour: "none", legs: "bare", cloak: "plain", tunic: "undyed" },
    3: { helmet: "plumed", weapon: "falcata", armour: "mail", legs: "greaves", shield: "caetra", cloak: "plain", tunic: "undyed" },
  },
  north: {
    1: { helmet: "fairHair", weapon: "longSword", armour: "none", legs: "checked", shield: "celticLong", tunic: "undyed" },
    2: { helmet: "celticHelmet", weapon: "lance", armour: "none", legs: "checked", shield: "oval", tack: "cloth", horse: "dun", undyed: true },
    3: { helmet: "wingedHelmet", weapon: "spear", armour: "bare", legs: "checked", shield: "celticSwirl", cloak: "checked" },
  },
  greece: {
    1: { helmet: "corinthian", weapon: "spear", armour: "linen", legs: "greaves", shield: "roundBronze", tunic: "undyed" },
    2: { helmet: "brimmed", weapon: "javelin", armour: "none", legs: "bare", shield: "roundSmall", cloak: "plain", tunic: "undyed" },
    3: { helmet: "attic", weapon: "recurve", armour: "bronze", legs: "greaves", shield: "buckler", cloak: "plain", tunic: "undyed" },
  },
  danube: {
    1: { helmet: "pointedCap", weapon: "javelin", armour: "none", legs: "trousers", shield: "pelta", tunic: "undyed" },
    2: { helmet: "pointedCap", weapon: "recurve", armour: "scale", legs: "trousers", tunic: "undyed" },
    3: { helmet: "conicalPlume", weapon: "longLance", armour: "scale", legs: "trousers", cloak: true, tack: "armoured", horse: "black", undyed: true },
  },
  east: {
    1: { helmet: "phrygian", weapon: "javelin", armour: "none", legs: "trousers", shield: "pelta", tack: "cloth", horse: "dun", undyed: true },
    2: { helmet: "conicalPlume", weapon: "recurve", armour: "linen", legs: "trousers", tunic: "undyed" },
    3: { helmet: "wingedHelmet", weapon: "longSword", armour: "mail", legs: "checked", shield: "thureos", cloak: "plain", tunic: "undyed" },
  },
  africa: {
    1: { helmet: "headband", weapon: "javelin", armour: "none", legs: "bare", shield: "hide", tack: "none", horse: "dun", undyed: true },
    2: { helmet: "feather", weapon: "bow", armour: "linen", legs: "bare", tunic: "undyed" },
    3: { helmet: "conicalPlume", weapon: "javelin", armour: "linen", legs: "greaves", shield: "hide", cloak: "plain", tunic: "undyed" },
  },
};

const UNDYED = "#a08d72";
const FAIR = "#c08a3e";
const LINEN = "#ebe3cf";
const LINEN_SHADE = "#bfb395";
const MAIL = "#9ea4aa";
const MAIL_SHADE = "#6f767c";
const FUR = "#8a7a66";
const FUR_SHADE = "#64574a";
const SILVER = "#e3e8ec";
const HIDE = "#a98658";
const CLOTH = "#6d6a4f";

const isLand = (dress: Culture | Land): dress is Land => dress in MERCENARY_KITS;

/** Draws a unit in its culture's kit, or a mercenary's. False if there's none for it: militia, bodyguards, and tiers outside the culture's roster. */
export function drawCultureUnit(p: Painter, culture: Culture | Land, unit: UnitType, tier: Tier, color: string): boolean {
  if (unit === "militia" || unit === "bodyguard") return false;
  if (isLand(culture)) {
    const kit = MERCENARY_KITS[culture][tier];
    if ("tack" in kit) drawRider(p, kit, color);
    else drawFoot(p, kit, color);
    return true;
  }
  if (!inRoster(culture, unit, tier)) return false;
  if (unit === "cavalry") {
    const kit = KITS[culture].cavalry[tier];
    if (!kit) return false;
    drawRider(p, kit, color);
    return true;
  }
  const kit = KITS[culture].foot[unit][tier];
  if (!kit) return false;
  drawFoot(p, kit, color);
  return true;
}

// ---- A man on foot --------------------------------------------------------

/** A foot soldier facing right: what's behind him, his body, his head, then his weapon arm and shield. */
function drawFoot(p: Painter, kit: Kit, color: string): void {
  p.ellipse(32, 61.5, 14, 2.6, SHADOW);
  if (kit.cloak) drawCloak(p, kit.cloak, color);
  behind(p, kit.weapon);
  drawLegs(p, kit.legs, color);
  drawTorso(p, kit, color);
  p.path("M29.5 22 L34.5 22 L34 26 L30 26 Z", SKIN_SHADE, null);
  p.circle(32, 16.5, 6.6, SKIN, INK, 1.4);
  drawHelmet(p, kit.helmet, color);
  drawWeapon(p, kit.weapon);
  if (kit.shield) drawShield(p, kit.shield, color);
}

function drawCloak(p: Painter, kind: "plain" | "checked" | "patterned", color: string): void {
  const base = kind === "patterned" ? LINEN : shade(color, -0.38);
  p.path("M23 24 Q16 42 14.5 55 L24 54 L41 54 L47.5 53 Q45 38 41 24 Z", base, INK, 1.2);
  if (kind === "checked") {
    for (const y of [32, 39, 46, 52]) p.line(18.5 - (y - 32) * 0.16, y, 44 + (y - 32) * 0.14, y, shade(color, 0.35), 0.9);
    for (const x of [17.5, 20.5, 43, 45]) p.line(x, 50, x + (x < 32 ? 3 : -2), 34, shade(color, 0.35), 0.9);
  }
  if (kind === "patterned") {
    p.path("M15.2 49 L18 46 L20.5 49.5 L23 46 L25 49 M41 49 L43.5 46 L46 49.4", null, color, 1.8);
    p.path("M17.5 39 L19.5 36 L21.5 39 M42.5 38 L44 35 L45 38", null, color, 1.6);
  }
}

/** What stands or hangs behind him: a spear's shaft, a quiver, spare javelins. */
function behind(p: Painter, weapon: Weapon): void {
  if (weapon === "spear") {
    p.line(47, 4, 47, 60, WOOD, 2.4);
    p.path("M47 -3 L50 6.5 L47 9 L44 6.5 Z", IRON, INK, 1.1);
  } else if (weapon === "pike") {
    // Too long for the card: it runs off the top, held in both hands.
    p.line(43, 60, 52.5, -4, WOOD, 2.6);
    p.path("M42.4 61.5 L43.4 54 L45 54.4 L44.4 61 Z", BRONZE, INK, 0.8);
  } else if (weapon === "bow" || weapon === "recurve") {
    p.path("M19 20 L25 18.5 L27.5 40 L22 41.5 Z", LEATHER, INK, 1.2);
    p.path("M19.5 19.5 L18 14.5 L20.5 15 Z M22 19 L21.5 13.5 L24 14.5 Z", LINEN, INK, 0.8);
  } else if (weapon === "javelin") {
    p.line(15, 50, 25.5, 4, WOOD, 1.6);
    p.line(18, 50.5, 28.5, 5, WOOD, 1.6);
    p.path("M25.5 4 L26.6 -0.5 L27 4.6 Z M28.5 5 L29.6 0.5 L30 5.6 Z", IRON, INK, 0.6);
  }
}

function drawLegs(p: Painter, legs: Legs, color: string): void {
  const left = "M26 46 L24.5 59 L29 59 L30 46 Z";
  const right = "M34 46 L36 59 L40.5 59 L38.5 46 Z";
  const fill = legs === "trousers" ? CLOTH : legs === "checked" ? shade(color, 0.45) : SKIN;
  p.path(left, fill, INK, 1.2);
  p.path(right, fill, INK, 1.2);
  if (legs === "checked") {
    const dark = shade(color, -0.35);
    p.path("M25.6 50.5 L29.6 50.5 M25 54.5 L29.3 54.5 M34.7 50.5 L39.2 50.5 M35.3 54.5 L39.8 54.5 M27.6 48 L27 58 M36.6 48 L38 58", null, dark, 0.9);
  } else if (legs === "greaves") {
    p.path("M25.3 51.5 L29.6 51.5 L29 58.5 L24.6 58.5 Z", BRONZE, INK, 0.9);
    p.path("M34.8 51.5 L39.3 51.5 L40.3 58.5 L36 58.5 Z", BRONZE, INK, 0.9);
  } else if (legs === "bare") {
    p.path("M25.2 53 L29.4 55 M25 56 L29.2 53.6 M35.2 53 L39.8 55 M35.6 56 L39.6 53.6", null, LEATHER, 0.8);
  }
  p.path("M23.5 58 Q23.5 61 26.5 61 L30 61 L29.5 58 Z", BOOTS, INK, 1);
  p.path("M35.5 58 L35.5 61 L41.5 61 Q42 58 40 58 Z", BOOTS, INK, 1);
}

function drawTorso(p: Painter, kit: Kit, color: string): void {
  const outline = "M21.5 27 Q32 22.5 42.5 27 L44.5 48 Q32 50.5 19.5 48 Z";
  const cloth = kit.tunic === "white" ? LINEN : kit.tunic === "pale" ? shade(color, 0.35) : kit.tunic === "undyed" ? UNDYED : color;
  p.path(outline, cloth, INK, 1.6);
  p.path("M33 24 Q38.5 24.6 42.5 27 L44.5 48 Q39 49.4 34 49.6 Z", shade(cloth, -0.18), null);
  if (kit.tunic === "white") p.path("M19.8 45 Q32 47.4 44.2 45 L44.5 48 Q32 50.5 19.5 48 Z", color, null);
  p.path(outline, null, INK, 1.6);
  if (kit.armour === "bare") {
    // Stripped to the waist, his colours below the belt
    p.path("M21.5 27 Q32 22.5 42.5 27 L43.4 41 Q32 43 20.6 41 Z", SKIN, INK, 1.4);
    p.path("M26.5 32 Q29.5 34 32 32 Q34.5 34 37.5 32 M32 33 L32 39", null, SKIN_SHADE, 1.1);
  } else drawArmour(p, kit.armour, 32, 24.5, 21, 15.5, color);
  p.path("M20.8 40 Q32 42 43.4 40 L43.6 43 Q32 45 20.6 43 Z", LEATHER, INK, 1);
}

/** Body armour, top centre at (x, y): fits a man on foot or, narrower, a rider. */
function drawArmour(p: Painter, kind: Armour, x: number, y: number, width: number, height: number, color: string): void {
  if (kind === "none" || kind === "bare") return;
  const w = width / 2;
  if (kind === "pectoral" || kind === "disc") {
    p.path(`M${x - w * 0.7} ${y + 1} L${x + w * 0.7} ${y + height} M${x + w * 0.7} ${y + 1} L${x - w * 0.7} ${y + height}`, null, LEATHER, 1.6);
    if (kind === "disc") {
      p.circle(x + 2, y + height * 0.48, 4.2, BRONZE, INK, 1);
      p.circle(x + 2, y + height * 0.48, 1.7, null, BRONZE_SHADE, 1);
    } else p.path(`M${x - 2.5} ${y + 3.5} L${x + 6} ${y + 3.5} L${x + 6} ${y + 11} L${x - 2.5} ${y + 11} Z`, BRONZE, INK, 1);
    return;
  }
  const d = `M${x - w} ${y + 2} Q${x} ${y - 2} ${x + w} ${y + 2} L${x + w + 1} ${y + height} Q${x} ${y + height + 2} ${x - w - 1} ${y + height} Z`;
  const fill = { linen: LINEN, mail: MAIL, banded: IRON, scale: BRONZE, bronze: BRONZE }[kind];
  p.path(d, fill, INK, 1.2);
  const row = (t: number) => y + height * t;
  if (kind === "mail") for (const t of [0.25, 0.5, 0.75]) p.path(`M${x - w + 1} ${row(t)} Q${x} ${row(t) + 1.6} ${x + w - 1} ${row(t)}`, null, MAIL_SHADE, 0.9);
  if (kind === "banded") for (const t of [0.24, 0.44, 0.64, 0.84]) p.path(`M${x - w} ${row(t)} Q${x} ${row(t) + 1.8} ${x + w} ${row(t)}`, null, INK, 0.9);
  if (kind === "scale") {
    for (const t of [0.22, 0.44, 0.66, 0.88]) {
      let scales = `M${x - w + 0.5} ${row(t)}`;
      const n = Math.round(width / 3.4);
      for (let i = 0; i < n; i++) scales += ` q${(width - 1) / n / 2} 3 ${(width - 1) / n} 0`;
      p.path(scales, null, BRONZE_SHADE, 0.9);
    }
  }
  if (kind === "linen") {
    // Stiff linen: shoulder flaps tied at the chest, a coloured band, and strips over the hips
    p.path(`M${x - w * 0.75} ${y + 0.6} L${x - w * 0.3} ${row(0.42)} M${x + w * 0.75} ${y + 0.6} L${x + w * 0.3} ${row(0.42)}`, null, LINEN_SHADE, 1.4);
    p.path(`M${x - w - 0.4} ${row(0.56)} Q${x} ${row(0.66)} ${x + w + 0.4} ${row(0.56)}`, null, color, 2);
    for (const t of [-0.66, -0.33, 0, 0.33, 0.66]) p.line(x + w * t, row(0.78), x + w * t, row(1.02), LINEN_SHADE, 1);
  }
  if (kind === "bronze") {
    p.path(`M${x} ${y + 1} L${x} ${y + height - 1}`, null, BRONZE_SHADE, 1);
    p.path(`M${x - w + 2} ${row(0.45)} Q${x - w / 2} ${row(0.62)} ${x - 0.5} ${row(0.45)} M${x + 0.5} ${row(0.45)} Q${x + w / 2} ${row(0.62)} ${x + w - 2} ${row(0.45)}`, null, BRONZE_SHADE, 0.9);
  }
}

// ---- Heads ----------------------------------------------------------------

/** Headgear for a head of radius 6.6 centred on (32, 16.5), facing right. */
function drawHelmet(p: Painter, kind: Helmet, color: string): void {
  const hair = (fill: string) => p.path("M25.4 16 Q25.5 9 32 9 Q38.6 9 38.6 15.5 Q36 12.5 32.5 13.2 Q28.5 12.6 25.4 16 Z", fill, INK, 1.1);
  const bowl = (fill: string) => p.path("M25 17 Q25 8.6 32 8.4 Q39.2 8.6 39.2 15.5 L37 15.5 L36.5 13.5 L27.5 13.5 L27 21 L25 20 Z", fill, INK, 1.2);
  const cheek = (fill: string) => p.path("M29.5 13.5 L33 13.5 L33.6 18.5 L31.6 21.5 L29.6 18 Z", fill, INK, 0.8);
  switch (kind) {
    case "hair":
      hair(HAIR);
      break;
    case "fairHair":
      // Long fair hair and a moustache
      p.path("M25 15.5 Q22 20 23.5 25 L28 24 L27.5 15 Z", FAIR, INK, 1);
      hair(FAIR);
      p.path("M33.5 19.4 Q36 18.4 38 21.4 Q35.5 20.8 33.5 21 Z", FAIR, INK, 0.6);
      break;
    case "headband":
      hair(HAIR);
      p.path("M25.5 14.2 Q32 11.2 38.6 13.6 L38.6 15.4 Q32 13 25.4 16 Z", color, INK, 0.8);
      break;
    case "feather":
      p.path("M28 10 Q22.5 4 23.5 -2 Q29 1.5 30.5 9 Z", "#f3efe4", INK, 0.9);
      hair(MANE);
      p.path("M25.5 14.2 Q32 11.2 38.6 13.6 L38.6 15.4 Q32 13 25.4 16 Z", color, INK, 0.8);
      break;
    case "turban":
      p.path("M24.5 14.5 Q23.5 6.5 32 6 Q40.5 6.5 39.5 14.5 Q32 11 24.5 14.5 Z", LINEN, INK, 1.2);
      p.path("M25 11 Q32 6.5 39 11.5 M26.5 8.3 Q33 6.8 38 13", null, color, 1.2);
      p.path("M25 14 Q22 19 23.5 25 L27 23.5 L27 14 Z", LINEN, INK, 1);
      break;
    case "wolfskin":
      // A wolf's head over his own, its pelt down his back
      p.path("M25 13 Q19.5 22 20.5 33 L27.5 30 L28 15 Z", FUR, INK, 1.1);
      p.path("M24.8 16.5 Q24 7.5 31.5 7 L40.5 9.6 L42 12.6 L38.5 13.8 Q31 12 24.8 16.5 Z", FUR, INK, 1.2);
      p.path("M26.5 8.8 L26.2 3.6 L30 7.2 Z M31 7.2 L32.4 2.8 L34.6 7.8 Z", FUR_SHADE, INK, 1);
      p.circle(36, 10.4, 0.8, INK, null);
      p.path("M37 13.4 L37.7 15.2 L38.4 13.6 M39.4 13 L40.1 14.6 L40.8 12.8", null, "#f3efe4", 0.9);
      break;
    case "feltHat":
      // A flat, wide felt cap
      p.path("M26 11.5 Q25.5 6 32 6 Q38.5 6 38 11.5 Z", "#b89a6d", INK, 1.1);
      p.path("M22 13 Q22.5 10 32 9.8 Q41.5 10 42 13 Q32 15.6 22 13 Z", "#cdb083", INK, 1.2);
      p.path("M26 10.6 Q32 9 38 10.6", null, color, 1.5);
      break;
    case "hunterCap":
      p.path("M25 16.5 Q23.5 8 32 7.4 Q40 8 39.5 14.8 Q32 12 25 16.5 Z", FUR, INK, 1.2);
      p.path("M26 14.5 L25 18.5 L27.5 16 L28.5 18 L30 14 Z", FUR_SHADE, INK, 0.7);
      p.path("M27 9 Q23.5 3.5 26.5 -1.5 Q29 3.5 29.6 8.2 Z", color, INK, 0.9);
      break;
    case "pointedCap":
      // A soft cap, its peak falling forward, flaps at the neck
      p.path("M25 14 Q21.5 20 23 25.5 L27.5 24 L27.5 14 Z", shade(color, -0.2), INK, 1);
      p.path("M24.8 16 Q23 5.5 31 2.4 Q38.5 0.4 41.4 6.4 Q38 5.2 37.6 7.6 Q39.6 10.6 39.2 14.6 Q32 11.4 24.8 16 Z", color, INK, 1.2);
      p.path("M25 13.6 Q32 9.6 39 12.4", null, shade(color, 0.5), 1.3);
      break;
    case "sinewCap":
      p.path("M25 17 Q24.5 8.4 32 8.2 Q39.5 8.4 39.2 14.5 Q32 12 27.6 14 L27.4 21 L25 20.5 Z", HIDE, INK, 1.2);
      p.path("M25 13 Q22.5 2 32 2 Q39 2.2 40 7.4 Q36 5.8 32 8 Q27.5 8.4 25 13 Z", color, INK, 1);
      break;
    case "feathered":
      // Three tall feathers on a bronze bowl
      p.path("M28.5 8.8 Q25.6 1 27.4 -3.4 Q30.2 1 30.6 8.4 Z M31 8.4 Q30.6 0 32.6 -3.8 Q34.6 0 33.4 8.4 Z M34 8.6 Q35.6 1 38.4 -2.6 Q38.8 3 36 9.2 Z", shade(color, 0.3), INK, 0.9);
      bowl(BRONZE);
      cheek(BRONZE);
      break;
    case "plumed":
      // A bronze bowl with a horsehair tail from its knob
      p.path("M31.5 6.5 Q24 1 21.5 9 Q20.6 14 22.6 18 Q23.6 10 29 8.6 Z", color, INK, 1);
      bowl(BRONZE);
      cheek(BRONZE);
      p.circle(32, 7, 1.7, BRONZE, INK, 0.9);
      break;
    case "legion":
      // Iron, with a brow band, a neck guard, and a tall crest front to back
      p.path("M23.5 11.5 Q23.5 -2.5 34 -1.6 Q41.6 -0.6 41 7 Q36.6 4.4 32 6.6 Q26.5 7 23.5 11.5 Z", color, INK, 1.1);
      bowl(IRON);
      p.path("M25 18 L21 21 L25.4 22.4 Z", IRON, INK, 1);
      cheek(IRON);
      p.path("M27 12.6 Q33 10.8 39.4 12.8", null, BRONZE, 1.8);
      break;
    case "phrygian":
    case "phrygianCrest":
      if (kind === "phrygianCrest") p.path("M24 14 Q19.5 -2 33 -3.6 Q41 -3.4 42.6 3 Q36 -0.2 31.5 3.6 Q26 6 24 14 Z", color, INK, 1.1);
      p.path("M25 18 Q23.6 6.6 31.4 3 Q38 1 40.6 6 Q37.4 5.6 37.4 8 Q39.6 11 39.2 15.5 L37 15.5 L36.5 13.4 L27.6 13.4 L27.2 21 L25 20 Z", BRONZE, INK, 1.2);
      p.path("M27 13 Q32 10.6 37.6 12.4", null, BRONZE_SHADE, 1);
      cheek(BRONZE);
      break;
    case "brimmed":
      p.path("M26 12.5 Q25.6 5.4 32.4 5.2 Q38.6 5.4 38.4 12.5 Z", BRONZE, INK, 1.2);
      p.path("M22 16.6 Q24 11 32.4 10.8 Q41 11 43 14.6 Q32 13 22 16.6 Z", BRONZE, INK, 1.2);
      p.path("M32.2 5.4 Q28 0 23.6 3.4 Q28 3.4 30.6 6 Z", color, INK, 0.9);
      break;
    case "attic":
    case "atticCrest":
      if (kind === "atticCrest") p.path("M22.6 15 Q20.6 -1.6 33 -2.6 Q42.4 -2 41.6 6.6 Q37 4.2 32 6.8 Q26.6 8 22.6 15 Z", color, INK, 1.1);
      bowl(BRONZE);
      p.path("M31 13.4 Q36 8.6 39.6 12.6", null, BRONZE_SHADE, 1.3);
      cheek(BRONZE);
      break;
    case "corinthian":
      // Closed over the face, with a slit for the eyes
      p.path("M23.4 13.5 Q22.4 -1 33.4 -1.8 Q41 -1.4 40.8 5.4 Q37 3.8 32 6 Q26.4 7 23.4 13.5 Z", color, INK, 1.1);
      p.path("M25 18 Q24 7.6 32 7.4 Q40 7.6 39.8 16 L39.4 23 L35.6 24.6 L34.8 19.6 L32.4 22.4 L27 21.6 Z", BRONZE, INK, 1.2);
      p.path("M33.4 15.4 Q36.4 13.8 39.4 15.4 L38.8 17.4 Q36.4 16.6 34 17.6 Z", INK, null);
      break;
    case "conical":
    case "conicalPlume":
      if (kind === "conicalPlume") p.path("M32 1 Q24 -5.5 20.4 3 Q19.8 8 22 12 Q23.8 4.4 31 4 Z", color, INK, 1);
      p.path("M25 17 Q25.6 7.6 32 -0.6 Q38.6 7.6 39.2 15 L37 15 L36.6 13.4 L27.6 13.4 L27.2 21 L25 20 Z", BRONZE, INK, 1.2);
      p.path("M26 12.6 Q32 10.8 38.4 12.4", null, BRONZE_SHADE, 1.2);
      break;
    case "celticHelmet":
    case "wingedHelmet":
      p.path("M25 15.5 Q22 20 23.5 25 L28 24 L27.5 15 Z", FAIR, INK, 1);
      if (kind === "wingedHelmet") p.path("M27 9.6 Q18.6 7 18 -2.6 Q25.6 -1 30 7.6 Z M35.4 8.4 Q38 -0.6 45.6 -3 Q46 6 38.4 10.4 Z", "#f3efe4", INK, 1);
      bowl(IRON);
      cheek(BRONZE);
      p.path("M26 12.4 Q32 10.6 38.6 12.2", null, BRONZE, 1.6);
      if (kind === "celticHelmet") p.path("M30.4 7.6 Q26 2 28 -3 Q31.4 -0.6 32 3 Q33.6 -0.4 37 -2 Q37.4 4 33.8 7.6 Z", color, INK, 0.9);
      else p.path("M30.6 8.4 L32 3.4 L33.6 8.4 Z", BRONZE, INK, 0.9);
      p.path("M33.5 19.4 Q36 18.4 38 21.4 Q35.5 20.8 33.5 21 Z", FAIR, INK, 0.6);
      break;
  }
}

// ---- Weapons in hand ------------------------------------------------------

function drawWeapon(p: Painter, weapon: Weapon): void {
  switch (weapon) {
    case "spear":
      p.line(39.5, 29, 46.5, 33, SKIN, 3.6);
      break;
    case "pike":
      p.line(38, 29, 47.5, 27, SKIN, 3.4);
      p.line(38, 35, 46, 38, SKIN, 3.4);
      break;
    case "shortSword":
      p.line(39.5, 30, 45, 34, SKIN, 3.6);
      p.path("M45 33 L57 24.5 L58.5 26 L46.5 35 Z", IRON, INK, 1);
      p.line(44, 31.5, 47.5, 36.5, BRONZE, 2.2);
      break;
    case "longSword":
      // Raised to cut
      p.line(39.5, 29, 46.5, 25, SKIN, 3.8);
      p.path("M46.4 24 L55 -1.6 L57.6 -2.6 L58 0 L49 25 Z", IRON, INK, 1);
      p.line(44, 23.2, 51.4, 26, BRONZE, 2.2);
      p.line(47.5, 25, 46.2, 28.6, LEATHER, 2);
      break;
    case "falcata":
      p.line(39.5, 30, 45.5, 32, SKIN, 3.6);
      p.path("M45 33.2 Q50 28 52.6 22 Q54.6 16 60.4 15 Q61 22 56 27 Q52 31 47 34.6 Z", IRON, INK, 1);
      p.path("M46.6 33.8 L43 36.6 L42.4 33.4 Z", BRONZE, INK, 0.9);
      break;
    case "falx":
      // Both hands on a long haft, the blade hooking forward
      p.line(30, 47, 50, 13, WOOD, 2.8);
      p.path("M48.6 15.4 Q51.6 6 59.6 3.6 Q62.4 6 61.6 11 Q59.6 8.4 56.6 9.8 Q52.8 12 51.2 17 Z", IRON, INK, 1.1);
      p.line(40, 29, 41.8, 27.6, SKIN, 3.8);
      p.line(24.5, 31, 33.6, 40.4, SKIN, 3.8);
      break;
    case "javelin":
      p.line(37, 21.5, 61, 15, WOOD, 1.8);
      p.path("M61 15 L64 14.3 L61.6 16.4 Z", IRON, INK, 0.7);
      p.line(39.5, 29, 44.5, 20.5, SKIN, 3.4);
      break;
    case "sling":
      // The sling swinging overhead, a stone in its pouch, more in the bag at his side
      p.path("M46 17 Q58 14 59.6 3.4", null, LEATHER, 1.1);
      p.path("M46 17 Q53 6 59.6 3.4", null, LEATHER, 1.1);
      p.circle(59.4, 3.4, 2.4, "#8f9498", INK, 1);
      p.line(39.5, 29, 46, 17.5, SKIN, 3.6);
      p.line(24, 30, 21, 38, SKIN, 3.6);
      p.line(24, 27, 38, 42, LEATHER, 1.6);
      p.path("M34 41 Q41 39.6 43.6 42.4 L42.6 50.4 Q37.6 52.4 34 49.6 Z", HIDE, INK, 1.1);
      p.circle(37, 42.4, 1.5, "#8f9498", INK, 0.7);
      p.circle(40.2, 42.6, 1.5, "#8f9498", INK, 0.7);
      break;
    case "bow":
    case "recurve": {
      const d = weapon === "bow" ? "M45 10 Q57 32 45 54" : "M48 11 Q43.6 14 47.4 19 Q55 25 51.6 32 Q55 39 47.4 45 Q43.6 50 48 53";
      const [top, bottom] = weapon === "bow" ? [10, 54] : [11, 53];
      const x = weapon === "bow" ? 45 : 48;
      p.path(d, null, INK, 3.6);
      p.path(d, null, weapon === "bow" ? WOOD : "#a8693a", 2.4);
      p.line(x, top, 38.5, 31.5, STRING, 0.9);
      p.line(38.5, 31.5, x, bottom, STRING, 0.9);
      p.line(38.5, 31.5, 58, 31.5, "#c9b48a", 1.3);
      p.path("M58 29.8 L61.5 31.5 L58 33.2 Z", IRON, INK, 0.7);
      p.line(36, 29, 39, 31.5, SKIN, 3.4);
      p.line(41, 31, 50.5, 31.5, SKIN, 3.4);
      break;
    }
  }
}

// ---- Shields, on his near arm ----------------------------------------------

function drawShield(p: Painter, kind: Shield, color: string): void {
  const dark = shade(color, -0.22);
  const light = shade(color, 0.55);
  const round = (r: number, fill: string, rim: string | null) => {
    p.circle(23, 36, r, fill, INK, 1.6);
    p.path(`M23 ${36 - r} A${r} ${r} 0 0 1 23 ${36 + r} A${r * 0.78} ${r} 0 0 0 23 ${36 - r} Z`, shade(fill, -0.18), null);
    if (rim) p.circle(23, 36, r, null, rim, 2.2);
    p.circle(23, 36, r + (rim ? 0.6 : 0), null, INK, 0.9);
  };
  const oval = (rx: number, ry: number, cy: number) => {
    p.ellipse(22, cy, rx, ry, color, INK, 1.6);
    p.path(`M22 ${cy - ry} A${rx} ${ry} 0 0 1 22 ${cy + ry} A${rx * 0.7} ${ry} 0 0 0 22 ${cy - ry} Z`, dark, null);
  };
  switch (kind) {
    case "ovalScutum":
      oval(8.4, 15.4, 39);
      p.line(22, 25, 22, 53, BRONZE, 1.6);
      p.ellipse(22, 39, 2.2, 4.4, BRONZE, INK, 0.9);
      p.ellipse(22, 39, 8.4, 15.4, "none", INK, 1.4);
      break;
    case "tallScutum":
      p.path("M14 25.5 Q22 22.8 30 25.5 L30 52.5 Q22 55.2 14 52.5 Z", color, INK, 1.6);
      p.path("M22 24.2 Q26 24.4 30 25.5 L30 52.5 Q26 53.8 22 54 Z", dark, null);
      p.path("M22 39 Q16.6 37.6 15.8 29 M22 39 Q27.4 37.6 28.2 29 M22 39 Q16.6 40.6 15.8 49 M22 39 Q27.4 40.6 28.2 49", null, "#e8c766", 1.6);
      p.path("M14 25.5 Q22 22.8 30 25.5 L30 52.5 Q22 55.2 14 52.5 Z", null, BRONZE, 1.4);
      p.path("M13.4 25 Q22 22 30.6 25 L30.6 53 Q22 56 13.4 53 Z", null, INK, 1);
      p.circle(22, 39, 3, IRON, INK, 1);
      break;
    case "roundSmall":
      round(8, color, null);
      p.circle(23, 36, 2, BRONZE, INK, 0.8);
      break;
    case "buckler":
      round(5.6, BRONZE, null);
      p.circle(23, 36, 1.6, color, INK, 0.8);
      break;
    case "roundBronze":
      round(10.6, color, BRONZE);
      p.circle(23, 36, 2.6, BRONZE, INK, 0.9);
      break;
    case "sunburst":
    case "silver": {
      const face = kind === "silver" ? SILVER : BRONZE;
      round(10.6, face, null);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4, b = a + 0.3, c = a - 0.3;
        const at = (r: number, t: number) => `${(23 + r * Math.cos(t)).toFixed(1)} ${(36 + r * Math.sin(t)).toFixed(1)}`;
        p.path(`M${at(3, c)} L${at(8.6, a)} L${at(3, b)} Z`, color, null);
      }
      p.circle(23, 36, 3, color, INK, 0.7);
      p.circle(23, 36, 1.2, face, null);
      break;
    }
    case "thureos":
      oval(8.2, 13.8, 38);
      p.ellipse(22, 38, 6, 11.4, "none", light, 1.1);
      p.line(22, 27, 22, 49, WOOD, 2);
      p.path("M18 38 Q22 35.4 26 38 Q22 40.6 18 38 Z", IRON, INK, 0.9);
      p.ellipse(22, 38, 8.2, 13.8, "none", INK, 1.4);
      break;
    case "crescentMoon":
      round(10.8, "#f1ece0", BRONZE);
      // The crescent, horns down, over a disc
      p.path("M16.4 36 A6.6 6.6 0 0 1 29.6 36 A7.4 4.6 0 0 0 16.4 36 Z", color, INK, 0.7);
      p.circle(23, 38.8, 2.6, color, INK, 0.7);
      break;
    case "caetra":
      round(7.6, color, null);
      p.circle(23, 36, 5, null, light, 1.1);
      p.circle(23, 36, 2.2, IRON, INK, 0.8);
      break;
    case "hide":
      p.path("M17 29.6 Q23 26.8 29 29.6 Q31.4 36 29 43 Q23 45.6 17 43 Q14.6 36 17 29.6 Z", HIDE, INK, 1.4);
      p.path("M19 32 L21 34.4 M26 31.4 L27.6 34 M19.4 39.6 L21.6 41.4 M25.6 38.4 L27.4 41", null, LEATHER, 1.2);
      p.line(23, 29, 23, 43.6, color, 2.2);
      break;
    case "celticLong":
      oval(8.6, 16.4, 39);
      p.line(22, 24, 22, 54, WOOD, 2);
      p.path("M17.6 39 Q22 35.6 26.4 39 Q22 42.4 17.6 39 Z", IRON, INK, 0.9);
      p.ellipse(22, 39, 8.6, 16.4, "none", INK, 1.4);
      break;
    case "celticSwirl":
      oval(8.6, 16.4, 39);
      p.path("M22 34.6 Q16.4 34 17.4 29.6 Q19.6 26.6 22.4 29 Q23 31 20.8 31 M22 43.4 Q27.6 44 26.6 48.4 Q24.4 51.4 21.6 49 Q21 47 23.2 47", null, light, 1.5);
      p.circle(22, 39, 3.2, BRONZE, INK, 1);
      p.ellipse(22, 39, 8.6, 16.4, "none", BRONZE, 1.2);
      p.ellipse(22, 39, 9.2, 17, "none", INK, 1);
      break;
    case "pelta":
      // A crescent of wicker and hide, its horns up
      p.path("M12.6 29 Q17 33.4 23 33.4 Q29 33.4 33.4 29 Q35 41.6 23 46.6 Q11 41.6 12.6 29 Z", color, INK, 1.6);
      p.path("M15.6 33.6 Q18 42 23 43.4 Q28 42 30.4 33.6", null, light, 1.3);
      p.circle(23, 38.6, 1.8, BRONZE, INK, 0.8);
      break;
  }
}

// ---- Riders ---------------------------------------------------------------

const HORSES: Record<RiderKit["horse"], { coat: string; far: string; mane: string }> = {
  bay: { coat: HORSE, far: HORSE_SHADE, mane: MANE },
  grey: { coat: "#c5c3bd", far: "#99968f", mane: "#6f6c68" },
  black: { coat: "#4a4248", far: "#352f34", mane: "#1e1a1d" },
  dun: { coat: "#bf935a", far: "#97713f", mane: "#4b3522" },
};

/** Moves and scales everything drawn on it, to put a foot soldier's helmet on a rider. */
function placed(p: Painter, dx: number, dy: number, k: number): Painter {
  const at = (d: string) => {
    // Absolute commands only (M, L, Q, A, Z), which is all the helmets use.
    const out: string[] = [];
    for (const [, command, rest] of d.matchAll(/([MLQAZ])([^MLQAZ]*)/g)) {
      const n = (rest.match(/-?\d*\.?\d+/g) ?? []).map(Number);
      const mapped = command === "A"
        ? n.map((v, i) => (i % 7 === 5 ? v * k + dx : i % 7 === 6 ? v * k + dy : i % 7 < 2 ? v * k : v))
        : n.map((v, i) => v * k + (i % 2 === 0 ? dx : dy));
      out.push(command + mapped.map((v) => v.toFixed(2)).join(" "));
    }
    return out.join(" ");
  };
  return {
    path: (d, fill, stroke, width) => p.path(at(d), fill, stroke, width && width * k),
    circle: (cx, cy, r, fill, stroke, width) => p.circle(cx * k + dx, cy * k + dy, r * k, fill, stroke, width && width * k),
    ellipse: (cx, cy, rx, ry, fill, stroke, width) => p.ellipse(cx * k + dx, cy * k + dy, rx * k, ry * k, fill, stroke, width && width * k),
    line: (x1, y1, x2, y2, stroke, width) => p.line(x1 * k + dx, y1 * k + dy, x2 * k + dx, y2 * k + dy, stroke, width * k),
  };
}

/** A rider and his horse, facing right. */
function drawRider(p: Painter, kit: RiderKit, color: string): void {
  const { coat, far, mane } = HORSES[kit.horse];
  p.ellipse(33, 61.5, 21, 2.6, SHADOW);
  if (kit.cloak) p.path("M27.5 18 Q17 21 11.5 32 L20 33.5 Q24 27 29 23 Z", shade(color, -0.38), INK, 1.1);
  // The horse: far legs, tail, body, neck and head, near legs
  p.path("M23 44 L20 56 L18 60.5 L21.5 60.5 L24 56 L27.5 45 Z", far, INK, 1.1);
  p.path("M41 45 L43.5 55 L42.5 60.5 L46 60.5 L47 55 L45.5 44 Z", far, INK, 1.1);
  p.path("M14.5 33 Q8.5 38 10 50 Q12.5 44 16.5 37.5 Z", mane, INK, 1);
  p.path("M15 35 Q15.5 28 25 28.5 L42 28 Q46 22 49 15 Q51 11 55 12 L59.5 17.5 Q60.5 20 58 20.5 L53.5 20 Q50 30 49 38 Q48 46 40 46.5 L22 46.5 Q15 45 15 35 Z", coat, INK, 1.5);
  p.path("M51 12.5 L52 8.5 L54 12 Z", coat, INK, 1);
  p.path("M46.5 21 Q48.5 13 52 11.5 Q49.5 15.5 48.5 24 Z", mane, null);
  p.circle(55.2, 15.5, 0.9, INK, null);
  p.path("M25 44 L26.5 56 L25.5 60.5 L29.5 60.5 L30.5 56 L30 45 Z", coat, INK, 1.1);
  p.path("M38 45 L37 56 L35.5 60.5 L39.5 60.5 L41 56 L42.5 44.5 Z", coat, INK, 1.1);
  p.path("M25.3 59 L29.8 59 L29.5 61 L25.2 61 Z M35.8 59 L39.8 59 L39.5 61 L35.3 61 Z", INK, null);
  if (kit.tack === "cloth") {
    p.path("M24 30 L40 30 L39 44 Q32 45.5 25 44 Z", color, INK, 1.3);
    p.path("M25 41.5 Q32 43 39.2 41.5", null, shade(color, 0.45), 1.6);
  } else if (kit.tack === "hide") {
    // A spotted cat's skin, edged in his colours
    p.path("M22.5 30 L41 30 L42 40 L38 43.5 L35 47 L32 43.6 L27 45.5 L23 42 Z", "#dfb165", INK, 1.3);
    p.path("M22.5 30 L41 30 L41.2 32.6 L22.6 32.6 Z", color, INK, 0.9);
    for (const [x, y] of [[25.5, 36], [27.5, 41], [36.5, 36.5], [38.5, 40], [34.6, 41.6], [24.8, 39.6]]) p.circle(x, y, 1, "#6b4522", null);
  } else if (kit.tack === "armoured") {
    // Scales over the horse's body and neck, and a face plate
    p.path("M16 35 Q17 29.5 25 29.5 L42 29 Q45.4 24.4 47.6 19 L52.4 21.6 Q49.6 30 48.6 38 L47 47.5 Q32 51 17 47 Z", BRONZE, INK, 1.2);
    for (const y of [34, 38, 42, 46]) p.path(`M17 ${y} Q19.5 ${y + 3} 22 ${y} Q24.5 ${y + 3} 27 ${y} Q29.5 ${y + 3} 32 ${y} Q34.5 ${y + 3} 37 ${y} Q39.5 ${y + 3} 42 ${y} Q44.5 ${y + 3} 47 ${y}`, null, BRONZE_SHADE, 0.9);
    p.path("M17 47 Q32 51 47 47.5 L47.2 45 Q32 48.6 16.6 44.6 Z", color, INK, 0.9);
    p.path("M52 13 L57.5 17 L56.5 19 L51 16.5 Z", BRONZE, INK, 0.8);
  }
  // His leg and foot
  const legs = kit.legs === "trousers" ? CLOTH : kit.legs === "checked" ? shade(color, 0.45) : SKIN;
  p.path("M30 33 L33.8 33 L32.8 44 L29.4 44 Z", legs, INK, 1);
  if (kit.legs === "checked") p.path("M29.8 36 L33.6 36 M29.6 39.5 L33.2 39.5 M31.8 33.6 L31 43.6", null, shade(color, -0.35), 0.8);
  if (kit.legs === "greaves") p.path("M29.7 38.4 L33.4 38.4 L32.8 44 L29.4 44 Z", BRONZE, INK, 0.8);
  p.path("M29.5 43 L33.5 43 L34 46 L28.5 46 Z", BOOTS, INK, 0.9);
  // His body
  const cloth = kit.undyed ? UNDYED : color;
  p.path("M26.5 17.5 Q32 15 37.5 17.5 L39 33 L26 33 Z", cloth, INK, 1.4);
  p.path("M32.5 16 Q36 16 37.5 17.5 L39 33 L33 33 Z", shade(cloth, -0.2), null);
  p.path("M26.5 17.5 Q32 15 37.5 17.5 L39 33 L26 33 Z", null, INK, 1.4);
  drawArmour(p, kit.armour, 32.5, 16.2, 11, 13, color);
  // His head
  p.circle(32.5, 10.5, 5.6, SKIN, INK, 1.3);
  drawHelmet(placed(p, 7.2, -2.55, 0.79), kit.helmet, color);
  // His weapon
  if (kit.weapon === "javelin") {
    p.line(33, 13.4, 60, 5.4, WOOD, 1.7);
    p.path("M60 4.4 L64 4 L60.8 6.8 Z", IRON, INK, 0.7);
    p.line(37, 20, 43, 11.4, SKIN, 3.2);
  } else if (kit.weapon === "longLance") {
    // Couched low, past the horse's head
    p.line(16, 33, 60, 22.6, WOOD, 2.2);
    p.path("M59.6 21.4 L64 21.6 L60.2 24.2 Z", IRON, INK, 0.8);
    p.line(36.5, 21, 40, 27, SKIN, 3.2);
  } else {
    p.line(36, 42, 47.6, -1, WOOD, 2);
    p.path("M47.2 -0.6 L49.2 -4 L49.8 0.6 Z", IRON, INK, 0.8);
    p.line(36.5, 21, 41, 24.6, SKIN, 3.2);
  }
  // His shield
  if (kit.shield === "round") {
    p.circle(25, 27, 6.4, color, INK, 1.3);
    p.circle(25, 27, 4.6, null, shade(color, 0.5), 1);
    p.circle(25, 27, 1.6, BRONZE, INK, 0.7);
  } else if (kit.shield === "hide") {
    p.circle(25, 27, 6, HIDE, INK, 1.3);
    p.path("M22 24.4 L23.6 26 M27 23.6 L28.2 25.6 M22.6 30 L24.4 31.2", null, LEATHER, 1.1);
    p.line(25, 21.6, 25, 32.4, color, 1.8);
  } else if (kit.shield === "oval") {
    p.ellipse(24.5, 28, 5.6, 9.6, color, INK, 1.3);
    p.line(24.5, 19.4, 24.5, 36.6, WOOD, 1.5);
    p.ellipse(24.5, 28, 2, 2.4, IRON, INK, 0.8);
  } else if (kit.shield === "pelta") {
    p.path("M17.6 22.4 Q21 25.4 25 25.4 Q29 25.4 32 22.4 Q33 31 25 34.6 Q17 31 17.6 22.4 Z", color, INK, 1.3);
    p.path("M20 26 Q21.6 31 25 32.2 Q28.4 31 30 26", null, shade(color, 0.55), 1.1);
  }
}
