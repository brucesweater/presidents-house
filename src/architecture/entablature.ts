/**
 * Perimeter entablature (architrave, frieze, dentils, cornice) and the string course, swept
 * around the plan of the main block including the South bow.
 */
import { Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import { LV, RES } from '../site/layout';
import { BOW } from './dims';
import { boxM } from './geo';
import { CORNICE_H, DENTIL_BAND, corniceProfile, planArc, sweep, type Profile } from './profiles';

/** Clockwise (seen from above) plan path around the block, NW → NE → SE → bow → SW. */
export function perimeterPath(y: number, inset = 0): Vector3[] {
  const hx = RES.halfW - inset;
  const hz = RES.halfD - inset;
  const brx = BOW.rx - inset;
  const brz = BOW.rz - inset;
  const pts: Vector3[] = [
    new Vector3(-hx, y, -hz),
    new Vector3(hx, y, -hz),
    new Vector3(hx, y, hz),
    new Vector3(brx, y, hz)
  ];
  const bow = planArc(0, hz, brx, brz, y, 0, Math.PI, 28);
  pts.push(...bow.slice(1, -1));
  pts.push(new Vector3(-brx, y, hz), new Vector3(-hx, y, hz));
  return pts;
}

export interface EntablatureResult {
  moulding: BufferGeometry;
  dentils: { geometry: BufferGeometry; matrix: Matrix4 }[];
}

/** Dentil blocks spaced along a path segment list, sitting on the frieze face. */
export function dentilsAlong(path: readonly Vector3[], y: number, closed: boolean): { geometry: BufferGeometry; matrix: Matrix4 }[] {
  const out: { geometry: BufferGeometry; matrix: Matrix4 }[] = [];
  const geo = boxM(0.15, DENTIL_BAND.b1 - DENTIL_BAND.b0 - 0.02, 0.13);
  const up = new Vector3(0, 1, 0);
  const n = path.length;
  const segs = closed ? n : n - 1;
  const pitch = 0.30;
  for (let i = 0; i < segs; i++) {
    const a = path[i]!;
    const b = path[(i + 1) % n]!;
    const t = new Vector3().subVectors(b, a);
    const len = t.length();
    t.normalize();
    const outward = new Vector3().crossVectors(up, t).normalize();
    const count = Math.max(1, Math.floor(len / pitch));
    const q = new Quaternion().setFromUnitVectors(new Vector3(1, 0, 0), t);
    for (let k = 0; k < count; k++) {
      const s = ((k + 0.5) * len) / count;
      const p = new Vector3().copy(a).addScaledVector(t, s).addScaledVector(outward, DENTIL_BAND.a + 0.06);
      p.y = y + (DENTIL_BAND.b0 + DENTIL_BAND.b1) / 2;
      out.push({ geometry: geo, matrix: new Matrix4().compose(p, q, new Vector3(1, 1, 1)) });
    }
  }
  return out;
}

/** Main entablature around the whole block. Its bottom sits at LV.secondTop. */
export function buildEntablature(): EntablatureResult {
  const y = LV.secondTop;
  const path = perimeterPath(y);
  const moulding = sweep(corniceProfile(), path, { closed: true });
  return { moulding, dentils: dentilsAlong(path, y, true) };
}

/** A straight entablature run (used by the porticoes) along x0→x1 at plan z, bottom at y. */
export function straightEntablature(x0: number, x1: number, z: number, y: number, outwardIsNorth: boolean): EntablatureResult {
  // path direction such that up × t points outward
  const a = new Vector3(outwardIsNorth ? x0 : x1, y, z);
  const b = new Vector3(outwardIsNorth ? x1 : x0, y, z);
  const path = [a, b];
  return { moulding: sweep(corniceProfile(), path), dentils: dentilsAlong(path, y, false) };
}

/** Thin string course (fascia with a drip) between storeys. */
export const STRING_COURSE: Profile = [
  [0, 0], [0.03, 0], [0.11, 0.05], [0.11, 0.16], [0.06, 0.20], [0.06, 0.28], [0, 0.28]
];

export const ENTABLATURE_HEIGHT = CORNICE_H;
