import * as THREE from "three";
import type { TerrainType } from "@/data/terrain.js";
import type { TileDataMap } from "@/map/tiles.js";
import type { MapTopology, Point, TileId } from "@/map/topology.js";
import { buildSmoothGround, type SmoothGround } from "@/render/three/smoothGround.js";
import { buildGroundDetails, buildMountains, buildTrees, tintGroundDetails, type Clearing, type Fogged, type GroundDetails, type TileWash } from "@/render/three/scenery.js";

/**
 * How high each kind of ground stands, in world units (a hex is 64 across).
 * The land is nearly flat, like a painted map: the mountain, tree and hill
 * models carry the relief, so nothing placed on a tile can float or sink.
 */
export const TERRAIN_HEIGHT: Record<TerrainType, number> = {
  water: -3,
  plains: 0,
  desert: 0.2,
  forest: 0.4,
  hills: 1.2,
  mountains: 2,
};

/** No colour: a tile the overlay leaves clear. */
const CLEAR = [0, 0, 0, 0] as const;

/** The sea's surface: ships, sea routes and the sea's colours sit on it. */
const WATER_LEVEL = -0.6;

/** One side of a tile, and the tile across it (null at the map edge). */
export interface Edge {
  a: Point;
  b: Point;
  neighbor: TileId | null;
}

/**
 * The map as 3D terrain: one smooth sheet of ground where neighbouring tiles
 * blend into each other (smoothGround.ts), trees on forests and massifs on
 * mountains (scenery.ts), and a transparent layer over the ground that carries
 * territory, fog and highlights. The rules still work in tiles; only the
 * drawing hides them.
 */
export class Terrain3D {
  readonly group = new THREE.Group();
  /** The ground, for picking. */
  readonly mesh: THREE.Mesh;
  readonly ids: readonly TileId[];
  private readonly index = new Map<TileId, number>();
  private readonly heights: Float32Array;
  private readonly edges = new Map<TileId, Edge[]>();
  /** Trees and peaks, rebuilt when the cities and towers they make room for change. */
  private readonly scenery = new THREE.Group();
  private clearingsKey: string | null = null;
  /** Hills, fields and dunes, tinted with the overlay; and the overlay's last colours, to tint them again after a rebuild. */
  private details: GroundDetails | null = null;
  private overlayColorOf: ((tile: TileId) => readonly [number, number, number, number] | null) | null = null;
  /** Trees and peaks, which take the fog (not the territory colours); and the fog's last colours. */
  private fogged: Fogged<THREE.Object3D>[] = [];
  private fogOf: TileWash | null = null;

  /** The ground, its sea and the overlay over it. */
  private readonly ground: SmoothGround;

  constructor(private readonly topology: MapTopology, private readonly tiles: TileDataMap) {
    this.ids = topology.allTiles();
    this.ids.forEach((id, i) => this.index.set(id, i));
    this.heights = new Float32Array(this.ids.length);
    this.ids.forEach((id, i) => (this.heights[i] = TERRAIN_HEIGHT[tiles[id].terrain]));
    for (const id of this.ids) this.edges.set(id, this.computeEdges(id));

    this.ground = buildSmoothGround(topology, tiles, this.ids, this.index, this.heights, WATER_LEVEL, TERRAIN_HEIGHT.water);
    // Ships and sea routes sit on the water's surface, not the sea bed.
    this.ids.forEach((id, i) => {
      if (tiles[id].terrain === "water") this.heights[i] = WATER_LEVEL;
    });
    this.mesh = this.ground.mesh;
    this.group.add(this.ground.mesh, this.ground.water, this.ground.overlay);

    this.group.add(this.scenery);
    this.setClearings(new Set());
  }

  /**
   * Rebuilds the trees and peaks to leave room for cities (a tile with a city
   * gets no trees and no massif) and for things standing to one side of a
   * tile, like watchtowers. Does nothing if neither has changed.
   */
  setClearings(settlements: ReadonlySet<TileId>, spots: readonly Clearing[] = []): void {
    const key = [...settlements].sort().join("|") + "#" + spots.map((s) => `${s.x.toFixed(1)},${s.z.toFixed(1)},${s.radius}`).sort().join("|");
    if (key === this.clearingsKey) return;
    this.clearingsKey = key;
    for (const child of [...this.scenery.children]) {
      this.scenery.remove(child);
      child.traverse((node) => (node as THREE.Mesh).geometry?.dispose());
    }
    const heightOf = (tile: TileId) => this.heightOf(tile);
    const clear = { settlements, spots };
    this.details = buildGroundDetails(this.topology, this.tiles, heightOf, clear);
    if (this.overlayColorOf) tintGroundDetails(this.details, this.overlayColorOf);
    this.fogged = [buildTrees(this.topology, this.tiles, heightOf, clear), buildMountains(this.topology, this.tiles, heightOf, clear)];
    if (this.fogOf) for (const f of this.fogged) f.fog(this.fogOf);
    this.scenery.add(...this.fogged.map((f) => f.object), this.details.mesh);
  }

  /** Height of a tile's top. */
  heightOf(tile: TileId): number {
    return this.heights[this.index.get(tile) ?? 0];
  }

  /** A point on top of a tile, in three.js coordinates. */
  top(tile: TileId, lift = 0): THREE.Vector3 {
    const c = this.topology.tileCenter(tile);
    return new THREE.Vector3(c.x, this.heightOf(tile) + lift, c.y);
  }

  edgesOf(tile: TileId): readonly Edge[] {
    return this.edges.get(tile) ?? [];
  }

  /** The tile a ray hits first, if any. */
  pick(raycaster: THREE.Raycaster): TileId | null {
    const hit = raycaster.intersectObject(this.mesh, false)[0];
    return hit ? this.topology.tileAtPoint({ x: hit.point.x, y: hit.point.z }) : null;
  }

  /**
   * Darkens the trees and peaks on each tile by `fogOf`: the fog of war's
   * colour over a tile, or null where it's in sight. (The ground and its
   * hills, fields and dunes take the fog through paintOverlay.)
   */
  paintFog(fogOf: TileWash): void {
    this.fogOf = fogOf;
    for (const f of this.fogged) f.fog(fogOf);
  }

  /**
   * Colours the layer over the ground: `colorOf` returns [r, g, b, a] for a
   * tile (0 to 1), or null to leave it clear. Colours fade into each other
   * where tiles meet, like the ground's.
   */
  paintOverlay(colorOf: (tile: TileId) => readonly [number, number, number, number] | null): void {
    this.overlayColorOf = colorOf;
    if (this.details) tintGroundDetails(this.details, colorOf);
    this.ground.paint((i) => colorOf(this.ids[i]) ?? CLEAR);
  }

  /** Which neighbour lies across each side of a tile, found by shared corners. */
  private computeEdges(id: TileId): Edge[] {
    const outline = this.topology.tileOutline(id);
    const neighbors = this.topology.neighbors(id);
    return outline.map((a, i) => {
      const b = outline[(i + 1) % outline.length];
      const neighbor = neighbors.find((n) => {
        const other = this.topology.tileOutline(n);
        return hasPoint(other, a) && hasPoint(other, b);
      });
      return { a, b, neighbor: neighbor ?? null };
    });
  }
}

function hasPoint(points: readonly Point[], p: Point): boolean {
  return points.some((q) => Math.abs(q.x - p.x) < 0.01 && Math.abs(q.y - p.y) < 0.01);
}

/** A stable pseudo-random number in [0, 1) for a string. */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}
