/**
 * Procedural tree generator. Each species produces three levels of detail in tree-local space
 * (origin at the trunk base, +Y up):
 *   L0: recursive branches + leaf cards, L1: trunk + main limbs + fewer larger cards, L2: crown blobs.
 * Leaf cards carry a per-leaf random (season density), a pivot and a height factor (wind sway).
 */
import { BufferGeometry, Float32BufferAttribute, IcosahedronGeometry, Vector3 } from 'three';

export interface TreeSpec {
  id: string;
  height: number;
  trunkR: number;
  crownR: number;
  /** Fraction of the height where the crown starts. */
  crownStart: number;
  levels: number;
  branching: number;
  leafSize: number;
  leafCount: number;
  evergreen: boolean;
  conifer: boolean;
  blossom: boolean;
  /** Leaves droop (willow-like) 0..1. */
  droop: number;
}

export const TREE_SPECS: Record<string, TreeSpec> = {
  elm: { id: 'elm', height: 22, trunkR: 0.5, crownR: 8.5, crownStart: 0.38, levels: 4, branching: 3, leafSize: 0.34, leafCount: 1500, evergreen: false, conifer: false, blossom: false, droop: 0.35 },
  oak: { id: 'oak', height: 17, trunkR: 0.62, crownR: 9.5, crownStart: 0.3, levels: 4, branching: 3, leafSize: 0.3, leafCount: 1500, evergreen: false, conifer: false, blossom: false, droop: 0.1 },
  magnolia: { id: 'magnolia', height: 13, trunkR: 0.42, crownR: 6.2, crownStart: 0.12, levels: 4, branching: 3, leafSize: 0.36, leafCount: 1400, evergreen: true, conifer: false, blossom: true, droop: 0.15 },
  cedar: { id: 'cedar', height: 16, trunkR: 0.45, crownR: 6.6, crownStart: 0.1, levels: 3, branching: 6, leafSize: 0.45, leafCount: 1300, evergreen: true, conifer: true, blossom: false, droop: 0.5 },
  cherry: { id: 'cherry', height: 8, trunkR: 0.26, crownR: 4.6, crownStart: 0.3, levels: 4, branching: 3, leafSize: 0.22, leafCount: 900, evergreen: false, conifer: false, blossom: true, droop: 0.3 }
};

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Buf {
  pos: number[];
  nor: number[];
  uv: number[];
  idx: number[];
  extra: number[]; // per-vertex: hk (height factor)
}

const newBuf = (): Buf => ({ pos: [], nor: [], uv: [], idx: [], extra: [] });

function tube(b: Buf, p0: Vector3, p1: Vector3, r0: number, r1: number, sides: number, height: number): void {
  const axis = new Vector3().subVectors(p1, p0);
  const len = axis.length();
  axis.normalize();
  const ref = Math.abs(axis.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
  const u = new Vector3().crossVectors(axis, ref).normalize();
  const v = new Vector3().crossVectors(axis, u).normalize();
  const base = b.pos.length / 3;
  for (let ring = 0; ring < 2; ring++) {
    const p = ring === 0 ? p0 : p1;
    const r = ring === 0 ? r0 : r1;
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const n = new Vector3().addScaledVector(u, Math.cos(a)).addScaledVector(v, Math.sin(a));
      b.pos.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r);
      b.nor.push(n.x, n.y, n.z);
      b.uv.push((s / sides) * Math.PI * 2 * r0, ring * len + p0.y * 0);
      b.extra.push(Math.min(1, p.y / height));
    }
  }
  for (let s = 0; s < sides; s++) {
    const a = base + s;
    const c = a + sides + 1;
    b.idx.push(a, c, a + 1, a + 1, c, c + 1);
  }
}

function toGeometry(b: Buf): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(b.pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(b.nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(b.uv, 2));
  g.setAttribute('aHeightK', new Float32BufferAttribute(b.extra, 1));
  g.setIndex(b.idx);
  return g;
}

export interface TreeGeometries {
  branches: BufferGeometry;
  leaves: BufferGeometry;
  leavesFar: BufferGeometry;
  branchesFar: BufferGeometry;
  blob: BufferGeometry;
}

interface LeafBuf extends Buf {
  rand: number[];
  center: number[];
}

function addLeaf(lb: LeafBuf, c: Vector3, n: Vector3, size: number, rot: number, r: () => number, height: number, blossomTint = 0): void {
  const nn = n.clone().normalize();
  const ref = Math.abs(nn.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
  const u = new Vector3().crossVectors(nn, ref).normalize();
  const v = new Vector3().crossVectors(nn, u).normalize();
  const cu = u.clone().multiplyScalar(Math.cos(rot)).addScaledVector(v, Math.sin(rot));
  const cv = new Vector3().crossVectors(nn, cu).normalize();
  const s = size * (0.75 + r() * 0.5);
  const base = lb.pos.length / 3;
  const rnd = r();
  const corners: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [a, bq] of corners) {
    lb.pos.push(c.x + cu.x * a * s + cv.x * bq * s, c.y + cu.y * a * s + cv.y * bq * s, c.z + cu.z * a * s + cv.z * bq * s);
    lb.nor.push(nn.x, nn.y, nn.z);
    lb.uv.push(a * 0.5 + 0.5, bq * 0.5 + 0.5);
    lb.extra.push(Math.min(1, Math.max(0, c.y / height)));
    lb.rand.push(rnd, blossomTint);
    lb.center.push(c.x, c.y, c.z);
  }
  lb.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function leafGeometry(lb: LeafBuf): BufferGeometry {
  const g = toGeometry(lb);
  g.setAttribute('aRand', new Float32BufferAttribute(lb.rand, 2));
  g.setAttribute('aCenter', new Float32BufferAttribute(lb.center, 3));
  return g;
}

export function generateTree(spec: TreeSpec, seed: number): TreeGeometries {
  const r = rng(seed);
  const br: Buf = newBuf();
  const brFar: Buf = newBuf();
  const lv: LeafBuf = { ...newBuf(), rand: [], center: [] };
  const lvFar: LeafBuf = { ...newBuf(), rand: [], center: [] };
  const H = spec.height;
  const tips: { p: Vector3; d: Vector3; len: number }[] = [];

  // trunk in 3 slightly bent segments
  let p = new Vector3(0, 0, 0);
  let d = new Vector3((r() - 0.5) * 0.08, 1, (r() - 0.5) * 0.08).normalize();
  const trunkLen = H * (spec.conifer ? 0.94 : spec.crownStart + 0.16);
  let rad = spec.trunkR;
  const nT = 3;
  for (let i = 0; i < nT; i++) {
    const q = p.clone().addScaledVector(d, trunkLen / nT);
    const r1 = rad * (spec.conifer ? 0.7 : 0.82);
    tube(br, p, q, rad, r1, 8, H);
    tube(brFar, p, q, rad, r1, 5, H);
    p = q;
    rad = r1;
    d = new Vector3(d.x + (r() - 0.5) * 0.25, d.y, d.z + (r() - 0.5) * 0.25).normalize();
  }

  const grow = (pos: Vector3, dir: Vector3, len: number, radius: number, depth: number): void => {
    const end = pos.clone().addScaledVector(dir, len);
    if (depth <= 1) tube(br, pos, end, radius, radius * 0.7, 4, H);
    else tube(br, pos, end, radius, radius * 0.7, 5, H);
    if (depth >= spec.levels - 2) tube(brFar, pos, end, radius, radius * 0.7, 4, H);
    if (depth >= spec.levels) {
      tips.push({ p: end, d: dir.clone(), len });
      return;
    }
    const n = spec.branching + (r() < 0.4 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const az = (i / n) * Math.PI * 2 + r() * 1.3;
      const el = spec.conifer ? -0.25 + r() * 0.5 : 0.25 + r() * 0.65;
      const side = new Vector3(Math.cos(az), 0, Math.sin(az));
      const nd = dir.clone().multiplyScalar(0.55).addScaledVector(side, 1.0 - el * 0.4).add(new Vector3(0, el - spec.droop * 0.35 * depth * 0.4, 0)).normalize();
      grow(end, nd, len * (0.66 + r() * 0.2), radius * 0.62, depth + 1);
    }
  };

  // primary limbs from the crown base
  const nLimbs = spec.conifer ? 22 : 6 + Math.round(r() * 2);
  for (let i = 0; i < nLimbs; i++) {
    const t = spec.conifer ? i / nLimbs : r() * 0.4;
    const from = new Vector3(0, H * spec.crownStart + (spec.conifer ? t * H * 0.78 : t * H * 0.18), 0);
    from.x += p.x * 0.0;
    const az = i * 2.399963 + r() * 0.5;
    const el = spec.conifer ? -0.2 : 0.35 + r() * 0.35;
    const cr = spec.conifer ? spec.crownR * (1 - t) : spec.crownR;
    const dir = new Vector3(Math.cos(az) * (1 - el * 0.3), el, Math.sin(az) * (1 - el * 0.3)).normalize();
    const len = cr * (spec.conifer ? 0.35 + 0.65 * (1 - t) : 0.42 + r() * 0.12);
    grow(from, dir, len, spec.trunkR * (spec.conifer ? 0.16 : 0.38) * (1 - t * 0.4), 1);
  }

  // leaf cards
  const perTip = Math.max(1, Math.round(spec.leafCount / Math.max(1, tips.length)));
  const nearSize = spec.leafSize;
  for (const t of tips) {
    for (let i = 0; i < perTip; i++) {
      const off = new Vector3((r() - 0.5) * 1.5, (r() - 0.5) * 1.1 - spec.droop * 0.5, (r() - 0.5) * 1.5);
      if (spec.conifer) off.multiplyScalar(0.6);
      const c = t.p.clone().add(off).addScaledVector(t.d, -t.len * r() * 0.6);
      const n = new Vector3(r() - 0.5, r() * 0.9 + 0.1 - spec.droop * 0.3, r() - 0.5);
      addLeaf(lv, c, n, nearSize, r() * Math.PI * 2, r, H, spec.blossom ? r() : 0);
    }
    // far level: a few larger cards per tip
    for (let i = 0; i < Math.max(1, Math.round(perTip / 4)); i++) {
      const off = new Vector3((r() - 0.5) * 1.6, (r() - 0.5) * 1.2, (r() - 0.5) * 1.6);
      const c = t.p.clone().add(off);
      addLeaf(lvFar, c, new Vector3(r() - 0.5, r() * 0.9 + 0.1, r() - 0.5), nearSize * 2.4, r() * Math.PI * 2, r, H, spec.blossom ? r() : 0);
    }
  }

  // crown blob (solid) for the farthest level
  const blob = newBuf();
  tube(blob, new Vector3(0, 0, 0), new Vector3(0, H * (spec.crownStart + 0.25), 0), spec.trunkR, spec.trunkR * 0.7, 5, H);
  const blobRand: number[] = new Array(blob.pos.length / 3).fill(0);
  const blobParts: BufferGeometry[] = [];
  const nBlobs = spec.conifer ? 1 : 4;
  for (let i = 0; i < nBlobs; i++) {
    const ico = spec.conifer ? new IcosahedronGeometry(1, 1) : new IcosahedronGeometry(1, 1);
    const rr = spec.conifer ? spec.crownR : spec.crownR * (0.55 + r() * 0.2);
    const cx = spec.conifer ? 0 : (r() - 0.5) * spec.crownR * 0.9;
    const cz = spec.conifer ? 0 : (r() - 0.5) * spec.crownR * 0.9;
    const cy = spec.conifer ? H * 0.5 : H * (spec.crownStart + 0.28) + rr * 0.55 + r() * 2;
    ico.scale(rr, spec.conifer ? H * 0.5 : rr * 0.78, rr);
    ico.translate(cx, cy, cz);
    blobParts.push(ico);
  }
  const blobGeo = toGeometry(blob);
  const merged = mergeBlob(blobGeo, blobParts, H);
  void blobRand;

  return {
    branches: toGeometry(br),
    branchesFar: toGeometry(brFar),
    leaves: leafGeometry(lv),
    leavesFar: leafGeometry(lvFar),
    blob: merged
  };
}

/** Merge the trunk tube and foliage blobs into one geometry; foliage gets aBlob = 1. */
function mergeBlob(trunk: BufferGeometry, parts: BufferGeometry[], H: number): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const hk: number[] = [];
  const blobFlag: number[] = [];
  const idx: number[] = [];
  const add = (g: BufferGeometry, flag: number): void => {
    const base = pos.length / 3;
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const u = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      uv.push(u.getX(i), u.getY(i));
      hk.push(Math.min(1, p.getY(i) / H));
      blobFlag.push(flag);
    }
    const ix = g.index;
    if (ix) for (let i = 0; i < ix.count; i++) idx.push(base + ix.getX(i));
    else for (let i = 0; i < p.count; i++) idx.push(base + i);
  };
  add(trunk, 0);
  for (const g of parts) add(g, 1);
  const out = new BufferGeometry();
  out.setAttribute('position', new Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  out.setAttribute('aHeightK', new Float32BufferAttribute(hk, 1));
  out.setAttribute('aBlob', new Float32BufferAttribute(blobFlag, 1));
  out.setIndex(idx);
  return out;
}
