import * as THREE from "three";
import { GENERAL_LOOKS, type Culture } from "@/data/cultures.js";
import { buildTown } from "@/render/three/town.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { shade } from "@/render/figures.js";
import { contrastText } from "@/render/colors.js";

/**
 * The 3D models for armies and cities. Each is built from simple shapes in
 * code, so the game works with no model files at all. Real models can take
 * their place: list them in models/models.json (see models/README.md) and
 * they're loaded at start and used instead.
 */

/** Something on the map that can animate. */
export interface Figure {
  object: THREE.Object3D;
  /**
   * Called every frame. `stride` from -1 to 1 swings the legs while walking;
   * 0 stands still. `attacking`: it's besieging a city, so a model with the
   * clip for it stands ready.
   */
  animate(stride: number, delta: number, attacking?: boolean): void;
  /** Strikes once, if the model has the clip for it. Returns how long the blow lasts, in seconds. */
  strike?(): number;
  /**
   * Shows a new strength, regiment count or spent look on the same model,
   * without rebuilding it. False if it can't (another colour or culture, or
   * a model built in code): build a new one instead.
   */
  restyle?(look: ArmyLook): boolean;
}

const SKIN = "#e3c29b";
const METAL = "#c9ccd1";
const STONE = "#cbbfa3";
const ROOF = "#b5563a";

// ---- Materials --------------------------------------------------------------

const materials = new Map<string, THREE.MeshLambertMaterial>();

/** A shared flat-shaded material. Faded ones are for armies that have used their moves. */
function mat(color: string, faded = false): THREE.MeshLambertMaterial {
  const key = `${color}|${faded}`;
  let m = materials.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color, flatShading: true, transparent: faded, opacity: faded ? 0.5 : 1 });
    materials.set(key, m);
  }
  return m;
}

function box(w: number, h: number, d: number, material: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
}

/** A limb hanging from a pivot at its top, so rotating the pivot swings it. */
function limb(w: number, h: number, material: THREE.Material, x: number, y: number, z: number): THREE.Object3D {
  const pivot = new THREE.Group();
  const mesh = box(w, h, w, material);
  mesh.position.y = -h / 2;
  pivot.add(mesh);
  pivot.position.set(x, y, z);
  return pivot;
}

// ---- Flags and banners --------------------------------------------------------

const textures = new Map<string, THREE.CanvasTexture>();

/** A banner texture in a faction's colour, with text and optional pips, and a swallowtail. */
function bannerTexture(color: string, text: string, pips: number, emblem: boolean, general = false): THREE.CanvasTexture {
  const key = `${color}|${text}|${pips}|${emblem}|${general}`;
  const cached = textures.get(key);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 96;
  const ctx = canvas.getContext("2d")!;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(128, 0);
  ctx.lineTo(108, 48);
  ctx.lineTo(128, 96);
  ctx.lineTo(0, 96);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#1b252b";
  ctx.stroke();

  const ink = contrastText(color);
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (emblem) {
    // A laurel wreath: two arcs of leaves around a circle.
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(56, 48, 24, Math.PI * 0.6, Math.PI * 1.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(56, 48, 24, -Math.PI * 0.4, Math.PI * 0.4);
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      for (const side of [-1, 1]) {
        const a = Math.PI / 2 + side * (Math.PI * 0.12 + i * 0.12 * Math.PI);
        ctx.beginPath();
        ctx.ellipse(56 + Math.cos(a) * 24, 48 + Math.sin(a) * 24, 5, 2.5, a, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    ctx.font = "700 40px system-ui, sans-serif";
    ctx.fillText(text, 56, pips > 0 ? 38 : 48);
    const gap = Math.min(10, 84 / Math.max(pips, 1));
    for (let i = 0; i < pips; i++) {
      ctx.beginPath();
      ctx.arc(56 - ((pips - 1) * gap) / 2 + i * gap, 76, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (general) {
    // A general rides with this army: a gold star in the banner's corner.
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 13 : 5.5;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      ctx.lineTo(16 + Math.cos(a) * r, 16 + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = "#f0cd70";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#1b252b";
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  textures.set(key, texture);
  return texture;
}

// ---- Waving cloth -------------------------------------------------------------

/** Banner size, in model units. */
const FLAG_WIDTH = 24;
const FLAG_HEIGHT = 18;
/** The banner is turned a little about its pole, so its folds show from the camera. */
const FLAG_YAW = 0.42;
/** Length of one wave, as a share of the banner's width. */
const FLAG_WAVELENGTH = 0.9;

/** How a banner moves: how far its free edge swings, how many waves a second, how far it sags. */
export interface FlagMotion {
  amplitude: number;
  speed: number;
  droop: number;
}

/** The motions a banner can have. */
export const FLAG_MOTION = {
  /** Standing in the wind. */
  idle: { amplitude: 3.2, speed: 0.55, droop: 1.2 },
  /** Marching: flutters faster. */
  marching: { amplitude: 3.7, speed: 1, droop: 1 },
  /** An army that has used its moves: calmer. */
  spent: { amplitude: 2.2, speed: 0.33, droop: 1.6 },
  /** An undefended city at half-mast: hangs nearly still. */
  limp: { amplitude: 1, speed: 0.22, droop: 7 },
} satisfies Record<string, FlagMotion>;

/** The clock every banner waves to, in seconds. The map view sets it each frame. */
const flagClock = { value: 0 };

/** Sets the time all banners wave to (seconds). */
export function setFlagClock(seconds: number): void {
  flagClock.value = seconds;
}

/** A waving banner, and a way to change how it moves. */
interface Cloth {
  mesh: THREE.Mesh;
  /** Changes its motion without a jump: the wave carries on from where it is. */
  setMotion(motion: FlagMotion): void;
  /** Swaps what the banner shows and how see-through it is. */
  setFace(texture: THREE.Texture, opacity: number): void;
}

/**
 * Bends the plane in the vertex shader: pinned at the pole (x = 0), a
 * travelling wave whose swing grows toward the free edge, and a sag. The
 * normal follows the wave so the folds catch the light.
 */
const CLOTH_HEADER = /* glsl */ `
uniform float uFlagTime;
uniform float uFlagSpeed;
uniform float uFlagOffset;
uniform float uFlagAmp;
uniform float uFlagDroop;
const float FLAG_TAU = 6.2831853;
const float FLAG_W = ${FLAG_WIDTH.toFixed(1)};
const float FLAG_L = ${FLAG_WAVELENGTH.toFixed(2)};
`;
const CLOTH_NORMAL = /* glsl */ `
float flagU = clamp(position.x / FLAG_W, 0.0, 1.0);
float flagS = FLAG_TAU * (flagU / FLAG_L - (uFlagTime * uFlagSpeed + uFlagOffset));
float flagZ = uFlagAmp * pow(flagU, 1.2) * sin(flagS);
float flagSlope = uFlagAmp * (1.2 * pow(max(flagU, 0.0001), 0.2) * sin(flagS) + pow(flagU, 1.2) * cos(flagS) * FLAG_TAU / FLAG_L) / FLAG_W;
vec3 objectNormal = normalize(vec3(-flagSlope, 0.0, 1.0));
#ifdef USE_TANGENT
  vec3 objectTangent = vec3(tangent.xyz);
#endif
`;
const CLOTH_POSITION = /* glsl */ `
#include <begin_vertex>
transformed.z += flagZ;
transformed.y -= flagU * flagU * uFlagDroop + 0.15 * uFlagAmp * flagU * sin(flagS + 1.3);
`;

/**
 * A banner of lit cloth carrying `texture`, its left edge at the pole. Each
 * starts at its own point in the wave (`seed`, 0-1) so neighbours don't wave
 * in step.
 */
function cloth(texture: THREE.Texture, motion: FlagMotion, seed: number, look: { opacity: number; tint: string }): Cloth {
  const geometry = new THREE.PlaneGeometry(FLAG_WIDTH, FLAG_HEIGHT, 16, 6);
  geometry.translate(FLAG_WIDTH / 2, 0, 0);
  const tint = new THREE.Color(look.tint);
  const material = new THREE.MeshLambertMaterial({
    map: texture,
    color: tint,
    // A floor under the shading, so the number stays legible in a deep fold.
    emissive: tint.clone().multiplyScalar(0.3),
    emissiveMap: texture,
    transparent: true,
    alphaTest: 0.05,
    side: THREE.DoubleSide,
    opacity: look.opacity,
  });
  const uniforms = {
    uFlagTime: flagClock,
    uFlagSpeed: { value: motion.speed },
    uFlagOffset: { value: seed },
    uFlagAmp: { value: motion.amplitude },
    uFlagDroop: { value: motion.droop },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${CLOTH_HEADER}`)
      .replace("#include <beginnormal_vertex>", CLOTH_NORMAL)
      .replace("#include <begin_vertex>", CLOTH_POSITION);
  };
  // Every banner runs the same shader; only its uniforms differ.
  material.customProgramCacheKey = () => "flag-cloth";

  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.y = FLAG_YAW;
  return {
    mesh,
    setMotion(next) {
      if (next.speed !== uniforms.uFlagSpeed.value) {
        // Keep the wave's current position: time * speed + offset is unchanged.
        uniforms.uFlagOffset.value += flagClock.value * (uniforms.uFlagSpeed.value - next.speed);
        uniforms.uFlagSpeed.value = next.speed;
      }
      uniforms.uFlagAmp.value = next.amplitude;
      uniforms.uFlagDroop.value = next.droop;
    },
    setFace(texture, opacity) {
      material.map = texture;
      material.emissiveMap = texture;
      material.opacity = opacity;
    },
  };
}

/**
 * A pole with a waving banner (for cities). A lowered banner hangs limp at
 * half-mast, greyed.
 */
function flag(
  color: string,
  text: string,
  pips: number,
  height: number,
  emblem: boolean,
  faded: boolean,
  seed: number,
  lowered = false,
  general = false,
): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, height, 5), mat("#3b2c1e", faded));
  pole.position.y = height / 2;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(1.3, 6, 4), mat("#d9b24a", faded));
  finial.position.y = height + 0.8;
  const banner = cloth(bannerTexture(color, text, pips, emblem, general), lowered ? FLAG_MOTION.limp : FLAG_MOTION.idle, seed, {
    opacity: faded ? 0.6 : 1,
    tint: lowered ? "#9a9a9a" : "#ffffff",
  });
  banner.mesh.position.set(0.5, lowered ? height * 0.45 : height - 9.5, 0);
  g.add(pole, finial, banner.mesh);
  return g;
}

// ---- Armies -----------------------------------------------------------------

export interface ArmyLook {
  color: string;
  /** The army's strength, shown on the banner, e.g. "415". */
  label: string;
  /** Regiments in the army, shown as pips under the number. */
  regiments: number;
  faded: boolean;
  /** Where in its wave the banner starts (0-1), so neighbouring banners don't wave in step. */
  seed: number;
  /** Which kit the soldier carries (helmet, shield, weapon), if the army model has kits. */
  culture: Culture;
  /** A general rides with it: a star on the banner, and (on a model from a file) his cloak and crest or plume. */
  general: boolean;
}

/**
 * An army on the map: one standard-bearer in the faction's colours, carrying
 * a waving banner with the army's strength and a pip per regiment. The model
 * faces the way it's walking; the banner always turns to face the camera, and
 * flutters faster while it marches.
 */
export function buildArmy(look: ArmyLook, library: ModelLibrary): Figure {
  const custom = library.army(look.color, look.faded, look.culture, look.general);
  const figure = custom ?? standardBearer(look.color, look.faded);

  let shown = look;
  let resting = look.faded ? FLAG_MOTION.spent : FLAG_MOTION.idle;
  const banner = cloth(bannerTexture(look.color, look.label, look.regiments, false, look.general), resting, look.seed, {
    opacity: look.faded ? 0.6 : 1,
    tint: "#ffffff",
  });
  // The banner hangs from the top of the pole the bearer carries (or, for a
  // model from a file, a pole planted behind his right shoulder, clear of a
  // shield on his left arm).
  const polePlace = custom ? FILE_MODEL_POLE : { x: 8, z: 0 };
  const bannerHolder = new THREE.Group();
  bannerHolder.position.set(polePlace.x, 56, polePlace.z);
  banner.mesh.position.set(0.5, 0, 0);
  bannerHolder.add(banner.mesh);
  figure.object.add(bannerHolder);
  const pole = custom ? new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 64, 5), mat("#3b2c1e", look.faded)) : null;
  if (pole) {
    pole.position.set(polePlace.x, 32, polePlace.z);
    figure.object.add(pole);
  }

  return {
    object: figure.object,
    animate(stride, delta, attacking = false) {
      figure.animate(stride, delta, attacking);
      banner.setMotion(stride !== 0 ? FLAG_MOTION.marching : resting);
      // Keep the banner square to the camera whichever way the bearer faces.
      bannerHolder.rotation.y = -figure.object.rotation.y;
    },
    strike: () => figure.strike?.() ?? 0,
    restyle(next) {
      // Only a model from a file can change its look in place: one built in code bakes it into every part.
      if (!custom || !pole || next.color !== shown.color || next.culture !== shown.culture || next.general !== shown.general) return false;
      if (next.faded !== shown.faded) {
        custom.setFaded(next.faded);
        pole.material = mat("#3b2c1e", next.faded);
        resting = next.faded ? FLAG_MOTION.spent : FLAG_MOTION.idle;
      }
      banner.setFace(bannerTexture(next.color, next.label, next.regiments, false, next.general), next.faded ? 0.6 : 1);
      shown = next;
      return true;
    },
  };
}

/** A soldier holding a tall standard, about 34 units tall, facing +z. */
function standardBearer(color: string, faded: boolean): Figure {
  const g = new THREE.Group();
  const tunic = mat(color, faded);
  const ink = mat("#2a3238", faded);
  const skin = mat(SKIN, faded);
  const metal = mat(METAL, faded);

  const legs = [limb(3, 13, ink, -2.2, 13, 0), limb(3, 13, ink, 2.2, 13, 0)];
  g.add(...legs);
  const body = new THREE.Group();
  g.add(body);

  const torso = box(10, 12, 6, tunic);
  torso.position.y = 19;
  const cloak = box(11, 15, 1.5, mat(shade(color, -0.3), faded));
  cloak.position.set(0, 18, -3.6);
  const belt = box(10.4, 1.6, 6.4, ink);
  belt.position.y = 15;
  const head = new THREE.Mesh(new THREE.SphereGeometry(3.8, 8, 6), skin);
  head.position.y = 29;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(4.2, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), metal);
  helmet.position.y = 29.6;
  const crest = box(1, 3.2, 6.5, tunic);
  crest.position.y = 34.6;
  // Both arms up to the pole, which he holds out in front.
  const right = limb(2.5, 10, skin, 5.8, 24.5, 0);
  right.rotation.set(-0.5, 0, 0.45);
  const left = limb(2.5, 10, skin, -5.8, 24.5, 0);
  left.rotation.set(-0.5, 0, -0.9);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 58, 6), mat("#3b2c1e", faded));
  pole.position.set(8, 29, 3);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(1.6, 6, 4), mat("#d9b24a", faded));
  finial.position.set(8, 58.5, 3);
  body.add(torso, cloak, belt, head, helmet, crest, right, left, pole, finial);

  return {
    object: g,
    animate(stride) {
      legs[0].rotation.x = stride * 0.55;
      legs[1].rotation.x = -stride * 0.55;
      body.position.y = Math.abs(stride) * 0.7;
    },
  };
}

// ---- Cities -----------------------------------------------------------------

/**
 * A city: its town (town.ts: houses and civic buildings in its culture's
 * style, more with each level, and its walls once built), and a banner in
 * the owner's colours that waves over it while it has a garrison and hangs
 * limp at half-mast when it doesn't.
 */
export function buildCity(
  color: string,
  look: {
    capital: boolean;
    level: number;
    walls: number;
    /** The owner's culture, which sets the town's style. */
    culture: Culture;
    /** Whether a garrison holds it (true for an enemy city out of sight, so the fog gives nothing away). */
    garrisoned: boolean;
    /** The garrison's strength and regiments, shown on the banner; null to show the plain laurel. */
    garrison: { label: string; regiments: number; general: boolean } | null;
    /** Where in its wave the banner starts (0-1); also lays out the town. */
    seed: number;
  },
  library: ModelLibrary,
): THREE.Object3D {
  const custom = library.city(look.capital);
  if (custom) return custom;

  const g = new THREE.Group();
  g.add(buildTown({ culture: look.culture, level: look.level, walls: look.walls, capital: look.capital, seed: look.seed }));

  // The banner flies when the city has a garrison, showing its strength, and
  // hangs at half-mast when it's undefended.
  const banner = look.garrison
    ? flag(color, look.garrison.label, look.garrison.regiments, look.capital ? 50 : 42, false, false, look.seed, false, look.garrison.general)
    : flag(color, "", 0, look.capital ? 50 : 42, true, false, look.seed, !look.garrisoned);
  banner.position.set(-1, 0, -10);
  g.add(banner);
  return g;
}

/**
 * Where a watchtower stands on its tile (model units from the centre), and
 * how much room it takes: in the middle, so it's plain which tile it's on.
 * An army on its tile stands in front of it.
 */
export const WATCHTOWER_SPOT = { x: 0, z: 0, radius: 8 };

/** A tower's size: small enough that cities and armies stand out from it. */
const WATCHTOWER_SCALE = 0.65;

/**
 * A watchtower: a timber tower on a stone footing with a lookout platform,
 * a roof, and a pennant in its owner's colours, in the middle of its tile.
 */
export function buildWatchtower(color: string): THREE.Object3D {
  const g = new THREE.Group();
  const footing = new THREE.Mesh(new THREE.CylinderGeometry(6, 7, 2, 6), mat(STONE));
  footing.position.y = 1;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3, 4.2, 18, 4), mat("#8a6a45"));
  shaft.rotation.y = Math.PI / 4;
  shaft.position.y = 11;
  const platform = box(10, 2, 10, mat("#a07c52"));
  platform.position.y = 21;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(7.5, 6, 4), mat(ROOF));
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 25.5;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 8, 4), mat("#5a4630"));
  pole.position.y = 32;
  const pennant = box(5, 3, 0.4, mat(color));
  pennant.position.set(2.5, 34, 0);
  g.add(footing, shaft, platform, roof, pole, pennant);
  g.scale.setScalar(WATCHTOWER_SCALE);
  g.position.set(WATCHTOWER_SPOT.x, 0, WATCHTOWER_SPOT.z);
  return g;
}

/** How far a port's pier reaches out from the shore at each level (model units, along +x). */
const PIER_LENGTH = [0, 12, 16, 20];

/**
 * A port: a timber pier on posts running out from the shore along +x, longer
 * at each level, with a small storehouse at the shore end at level 3. Its
 * ships are out on the trade routes (buildShip). The shore end is at the
 * origin, the deck just above the water.
 */
export function buildPort(_color: string, level: number): THREE.Object3D {
  const g = new THREE.Group();
  const length = PIER_LENGTH[Math.max(1, Math.min(3, level))];
  const deck = box(length, 1.2, 5, mat("#a07c52"));
  deck.position.set(length / 2, 2.4, 0);
  g.add(deck);
  for (let x = 4; x < length; x += 6) {
    for (const z of [-2.1, 2.1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 4, 5), mat("#5a4630"));
      post.position.set(x, 1, z);
      g.add(post);
    }
  }
  if (level >= 3) {
    const store = box(5, 3.5, 4.5, mat("#d8ccaf"));
    store.position.set(3, 4.6, 0);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4, 2.5, 4), mat(ROOF));
    roof.rotation.y = Math.PI / 4;
    roof.position.set(3, 7.6, 0);
    g.add(store, roof);
  }
  return g;
}

/**
 * A trading ship, sailing along +x: a hull, a mast and a square sail in the
 * owner's colour. About 12 long in model units, its waterline at y = 0.
 */
export function buildShip(color: string): THREE.Object3D {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 1.3, 12, 6, 1), mat("#6b4f33"));
  hull.rotation.z = Math.PI / 2;
  hull.scale.set(1, 1, 0.75);
  hull.position.y = 0.9;
  const prow = new THREE.Mesh(new THREE.ConeGeometry(1.3, 3, 6), mat("#6b4f33"));
  prow.rotation.z = -Math.PI / 2;
  prow.scale.set(1, 1, 0.75);
  prow.position.set(7.4, 1.1, 0);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 10, 4), mat("#5a4630"));
  mast.position.y = 5.5;
  const sail = box(0.4, 5.5, 7, mat(color));
  sail.position.y = 7;
  g.add(hull, prow, mast, sail);
  return g;
}

/**
 * A fleet on the map, sailing along +x: a warship-sized ship in the owner's
 * colour, one smaller ship astern for each further boat (up to two shown),
 * and, while it carries an army, a row of shields along the deck.
 */
export function buildFleet(color: string, boats: number, carrying: boolean): THREE.Object3D {
  const g = new THREE.Group();
  const flagship = buildShip(color);
  g.add(flagship);
  for (let i = 1; i < Math.min(boats, 3); i++) {
    const escort = buildShip(color);
    escort.scale.setScalar(0.7);
    escort.position.set(-9 * i, 0, i % 2 ? 6 : -6);
    g.add(escort);
  }
  if (carrying) {
    for (let x = -4; x <= 4; x += 2) {
      for (const z of [-1.6, 1.6]) {
        const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.3, 8), mat(color));
        shield.rotation.x = Math.PI / 2;
        shield.position.set(x, 2.6, z);
        g.add(shield);
      }
    }
  }
  return g;
}

/**
 * A trading cart, heading along +x: an ox in front, and behind it a cart on
 * two wheels with a covered load in the owner's colour. About 12 long in
 * model units, standing on y = 0.
 */
export function buildCart(color: string): THREE.Object3D {
  const g = new THREE.Group();
  // The cart: a bed, a hooped cover over the load, two wheels and a pole to the ox.
  const bed = box(6, 1, 4.4, mat("#8a6a45"));
  bed.position.set(-2, 2.6, 0);
  const cover = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 5.4, 8, 1, false, 0, Math.PI), mat(color));
  cover.rotation.z = Math.PI / 2;
  cover.rotation.x = -Math.PI / 2;
  cover.position.set(-2, 3.1, 0);
  g.add(bed, cover);
  for (const z of [-2.5, 2.5]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.6, 8), mat("#5a4630"));
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(-2, 1.6, z);
    g.add(wheel);
  }
  const shaft = box(3.5, 0.4, 0.4, mat("#5a4630"));
  shaft.position.set(2.6, 2.5, 0);
  // The ox: body, head and four legs.
  const hide = mat("#7a5a3a");
  const body = box(4.2, 2.2, 2.2, hide);
  body.position.set(6.2, 3, 0);
  const head = box(1.6, 1.4, 1.4, hide);
  head.position.set(8.8, 3.6, 0);
  g.add(shaft, body, head);
  for (const [x, z] of [[4.7, -0.7], [4.7, 0.7], [7.7, -0.7], [7.7, 0.7]]) {
    const leg = box(0.6, 1.9, 0.6, hide);
    leg.position.set(x, 1, z);
    g.add(leg);
  }
  return g;
}

/**
 * A battle's clash, played once on its tile: a ring of dust spreading over
 * the ground and two crossed blades in the attacker's colours that flash up
 * and fade. `update` takes the progress from 0 to 1.
 */
export function clashBurst(color: string): { object: THREE.Object3D; update(progress: number): void } {
  const g = new THREE.Group();
  // The dust starts outside a city's footing (radius 25), so it isn't hidden under it.
  const dustMaterial = new THREE.MeshBasicMaterial({ color: "#e6dcc0", transparent: true, side: THREE.DoubleSide, depthWrite: false });
  const dust = new THREE.Mesh(new THREE.RingGeometry(26, 36, 40), dustMaterial);
  dust.rotation.x = -Math.PI / 2;
  dust.position.y = 2;
  const steel = new THREE.MeshBasicMaterial({ color: "#f2f2ee", transparent: true, depthWrite: false });
  const hilt = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false });
  const blades = new THREE.Group();
  for (const lean of [-0.65, 0.65]) {
    const sword = new THREE.Group();
    const blade = box(6, 46, 1.5, steel);
    blade.position.y = 6;
    const guard = box(20, 4.5, 2, hilt);
    guard.position.y = -18;
    const grip = box(4.5, 12, 2, hilt);
    grip.position.y = -26;
    sword.add(blade, guard, grip);
    sword.rotation.z = lean;
    blades.add(sword);
  }
  blades.position.y = 58;
  g.add(dust, blades);
  return {
    object: g,
    update(progress: number) {
      const p = Math.min(1, Math.max(0, progress));
      dust.scale.setScalar(0.8 + 1.2 * p);
      dustMaterial.opacity = 0.85 * (1 - p);
      // The blades pop up in the first fifth, hold, then fade over the last 40%.
      blades.scale.setScalar(p < 0.2 ? 0.4 + 3.25 * p : 1.05);
      const fade = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4;
      steel.opacity = fade;
      hilt.opacity = fade;
    },
  };
}

/**
 * A scout on the map: a lone figure in a dark hooded cloak, unarmed and with
 * no banner, so it reads as a spy rather than an army; his tunic shows his
 * owner's colour. (Without an army model from a file, the built-in figure
 * with a small pennant.)
 */
export function buildScout(color: string, _culture: Culture, library: ModelLibrary): Figure {
  const spy = library.army(color, false, "scout");
  if (spy) return spy;
  const figure = standardBearer(color, false);
  const pennant = new THREE.Mesh(new THREE.ConeGeometry(4, 13, 3), mat(color));
  pennant.rotation.z = -Math.PI / 2;
  pennant.position.set(14.5, 40, 0);
  figure.object.add(pennant);
  return figure;
}

/**
 * A diplomat on the map: the scout's lone unarmed figure, carrying a white
 * flag of truce on a staff so he reads as an envoy, not a spy.
 */
export function buildDiplomat(color: string, culture: Culture, library: ModelLibrary): Figure {
  const figure = buildScout(color, culture, library);
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 46, 6), mat("#6b4a2b"));
  staff.position.set(9, 23, 4);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(11, 7, 0.6), mat("#f2efe6"));
  flag.position.set(14.5, 42, 4);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6), mat(color));
  knot.position.set(9, 46.5, 4);
  figure.object.add(staff, flag, knot);
  return figure;
}

// ---- Models from files --------------------------------------------------------

/** Which kit an army model carries: a culture's arms, or the scout's hooded cloak. */
type Kit = Culture | "scout";

/**
 * Names of kit parts in an army model: kit_<culture>_<part> (or kit_scout_<part>).
 * A general's parts are kit_general_all_<part> (on every general) and
 * kit_general_<culture>_<part>.
 */
const KIT_PART = /^kit_([a-z]+)_/;

/** A general's breastplate where his culture wears bronze (GENERAL_LOOKS), and how much darker his cloak is than his colour. */
const GENERAL_BRONZE = "#b08a4a";
const GENERAL_CLOAK_SHADE = -0.16;

/** Whether a kit part is shown on an army model of `kit`, led by a general or not. */
function showsKitPart(name: string, owner: string, kit: Kit | null, general: boolean): boolean {
  if (owner !== "general") return owner === kit;
  return general && (name.startsWith("kit_general_all_") || name.startsWith(`kit_general_${kit}_`));
}

/** Whether a node is, or hangs from, a kit part. */
function inKit(node: THREE.Object3D): boolean {
  for (let n: THREE.Object3D | null = node; n; n = n.parent) if (KIT_PART.test(n.name)) return true;
  return false;
}

/** Where the banner pole stands beside an army model from a file: behind its right shoulder. */
const FILE_MODEL_POLE = { x: -4, z: -7 };

/** How long a model from a file takes to blend between standing and walking, in seconds. */
const FILE_MODEL_BLEND_SECONDS = 0.2;
/** Where the next copy of a model starts its idle clip (0-1), stepped for each copy. */
let idleStagger = 0;

/** What models/models.json can list. Each value is a .glb or .gltf file name in the models folder. */
interface ModelManifest {
  army?: string;
  city?: string;
  capital?: string;
  /** Height the army model is scaled to (default 36). */
  soldierHeight?: number;
  /** Width the city models are scaled to (default 60). */
  cityWidth?: number;
}

interface LoadedModel {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
  /**
   * Its scale and lift off the ground for each size it's drawn at. Every copy
   * is the same shape, and measuring a rigged model is slow, so it's done once.
   */
  fits: Map<string, { scale: number; lift: number }>;
  /** Its materials recoloured, by original, colour and faded: shared by every copy that looks the same. */
  materials: Map<string, THREE.Material>;
}

/** A copy of a model from a file, which can be faded (spent) or brought back in place. */
type FileFigure = Figure & { setFaded(faded: boolean): void };

/**
 * Supplies army and city models: from files listed in models/models.json
 * when there are any, otherwise built in code. Materials whose name contains
 * "faction" are recoloured to the owner's colour, an animation clip whose
 * name contains "walk" plays while the army is moving, and one whose name
 * contains "idle" while it stands.
 */
export class ModelLibrary {
  private readonly loaded = new Map<string, LoadedModel>();
  private manifest: ModelManifest = {};

  /** Loads whatever models/models.json lists. Resolves once they're ready (or failed). */
  async load(): Promise<void> {
    try {
      const response = await fetch("models/models.json", { cache: "no-cache" });
      if (!response.ok) return;
      this.manifest = (await response.json()) as ModelManifest;
    } catch {
      return;
    }
    const loader = new GLTFLoader();
    const entries = (["army", "city", "capital"] as const)
      .map((key) => [key, this.manifest[key]] as const)
      .filter((e): e is readonly [typeof e[0], string] => typeof e[1] === "string" && e[1].length > 0);
    await Promise.all(
      entries.map(async ([key, file]) => {
        try {
          const gltf = await loader.loadAsync(`models/${file}`);
          // Each rigged part's bounds, worked out once from its posed vertices:
          // copies inherit them, where three.js would otherwise work them out
          // again for every copy on its first draw (a stalled frame per army).
          gltf.scene.updateMatrixWorld(true);
          gltf.scene.traverse((node) => {
            if ((node as THREE.SkinnedMesh).isSkinnedMesh) (node as THREE.SkinnedMesh).computeBoundingSphere();
          });
          this.loaded.set(key, { scene: gltf.scene, animations: gltf.animations, fits: new Map(), materials: new Map() });
        } catch (error) {
          console.warn(`Couldn't load models/${file}; using the built-in ${key} model.`, error);
        }
      }),
    );
  }

  /** How many model files are in use. */
  get count(): number {
    return this.loaded.size;
  }

  /**
   * The army model from a file, if one is listed, carrying `culture`'s kit
   * (or the scout's): parts named `kit_<culture>_...` show only for that one.
   * Led by a general, it adds his kit (`kit_general_...`).
   */
  army(color: string, faded: boolean, culture: Kit, general = false): FileFigure | null {
    const model = this.loaded.get("army");
    return model ? this.fromFile(model, color, faded, this.manifest.soldierHeight ?? 36, 0, culture, general) : null;
  }

  city(capital: boolean): THREE.Object3D | null {
    const model = this.loaded.get(capital ? "capital" : "city") ?? this.loaded.get("city");
    if (!model) return null;
    return this.fromFile(model, null, false, 0, this.manifest.cityWidth ?? 60).object;
  }

  /** A copy of a loaded model, recoloured, scaled to size, with its walk animation hooked up. */
  private fromFile(model: LoadedModel, color: string | null, faded: boolean, height: number, width = 0, culture: Kit | null = null, general = false): FileFigure {
    const object = cloneSkinned(model.scene);
    const look = general && culture && culture !== "scout" ? GENERAL_LOOKS[culture] : null;
    // Show only this culture's kit (and a general's), hiding the helmet's own crest under a general's.
    object.traverse((node) => {
      const kit = KIT_PART.exec(node.name);
      if (kit) node.visible = showsKitPart(node.name, kit[1], culture, general);
      else if (look?.headdress === "crest" && node.name.startsWith("crest")) node.visible = false;
    });
    // A general's cloak a shade darker than his colour; his armour bronze where his culture wears it.
    const colorOf = (m: THREE.Material): string | null => {
      if (!color) return null;
      if (/FactionCloak/.test(m.name)) return `#${new THREE.Color(color).offsetHSL(0, -0.05, GENERAL_CLOAK_SHADE).getHexString()}`;
      if (look?.bronze && /FactionArmor/.test(m.name)) return GENERAL_BRONZE;
      return color;
    };
    // The copy still has the file's materials: keep them, to recolour (and fade) from.
    const originals = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    object.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) originals.set(mesh, mesh.material);
    });
    const paint = (fade: boolean) => {
      for (const [mesh, m] of originals) {
        mesh.material = Array.isArray(m) ? m.map((x) => recolored(model, x, colorOf(x), fade)) : recolored(model, m, colorOf(m), fade);
      }
    };
    paint(faded);

    const fit = fitOf(model, object, height, width);
    object.scale.setScalar(fit.scale);
    object.position.y += fit.lift;
    // A rigged mesh's bounds don't follow its animation, so don't let them hide it.
    object.traverse((node) => {
      if ((node as THREE.SkinnedMesh).isSkinnedMesh) node.frustumCulled = false;
    });
    const holder = new THREE.Group();
    holder.add(object);

    // Clips by name: "walk" while moving, "idle" while standing, and while
    // besieging a city "ready" (weapon raised); "attack" once for each blow.
    const find = (pattern: RegExp) => model.animations.find((clip) => pattern.test(clip.name));
    const clips = { walk: find(/walk/i), idle: find(/idle/i), ready: find(/ready/i), attack: find(/attack/i) };
    const mixer = Object.values(clips).some(Boolean) ? new THREE.AnimationMixer(object) : null;
    const action = (clip: THREE.AnimationClip | undefined) => (clip && mixer ? mixer.clipAction(clip) : null);
    const walk = action(clips.walk);
    const idle = action(clips.idle);
    const ready = action(clips.ready);
    const strike = action(clips.attack);
    if (strike) {
      strike.setLoop(THREE.LoopOnce, 1);
      strike.clampWhenFinished = false;
    }

    // Start each copy at a different point, so a row of armies doesn't move in step.
    idleStagger = (idleStagger + 0.37) % 1;
    let current: THREE.AnimationAction | null = idle;
    if (idle) {
      idle.play();
      idle.time = idleStagger * idle.getClip().duration;
    }

    /** Blends from one looping clip to another. */
    const switchTo = (next: THREE.AnimationAction | null) => {
      if (next === current) return;
      if (next) next.reset().fadeIn(FILE_MODEL_BLEND_SECONDS).play();
      current?.fadeOut(FILE_MODEL_BLEND_SECONDS);
      current = next;
    };
    // After a strike, go back to standing ready.
    mixer?.addEventListener("finished", (e) => {
      if (e.action !== strike) return;
      strike.fadeOut(FILE_MODEL_BLEND_SECONDS);
      current?.reset().fadeIn(FILE_MODEL_BLEND_SECONDS).play();
    });

    return {
      object: holder,
      animate(stride, delta, attacking = false) {
        if (!mixer) return;
        const moving = stride !== 0;
        const besieging = attacking && !moving;
        switchTo(moving ? walk : besieging ? (ready ?? idle) : idle);
        if (moving && strike?.isRunning()) {
          strike.stop();
          current?.reset().play();
        }
        mixer.update(delta);
      },
      strike() {
        if (!strike) return 0;
        if (!strike.isRunning()) {
          current?.fadeOut(FILE_MODEL_BLEND_SECONDS);
          strike.reset().fadeIn(FILE_MODEL_BLEND_SECONDS).play();
        }
        return strike.getClip().duration;
      },
      setFaded: paint,
    };
  }
}

/**
 * A material of a model from a file in an owner's colour (parts whose
 * material is named "faction"), half see-through when faded. Made once for
 * each look and shared, so a new copy draws without setting up its own.
 */
function recolored(model: LoadedModel, m: THREE.Material, color: string | null, faded: boolean): THREE.Material {
  const key = `${m.uuid}|${color}|${faded}`;
  let copy = model.materials.get(key);
  if (!copy) {
    const made = m.clone() as THREE.MeshStandardMaterial;
    if (color && /faction/i.test(m.name) && "color" in made) made.color.set(color);
    if (faded) {
      made.transparent = true;
      made.opacity = 0.5;
    }
    copy = made;
    model.materials.set(key, copy);
  }
  return copy;
}

/**
 * How much to scale a copy of a model so it stands `height` tall (or, with
 * no height, `width` wide), and how far to lift it so it stands on the
 * ground. Measured from the posed vertices ("precise"), since a rigged
 * mesh's stored bounds ignore its bones, and without kit parts, so a long
 * spear doesn't shrink the soldier. Found on the first copy, then reused.
 */
function fitOf(model: LoadedModel, object: THREE.Object3D, height: number, width: number): { scale: number; lift: number } {
  const key = `${height}|${width}`;
  const known = model.fits.get(key);
  if (known) return known;
  const measure = () => {
    object.updateMatrixWorld(true);
    const box = new THREE.Box3();
    object.traverse((node) => {
      if (!(node as THREE.Mesh).isMesh || inKit(node)) return;
      box.expandByObject(node, true);
    });
    return box.isEmpty() ? new THREE.Box3().setFromObject(object, true) : box;
  };
  const size = measure().getSize(new THREE.Vector3());
  const scale = height > 0 ? height / Math.max(size.y, 0.001) : width / Math.max(size.x, size.z, 0.001);
  const startScale = object.scale.x;
  object.scale.setScalar(scale);
  const fit = { scale, lift: -measure().min.y };
  object.scale.setScalar(startScale);
  model.fits.set(key, fit);
  return fit;
}
