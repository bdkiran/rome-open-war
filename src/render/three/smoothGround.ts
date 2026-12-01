import * as THREE from "three";
import type { TerrainType } from "@/data/terrain.js";
import type { TileDataMap } from "@/map/tiles.js";
import type { MapTopology, TileId } from "@/map/topology.js";
import { TERRAIN_COLORS } from "@/render/colors.js";

/**
 * The ground as one smooth sheet instead of a shape per tile. A grid of
 * points covers the map; each point takes its height and colour from the
 * tiles around it, weighted by distance, so tiles melt into each other. The
 * tiles still decide everything in the rules; only the drawing changes.
 */

/** Grid spacing, in world units (a hex is 64 across). */
const STEP = 8;
/** How far one tile's colour reaches into the next: the width of a blend. */
const SIGMA = 15;
/** How far the sample point wanders, so blends follow wavy lines, not hexes. */
const WARP = 14;
/** At most this many tiles feed one point: the tile under it and its neighbours. */
const SLOTS = 7;
/** The sea bed: sand at the shore, then shallow, then deep water. */
const SAND = new THREE.Color("#d9c79a");
const SHALLOW = new THREE.Color("#5d97a8");
const DEEP = new THREE.Color("#2f5d74");

/** Smooth noise in about [-1, 1], from a few sine waves (no randomness needed). */
function noise(x: number, y: number, f: number): number {
  return (
    Math.sin(x * f * 1.0 + Math.sin(y * f * 0.7) * 1.7) * 0.5 +
    Math.sin(y * f * 1.3 + Math.sin(x * f * 0.9) * 1.3) * 0.35 +
    Math.sin((x + y) * f * 2.1) * 0.15
  );
}

/** The built ground: the sheet itself, the sea over it, and the overlay for territory, fog and highlights. */
export interface SmoothGround {
  mesh: THREE.Mesh;
  water: THREE.Mesh;
  overlay: THREE.Mesh;
  /** Recolours the overlay from each tile's colour (by index), [r, g, b, a] from 0 to 1. */
  paint(colorOf: (index: number) => readonly [number, number, number, number]): void;
}

/**
 * Builds the smooth ground. `heights` is each tile's height (by index into
 * `ids`); the sea is drawn as a flat plane at `waterLevel` over a sea bed
 * coloured by depth.
 */
export function buildSmoothGround(
  topology: MapTopology,
  tiles: TileDataMap,
  ids: readonly TileId[],
  index: ReadonlyMap<TileId, number>,
  heights: Float32Array,
  waterLevel: number,
  seaBed: number,
): SmoothGround {
  const b = topology.bounds();
  const minX = b.minX - 64, minY = b.minY - 64;
  const nx = Math.ceil((b.maxX + 64 - minX) / STEP) + 1;
  const ny = Math.ceil((b.maxY + 64 - minY) / STEP) + 1;
  const count = nx * ny;
  const slotTile = new Int32Array(count * SLOTS).fill(-1);
  const slotWeight = new Float32Array(count * SLOTS);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const tileColors = ids.map((id) => new THREE.Color(TERRAIN_COLORS[tiles[id].terrain as TerrainType]));
  const c = new THREE.Color();

  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const v = j * nx + i;
      const x = minX + i * STEP, y = minY + j * STEP;
      const qx = x + noise(x, y, 0.021) * WARP, qy = y + noise(y + 300, x, 0.021) * WARP;
      const at = topology.tileAtPoint({ x: qx, y: qy });
      let h = seaBed;
      c.copy(DEEP);
      if (at !== null) {
        const near = [at, ...topology.neighbors(at)].slice(0, SLOTS);
        let total = 0;
        const ws: number[] = [];
        for (const t of near) {
          const p = topology.tileCenter(t);
          const d2 = (p.x - qx) ** 2 + (p.y - qy) ** 2;
          const w = Math.exp(-d2 / (2 * SIGMA * SIGMA));
          ws.push(w);
          total += w;
        }
        h = 0;
        c.setRGB(0, 0, 0);
        near.forEach((t, k) => {
          const ti = index.get(t)!;
          const w = ws[k] / total;
          slotTile[v * SLOTS + k] = ti;
          slotWeight[v * SLOTS + k] = w;
          h += heights[ti] * w;
          c.r += tileColors[ti].r * w;
          c.g += tileColors[ti].g * w;
          c.b += tileColors[ti].b * w;
        });
      }
      // Under the sea: sand at the shore, then shallow, then deep blue.
      if (h < waterLevel + 0.6) {
        const depth = waterLevel + 0.6 - h;
        const span = waterLevel + 0.6 - seaBed;
        if (depth < 1.2) c.lerp(SAND, 0.85);
        else c.copy(SHALLOW).lerp(DEEP, Math.min(1, (depth - 1.2) / (span * 0.7)));
      } else {
        c.offsetHSL(0, 0, noise(x, y, 0.06) * 0.025);
      }
      positions.set([x, h, y], v * 3);
      colors.set([c.r, c.g, c.b], v * 3);
    }
  }

  const indices: number[] = [];
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, bb = a + 1, cc = a + nx, d = cc + 1;
      indices.push(a, cc, bb, bb, cc, d);
    }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(nx * STEP, ny * STEP).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: "#3d7590", transparent: true, opacity: 0.55, depthWrite: false }),
  );
  water.position.set(minX + (nx * STEP) / 2, waterLevel, minY + (ny * STEP) / 2);

  // The overlay: the same sheet, lifted a little (over the water where it's sea).
  const overPos = new Float32Array(positions);
  for (let v = 0; v < count; v++) overPos[v * 3 + 1] = Math.max(overPos[v * 3 + 1], waterLevel) + 0.3;
  const overGeo = new THREE.BufferGeometry();
  overGeo.setAttribute("position", new THREE.BufferAttribute(overPos, 3));
  const overColors = new THREE.BufferAttribute(new Float32Array(count * 4), 4);
  overGeo.setAttribute("color", overColors);
  overGeo.setIndex(indices);
  const overlay = new THREE.Mesh(overGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
  overlay.renderOrder = 1;

  return {
    mesh,
    water,
    overlay,
    paint(colorOf) {
      const per = ids.map((_, i) => colorOf(i));
      const arr = overColors.array as Float32Array;
      for (let v = 0; v < count; v++) {
        let r = 0, g = 0, bl = 0, a = 0;
        for (let k = 0; k < SLOTS; k++) {
          const t = slotTile[v * SLOTS + k];
          if (t < 0) break;
          const w = slotWeight[v * SLOTS + k];
          const col = per[t];
          const wa = w * col[3];
          r += col[0] * wa; g += col[1] * wa; bl += col[2] * wa; a += wa;
        }
        if (a > 0) { r /= a; g /= a; bl /= a; }
        arr[v * 4] = r; arr[v * 4 + 1] = g; arr[v * 4 + 2] = bl; arr[v * 4 + 3] = a;
      }
      overColors.needsUpdate = true;
    },
  };
}
