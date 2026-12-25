/**
 * Terrain: three concentric height-field tiles (fine → coarse) sharing the analytic terrainHeight().
 * The inner tile is dense around the White House grounds; outer tiles reach the Potomac.
 */
import { BufferAttribute, BufferGeometry } from 'three';
import { terrainHeight } from './layout';

interface Tile {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  cell: number;
  /** Cells inside this rectangle are omitted (covered by a finer tile). */
  hole?: { x0: number; x1: number; z0: number; z1: number };
}

export const TERRAIN_TILES: readonly Tile[] = [
  { x0: -336, x1: 336, z0: -420, z1: 476, cell: 4 },
  {
    x0: -1344, x1: 1344, z0: -1008, z1: 1568, cell: 28,
    hole: { x0: -336, x1: 336, z0: -420, z1: 476 }
  },
  {
    x0: -6048, x1: 6048, z0: -5040, z1: 5488, cell: 112,
    hole: { x0: -1344, x1: 1344, z0: -1008, z1: 1568 }
  }
];

function gradient(x: number, z: number, out: [number, number, number]): void {
  const e = 1.5;
  const dx = (terrainHeight(x + e, z) - terrainHeight(x - e, z)) / (2 * e);
  const dz = (terrainHeight(x, z + e) - terrainHeight(x, z - e)) / (2 * e);
  const l = Math.hypot(dx, 1, dz);
  out[0] = -dx / l;
  out[1] = 1 / l;
  out[2] = -dz / l;
}

export function buildTerrainGeometry(): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const n: [number, number, number] = [0, 1, 0];

  for (const t of TERRAIN_TILES) {
    const nx = Math.round((t.x1 - t.x0) / t.cell);
    const nz = Math.round((t.z1 - t.z0) / t.cell);
    const base = pos.length / 3;
    for (let j = 0; j <= nz; j++) {
      for (let i = 0; i <= nx; i++) {
        const x = t.x0 + i * t.cell;
        const z = t.z0 + j * t.cell;
        pos.push(x, terrainHeight(x, z), z);
        gradient(x, z, n);
        nor.push(n[0], n[1], n[2]);
        uv.push(x, z);
      }
    }
    const h = t.hole;
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const cx = t.x0 + (i + 0.5) * t.cell;
        const cz = t.z0 + (j + 0.5) * t.cell;
        if (h && cx > h.x0 && cx < h.x1 && cz > h.z0 && cz < h.z1) continue;
        const a = base + j * (nx + 1) + i;
        const b = a + 1;
        const c = a + (nx + 1);
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
  }
  // Skirts around the outer edge of the two finer tiles hide T-junction cracks against coarser neighbours.
  for (const f of [TERRAIN_TILES[0]!, TERRAIN_TILES[1]!]) {
    const skirtBase = pos.length / 3;
    const ring: [number, number][] = [];
    for (let x = f.x0; x <= f.x1; x += f.cell) ring.push([x, f.z0]);
    for (let z = f.z0 + f.cell; z <= f.z1; z += f.cell) ring.push([f.x1, z]);
    for (let x = f.x1 - f.cell; x >= f.x0; x -= f.cell) ring.push([x, f.z1]);
    for (let z = f.z1 - f.cell; z > f.z0; z -= f.cell) ring.push([f.x0, z]);
    for (const [x, z] of ring) {
      const y = terrainHeight(x, z);
      pos.push(x, y, z, x, y - 8, z);
      nor.push(0, 1, 0, 0, 1, 0);
      uv.push(x, z, x, z);
    }
    const m = ring.length;
    for (let k = 0; k < m; k++) {
      const a = skirtBase + k * 2;
      const b = skirtBase + ((k + 1) % m) * 2;
      idx.push(a, a + 1, b, b, a + 1, b + 1, a, b, a + 1, b, b + 1, a + 1);
    }
  }

  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(new BufferAttribute(new Uint32Array(idx), 1));
  g.computeBoundingSphere();
  return g;
}
