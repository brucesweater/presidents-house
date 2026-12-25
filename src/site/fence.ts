/**
 * Perimeter fences: instanced iron pickets on a low stone base with stone piers, following the
 * terrain. Styles range from the low historic iron fence to the 13 ft (≈4 m) modern fence.
 */
import {
  BufferGeometry, ConeGeometry, Group, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3
} from 'three';
import { boxM, mergeTransformed } from '../architecture/geo';
import type { MaterialSet } from '../architecture/materials';
import { terrainHeight } from './layout';

export interface FenceStyle {
  /** Picket height above the base (m). */
  height: number;
  spacing: number;
  /** Stone base wall height (m); 0 for none. */
  baseH: number;
  postEvery: number;
  postW: number;
  /** Post (pier) height above ground. */
  postH: number;
  rails: readonly number[];
  /** Spear tip height. */
  tip: number;
}

export const FENCE_STYLES: Record<string, FenceStyle> = {
  /** 1800s: a low post-and-rail / wall with iron pickets. */
  low: { height: 1.1, spacing: 0.16, baseH: 0.55, postEvery: 3.2, postW: 0.42, postH: 1.9, rails: [0.25, 0.95], tip: 0.1 },
  /** 1900s–2010s: about 6 ft 6 in (2 m) black iron fence on a stone base. */
  standard: { height: 1.7, spacing: 0.15, baseH: 0.4, postEvery: 3.6, postW: 0.5, postH: 2.5, rails: [0.4, 1.9], tip: 0.14 },
  /** 2019–: 13 ft 1 in (4 m) anti-climb fence on an 18 in stone base. */
  modern: { height: 3.7, spacing: 0.14, baseH: 0.46, postEvery: 3.8, postW: 0.55, postH: 4.3, rails: [0.9, 2.0, 3.5], tip: 0.3 }
};

export interface FenceLine {
  a: readonly [number, number];
  b: readonly [number, number];
}

function picketGeometry(s: FenceStyle): BufferGeometry {
  const body = boxM(0.028, s.height, 0.028);
  body.translate(0, s.height / 2, 0);
  const tip = new ConeGeometry(0.036, s.tip, 4);
  tip.rotateY(Math.PI / 4);
  tip.translate(0, s.height + s.tip / 2, 0);
  return mergeTransformed([
    { geometry: body, matrix: new Matrix4() },
    { geometry: tip, matrix: new Matrix4() }
  ]);
}

/** Build a fence along the given lines. Chunks are ≤ ~60 m so frustum culling stays effective. */
export function buildFence(m: MaterialSet, style: FenceStyle, lines: readonly FenceLine[], density = 1): Group {
  const g = new Group();
  g.name = 'Fence';
  const stone = m.named('fenceStone', '#c9c5b8', {
    key: 'fenceStone', stone: { block: 0.9, course: 0.4, joint: 0.02, depth: 0.01, seed: 2.4 }, wear: 0.8, snow: 1, flood: true, mist: true
  }, { roughness: 0.9 });
  const pgeo = picketGeometry(style);
  const up = new Vector3(0, 1, 0);
  for (const ln of lines) {
    const ax = ln.a[0];
    const az = ln.a[1];
    const dx = ln.b[0] - ax;
    const dz = ln.b[1] - az;
    const len = Math.hypot(dx, dz);
    const tx = dx / len;
    const tz = dz / len;
    const yaw = Math.atan2(tx, tz);
    const chunks = Math.max(1, Math.ceil(len / 60));
    for (let c = 0; c < chunks; c++) {
      const s0 = (len * c) / chunks;
      const s1 = (len * (c + 1)) / chunks;
      const n = Math.max(1, Math.floor((s1 - s0) / (style.spacing / density)));
      const inst = new InstancedMesh(pgeo, m.ironBlack, n);
      const q = new Quaternion().setFromAxisAngle(up, yaw);
      for (let i = 0; i < n; i++) {
        const s = s0 + ((i + 0.5) * (s1 - s0)) / n;
        const x = ax + tx * s;
        const z = az + tz * s;
        inst.setMatrixAt(i, new Matrix4().compose(new Vector3(x, terrainHeight(x, z) + style.baseH, z), q, new Vector3(1, 1, 1)));
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = false;
      inst.receiveShadow = true;
      inst.computeBoundingSphere();
      g.add(inst);

      // Rails, base wall and piers for this chunk (merged)
      const iron: { geometry: BufferGeometry; matrix: Matrix4 }[] = [];
      const stoneParts: { geometry: BufferGeometry; matrix: Matrix4 }[] = [];
      const seg = 3.6;
      const nSeg = Math.max(1, Math.round((s1 - s0) / seg));
      for (let k = 0; k < nSeg; k++) {
        const sa = s0 + ((s1 - s0) * k) / nSeg;
        const sb = s0 + ((s1 - s0) * (k + 1)) / nSeg;
        const ax2 = ax + tx * sa;
        const az2 = az + tz * sa;
        const bx2 = ax + tx * sb;
        const bz2 = az + tz * sb;
        const ya = terrainHeight(ax2, az2);
        const yb = terrainHeight(bx2, bz2);
        const L = Math.hypot(bx2 - ax2, bz2 - az2, yb - ya);
        const mid = new Vector3((ax2 + bx2) / 2, (ya + yb) / 2, (az2 + bz2) / 2);
        const dir = new Vector3(bx2 - ax2, yb - ya, bz2 - az2).normalize();
        const qq = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), dir);
        for (const rh of style.rails) {
          iron.push({ geometry: boxM(0.04, 0.05, L), matrix: new Matrix4().compose(new Vector3(mid.x, mid.y + style.baseH + rh, mid.z), qq, new Vector3(1, 1, 1)) });
        }
        if (style.baseH > 0) {
          stoneParts.push({ geometry: boxM(0.34, style.baseH + 0.5, L), matrix: new Matrix4().compose(new Vector3(mid.x, mid.y + style.baseH / 2 - 0.25, mid.z), qq, new Vector3(1, 1, 1)) });
        }
        // pier at the start of each segment
        const qy = new Quaternion().setFromAxisAngle(up, yaw);
        stoneParts.push({ geometry: boxM(style.postW, style.postH + 0.5, style.postW), matrix: new Matrix4().compose(new Vector3(ax2, ya + (style.postH - 0.5) / 2, az2), qy, new Vector3(1, 1, 1)) });
        stoneParts.push({ geometry: boxM(style.postW + 0.12, 0.1, style.postW + 0.12), matrix: new Matrix4().compose(new Vector3(ax2, ya + style.postH + 0.05, az2), qy, new Vector3(1, 1, 1)) });
        iron.push({ geometry: new ConeGeometry(0.07, 0.2, 4), matrix: new Matrix4().compose(new Vector3(ax2, ya + style.postH + 0.2, az2), qy, new Vector3(1, 1, 1)) });
      }
      const im = new Mesh(mergeTransformed(iron), m.ironBlack);
      im.castShadow = false;
      im.receiveShadow = true;
      g.add(im);
      const sm = new Mesh(mergeTransformed(stoneParts), stone);
      sm.castShadow = true;
      sm.receiveShadow = true;
      g.add(sm);
    }
  }
  return g;
}
