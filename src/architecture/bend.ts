/**
 * Curved walls: tessellate a flat extruded wall panel finely enough, then bend it onto a plan curve
 * (the South bow). Openings keep their reveals because the panel is bent as a solid.
 */
import { BufferGeometry, Float32BufferAttribute, Matrix4, Vector3 } from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Semi-ellipse in plan (centre cz on the wall line), parametrised by arc length s from the centre, east positive. */
export class BowCurve {
  private readonly ts: number[] = [];
  private readonly ss: number[] = [];
  readonly length: number;

  constructor(readonly rx: number, readonly rz: number, readonly cz: number, n = 720) {
    // t from π (west) to 0 (east); s runs −L/2 … +L/2
    let acc = 0;
    let prevX = -rx;
    let prevZ = 0;
    const raw: number[] = [0];
    this.ts.push(Math.PI);
    for (let i = 1; i <= n; i++) {
      const t = Math.PI - (Math.PI * i) / n;
      const x = rx * Math.cos(t);
      const z = rz * Math.sin(t);
      acc += Math.hypot(x - prevX, z - prevZ);
      raw.push(acc);
      this.ts.push(t);
      prevX = x;
      prevZ = z;
    }
    this.length = acc;
    for (const r of raw) this.ss.push(r - acc / 2);
  }

  /** Curve parameter t for arc-length s. */
  tAt(s: number): number {
    const ss = this.ss;
    if (s <= ss[0]!) return this.ts[0]!;
    if (s >= ss[ss.length - 1]!) return this.ts[this.ts.length - 1]!;
    let lo = 0;
    let hi = ss.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (ss[mid]! <= s) lo = mid;
      else hi = mid;
    }
    const f = (s - ss[lo]!) / (ss[hi]! - ss[lo]!);
    return this.ts[lo]! + (this.ts[hi]! - this.ts[lo]!) * f;
  }

  /** Arc length s for a parameter t. */
  sAt(t: number): number {
    const ts = this.ts;
    let lo = 0;
    let hi = ts.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (ts[mid]! >= t) lo = mid;
      else hi = mid;
    }
    const f = (ts[lo]! - t) / (ts[lo]! - ts[hi]!);
    return this.ss[lo]! + (this.ss[hi]! - this.ss[lo]!) * f;
  }

  point(t: number, y: number, out = new Vector3()): Vector3 {
    return out.set(this.rx * Math.cos(t), y, this.cz + this.rz * Math.sin(t));
  }

  normal(t: number, out = new Vector3()): Vector3 {
    return out.set(Math.cos(t) / this.rx, 0, Math.sin(t) / this.rz).normalize();
  }

  /** Unit tangent in the direction of increasing s (toward the east). */
  tangent(t: number, out = new Vector3()): Vector3 {
    return out.set(this.rx * Math.sin(t), 0, -this.rz * Math.cos(t)).normalize();
  }

  /** Basis matrix for an element on the curve at arc-length s and height y (X = tangent, Z = outward). */
  frame(s: number, y: number): Matrix4 {
    const t = this.tAt(s);
    const x = this.tangent(t);
    const z = this.normal(t);
    const m = new Matrix4().makeBasis(x, new Vector3(0, 1, 0), z);
    m.setPosition(this.point(t, y));
    return m;
  }
}

/** Split triangles until no edge is longer than maxEdge (input must be non-indexed with position/normal/uv). */
export function tessellate(src: BufferGeometry, maxEdge: number): BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src;
  const P = g.getAttribute('position');
  const N = g.getAttribute('normal');
  const U = g.getAttribute('uv');
  type V = [number, number, number, number, number, number, number, number]; // x y z nx ny nz u v
  const get = (i: number): V => [P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), U.getX(i), U.getY(i)];
  const mid = (a: V, b: V): V => a.map((v, k) => (v + b[k]!) / 2) as V;
  const d2 = (a: V, b: V): number => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const lim = maxEdge * maxEdge;
  const out: number[] = [];
  const stack: [V, V, V][] = [];
  for (let i = 0; i < P.count; i += 3) stack.push([get(i), get(i + 1), get(i + 2)]);
  while (stack.length) {
    const [a, b, c] = stack.pop()!;
    const dab = d2(a, b);
    const dbc = d2(b, c);
    const dca = d2(c, a);
    const m = Math.max(dab, dbc, dca);
    if (m <= lim) {
      for (const v of [a, b, c]) out.push(...v);
      continue;
    }
    if (m === dab) {
      const k = mid(a, b);
      stack.push([a, k, c], [k, b, c]);
    } else if (m === dbc) {
      const k = mid(b, c);
      stack.push([a, b, k], [a, k, c]);
    } else {
      const k = mid(c, a);
      stack.push([a, b, k], [k, b, c]);
    }
  }
  const res = new BufferGeometry();
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  for (let i = 0; i < out.length; i += 8) {
    pos.push(out[i]!, out[i + 1]!, out[i + 2]!);
    nor.push(out[i + 3]!, out[i + 4]!, out[i + 5]!);
    uv.push(out[i + 6]!, out[i + 7]!);
  }
  res.setAttribute('position', new Float32BufferAttribute(pos, 3));
  res.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  res.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return res;
}

/**
 * Bend a flat wall panel (local x = arc length s, y = height, z = 0…depth with the outer face at
 * z = depth) onto the curve. Returns a new geometry with creased normals.
 */
export function bendWallOntoBow(flat: BufferGeometry, curve: BowCurve, depth: number, maxEdge = 0.45): BufferGeometry {
  const t = tessellate(flat, maxEdge);
  const p = t.getAttribute('position');
  const tmpP = new Vector3();
  const tmpN = new Vector3();
  for (let i = 0; i < p.count; i++) {
    const s = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const tt = curve.tAt(s);
    curve.point(tt, y, tmpP);
    curve.normal(tt, tmpN);
    tmpP.addScaledVector(tmpN, z - depth);
    p.setXYZ(i, tmpP.x, tmpP.y, tmpP.z);
  }
  p.needsUpdate = true;
  t.deleteAttribute('normal');
  t.computeVertexNormals();
  return toCreasedNormals(t, Math.PI / 5);
}
