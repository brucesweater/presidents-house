/**
 * Moulding profiles and the sweep engine that turns them into geometry.
 *
 * A Profile is an open polyline of (a, b) points: `a` = offset outward from the wall plane,
 * `b` = height. Points run counter-clockwise around the visible outline, from the wall-contact
 * at the bottom to the wall-contact at the top, so the outward normal is to the right of travel.
 * sweep() extrudes a profile along a 3D path (straight runs, arcs, closed perimeters) with
 * mitred corners, analytic normals and UVs in metres.
 */
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

export type Pt = readonly [number, number];
export type Profile = readonly Pt[];

export interface SweepOpts {
  closed?: boolean;
  up?: Vector3;
  /** Metres to add to the u (along-path) UV coordinate. */
  uOffset?: number;
}

const UP = new Vector3(0, 1, 0);

/** Points on an arc in (a,b) space, inclusive, angles in radians (counter-clockwise from +a). */
export function arcPts(ca: number, cb: number, r: number, a0: number, a1: number, n: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = a0 + ((a1 - a0) * i) / n;
    out.push([ca + Math.cos(t) * r, cb + Math.sin(t) * r]);
  }
  return out;
}

export function scaleProfile(p: Profile, sa: number, sb = sa): Profile {
  return p.map(([a, b]) => [a * sa, b * sb] as Pt);
}

export function sweep(profile: Profile, path: readonly Vector3[], opts: SweepOpts = {}): BufferGeometry {
  const up = opts.up ?? UP;
  const closed = opts.closed ?? false;
  const n = path.length;
  const segs = profile.length - 1;
  if (n < 2 || segs < 1) return new BufferGeometry();

  // Outward normals of each path segment (up × tangent)
  const segCount = closed ? n : n - 1;
  const segN: Vector3[] = [];
  for (let i = 0; i < segCount; i++) {
    const t = new Vector3().subVectors(path[(i + 1) % n]!, path[i]!).normalize();
    segN.push(new Vector3().crossVectors(up, t).normalize());
  }
  // Mitred outward direction at each path vertex, scaled so the perpendicular offset is constant.
  const vertOut: Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const prev = closed ? segN[(i - 1 + segCount) % segCount]! : segN[Math.max(0, i - 1)]!;
    const next = closed ? segN[i % segCount]! : segN[Math.min(segCount - 1, i)]!;
    const m = new Vector3().addVectors(prev, next);
    const d = 1 + prev.dot(next);
    m.multiplyScalar(1 / Math.max(d, 0.35));
    vertOut.push(m);
  }
  const nrmOut: Vector3[] = vertOut.map((v) => v.clone().normalize());

  // Cumulative path length for u
  const cum: number[] = [opts.uOffset ?? 0];
  for (let i = 1; i < n + (closed ? 1 : 0); i++) {
    cum.push(cum[i - 1]! + path[i % n]!.distanceTo(path[(i - 1) % n]!));
  }
  // Cumulative profile length for v
  const pv: number[] = [0];
  for (let k = 1; k <= segs; k++) {
    const [a0, b0] = profile[k - 1]!;
    const [a1, b1] = profile[k]!;
    pv.push(pv[k - 1]! + Math.hypot(a1 - a0, b1 - b0));
  }

  const rings = closed ? n + 1 : n;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const tmp = new Vector3();

  // Each profile segment owns its vertices (hard edges between mouldings, smooth along the path).
  for (let k = 0; k < segs; k++) {
    const [a0, b0] = profile[k]!;
    const [a1, b1] = profile[k + 1]!;
    const dl = Math.hypot(a1 - a0, b1 - b0) || 1;
    const na = (b1 - b0) / dl;
    const nb = -(a1 - a0) / dl;
    const base = pos.length / 3;
    for (let i = 0; i < rings; i++) {
      const vi = i % n;
      const o = vertOut[vi]!;
      const p = path[vi]!;
      for (const [a, b, v] of [[a0, b0, pv[k]!], [a1, b1, pv[k + 1]!]] as const) {
        tmp.copy(p).addScaledVector(o, a).addScaledVector(up, b);
        pos.push(tmp.x, tmp.y, tmp.z);
        tmp.copy(nrmOut[vi]!).multiplyScalar(na).addScaledVector(up, nb).normalize();
        nor.push(tmp.x, tmp.y, tmp.z);
        uv.push(cum[i]!, v);
      }
    }
    for (let i = 0; i < rings - 1; i++) {
      const a = base + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
  }

  // Fix winding: compare the first triangle's geometric normal with the analytic normal.
  const g = new BufferGeometry();
  if (idx.length >= 3) {
    const P = (i: number): Vector3 => new Vector3(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!);
    const p0 = P(idx[0]!);
    const e1 = P(idx[1]!).sub(p0);
    const e2 = P(idx[2]!).sub(p0);
    const gn = e1.cross(e2);
    const an = new Vector3(nor[idx[0]! * 3]!, nor[idx[0]! * 3 + 1]!, nor[idx[0]! * 3 + 2]!);
    if (gn.dot(an) < 0) {
      for (let i = 0; i < idx.length; i += 3) {
        const t = idx[i + 1]!;
        idx[i + 1] = idx[i + 2]!;
        idx[i + 2] = t;
      }
    }
  }
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Straight two-point path. */
export function line(a: Vector3, b: Vector3): Vector3[] {
  return [a.clone(), b.clone()];
}

/** Points along an ellipse arc in plan (x,z) at height y; angles measured from +X toward +Z. */
export function planArc(cx: number, cz: number, rx: number, rz: number, y: number, a0: number, a1: number, n: number): Vector3[] {
  const out: Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = a0 + ((a1 - a0) * i) / n;
    out.push(new Vector3(cx + Math.cos(t) * rx, y, cz + Math.sin(t) * rz));
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Standard mouldings (unit sizes in metres; scale with scaleProfile).
// ---------------------------------------------------------------------------------------------

/** Plain fascia with a small fillet. */
export const FASCIA: Profile = [[0, 0], [0.02, 0], [0.02, 0.36], [0, 0.36]];

/** Ovolo (quarter round) growing outward and up. */
export function ovolo(w: number, h: number): Profile {
  const pts = arcPts(0, 0, 1, -Math.PI / 2, 0, 5).map(([a, b]) => [a * w, (b + 1) * h] as Pt);
  return [[0, 0], ...pts, [w, h], [0, h]] as Pt[];
}

/** Cyma recta (ogee) crown moulding: an S-curve from the wall out and up. */
export function cyma(w: number, h: number): Profile {
  const pts: Pt[] = [[0, 0]];
  const n = 10;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    pts.push([w * (3 * t * t - 2 * t * t * t), h * t]);
  }
  pts.push([0, h]);
  return pts;
}

/** Cavetto (concave quarter round). */
export function cavetto(w: number, h: number): Profile {
  const pts = arcPts(w, 0, 1, Math.PI, Math.PI / 2, 5).map(([a, b]) => [a * w, b * h] as Pt);
  return [[0, 0], ...pts, [0, h]] as Pt[];
}

/** Torus (bead / half round). */
export function torus(r: number): Profile {
  const pts = arcPts(0, r, r, -Math.PI / 2, Math.PI / 2, 8);
  return [[0, 0], ...pts, [0, 2 * r]] as Pt[];
}

/**
 * Classical main cornice profile (height ≈ 1 unit): architrave, frieze, dentil course,
 * bed moulding, corona with drip and sima. Dimensions in metres for a ≈2.7 m entablature.
 * `dentilBand` is the a/b range left clear for the dentil blocks (added separately).
 */
export const CORNICE_H = 2.7;
export const CORNICE_PROJ = 0.95;
export const DENTIL_BAND = { b0: 1.42, b1: 1.66, a: 0.03 } as const;

export function corniceProfile(): Profile {
  return [
    [0, 0],
    // architrave: two fasciae and a crown
    [0.06, 0], [0.06, 0.34], [0.10, 0.34], [0.10, 0.62], [0.18, 0.62], [0.18, 0.70], [0.12, 0.74],
    // frieze (plain, slightly proud)
    [0.06, 0.74], [0.06, 1.34],
    // dentil course sits here (block bodies are separate); a shadow line
    [0.03, 1.34], [0.03, 1.42],
    [0.03, 1.66], [0.10, 1.66], [0.16, 1.72], [0.22, 1.78],
    // bed moulding: ovolo
    [0.26, 1.82], [0.34, 1.90], [0.42, 2.02],
    // corona with drip
    [0.62, 2.02], [0.62, 2.06], [0.88, 2.06], [0.90, 2.10], [0.90, 2.34],
    // sima / cyma crown
    [0.82, 2.34], [0.72, 2.40], [0.64, 2.52], [0.60, 2.62], [0.52, 2.70],
    [0, 2.70]
  ];
}
