/**
 * Column generator: plinth, Attic base (torus / scotia / torus), tapered shaft with entasis, and an
 * Ionic capital (astragal, echinus with egg-and-dart, volute rolls with spiral ridges, abacus).
 * Also a simple Tuscan/Doric variant for the colonnades. Origin = centre of the plinth bottom.
 * UVs are in metres so drum joints (every ~1.2 m) come from the stone shader.
 */
import {
  BoxGeometry, BufferGeometry, CylinderGeometry, LatheGeometry, Matrix4, Quaternion, SphereGeometry, TorusGeometry,
  Vector2, Vector3
} from 'three';
import { boxM, mergeTransformed } from './geo';
import { sweep, type Profile } from './profiles';

export interface ColumnSpec {
  /** Lower shaft radius (m). */
  r0: number;
  /** Total height from the plinth bottom to the top of the capital (m). */
  height: number;
  order: 'ionic' | 'tuscan';
  /** Shaft diminution at the top (0.16 = 16 %). */
  diminution?: number;
}

type Piece = { geometry: BufferGeometry; matrix: Matrix4 };
const I = new Matrix4();
const T = (x: number, y: number, z: number): Matrix4 => new Matrix4().makeTranslation(x, y, z);

/** Rescale a lathe's UVs to metres: u around (circumference), v along the profile (height). */
function metreLathe(g: LatheGeometry, circumference: number, height: number): LatheGeometry {
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * circumference, uv.getY(i) * height);
  return g;
}

function spiralPath(cx: number, cy: number, z: number, r0: number, turns: number, dir: 1 | -1, n = 40): Vector3[] {
  const pts: Vector3[] = [];
  const th1 = turns * Math.PI * 2;
  for (let i = 0; i <= n; i++) {
    const th = (th1 * i) / n;
    const r = r0 * Math.exp((-2.55 * th) / th1);
    pts.push(new Vector3(cx + Math.cos(dir * th + Math.PI) * r, cy + Math.sin(dir * th + Math.PI) * r, z));
  }
  return pts;
}

const RIDGE: Profile = [[0.014, 0], [0.014, 0.03], [-0.014, 0.03], [-0.014, 0]];

/** Ionic capital in units where the shaft-top diameter D = 1. Origin at the top of the shaft. */
function ionicCapital(): Piece[] {
  const out: Piece[] = [];
  // astragal
  out.push({ geometry: new TorusGeometry(0.5, 0.028, 8, 28).rotateX(Math.PI / 2), matrix: T(0, 0.028, 0) });
  // echinus (quarter round) as a lathe
  const ech: Vector2[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    ech.push(new Vector2(0.5 + 0.13 * Math.sin((t * Math.PI) / 2), 0.056 + 0.17 * t));
  }
  out.push({ geometry: metreLathe(new LatheGeometry(ech, 28), 3.6, 0.2), matrix: I });
  // egg and dart
  const egg = new SphereGeometry(1, 8, 6);
  const nEgg = 20;
  for (let i = 0; i < nEgg; i++) {
    const a = (i / nEgg) * Math.PI * 2;
    const r = 0.585;
    const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), a);
    const m = new Matrix4().compose(new Vector3(Math.cos(a) * r, 0.17, -Math.sin(a) * r), q, new Vector3(0.028, 0.048, 0.03));
    out.push({ geometry: egg, matrix: m });
    const a2 = a + Math.PI / nEgg;
    const dart = new BoxGeometry(0.014, 0.075, 0.02);
    const q2 = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), a2);
    out.push({ geometry: dart, matrix: new Matrix4().compose(new Vector3(Math.cos(a2) * 0.60, 0.165, -Math.sin(a2) * 0.60), q2, new Vector3(1, 1, 1)) });
  }
  // volute rolls (cylinders along z), spiral ridges on the front/back faces, balteus
  const rollY = 0.36;
  const depth = 0.64;
  for (const sx of [-1, 1]) {
    const x = sx * 0.63;
    out.push({ geometry: new CylinderGeometry(0.17, 0.17, depth, 20).rotateX(Math.PI / 2), matrix: T(x, rollY, 0) });
    out.push({ geometry: new TorusGeometry(0.175, 0.016, 6, 20), matrix: T(x, rollY, 0) });
    for (const sz of [-1, 1] as const) {
      const path = spiralPath(x, rollY, sz * (depth / 2), 0.155, 1.25, (sx * sz) as 1 | -1);
      const g = sweep(RIDGE, path, { up: new Vector3(0, 0, sz) });
      out.push({ geometry: g, matrix: I });
    }
  }
  // channel between the volutes and abacus
  out.push({ geometry: boxM(1.16, 0.20, depth * 0.94), matrix: T(0, 0.30, 0) });
  out.push({ geometry: boxM(1.72, 0.07, 0.86), matrix: T(0, 0.545, 0) });
  out.push({ geometry: boxM(1.66, 0.03, 0.80), matrix: T(0, 0.475, 0) });
  return out;
}

const CAPITAL_H = 0.58;

export function buildColumn(spec: ColumnSpec): BufferGeometry {
  const { r0, height } = spec;
  const dim = spec.diminution ?? 0.16;
  const rt = r0 * (1 - dim);
  const pieces: Piece[] = [];
  const plinthH = 0.36 * r0 * 1.6;
  const plinthW = r0 * 2.7;
  pieces.push({ geometry: boxM(plinthW, plinthH, plinthW), matrix: T(0, plinthH / 2, 0) });

  // Attic base
  const k = r0;
  const base: Vector2[] = [
    [1.34, 0], [1.36, 0.04], [1.32, 0.11], [1.22, 0.16], [1.12, 0.17], [1.02, 0.19], [0.96, 0.23], [0.96, 0.29],
    [1.02, 0.32], [1.12, 0.36], [1.16, 0.42], [1.10, 0.48], [1.02, 0.50], [1.0, 0.52]
  ].map(([r, y]) => new Vector2(r! * k, y! * k));
  const baseH = 0.52 * k;
  pieces.push({ geometry: metreLathe(new LatheGeometry(base, 32), 2 * Math.PI * r0, baseH), matrix: T(0, plinthH, 0) });

  const capH = spec.order === 'ionic' ? CAPITAL_H * (2 * rt) : 0.42 * r0 * 2;
  const shaftBottom = plinthH + baseH;
  const shaftH = height - shaftBottom - capH;
  const pts: Vector2[] = [];
  const n = 24;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const entasis = r0 * 0.014 * Math.sin(Math.PI * t);
    pts.push(new Vector2(r0 * (1 - dim * t) + entasis, shaftH * t));
  }
  pts.push(new Vector2(0.001, shaftH));
  pts.unshift(new Vector2(0.001, 0));
  pieces.push({ geometry: metreLathe(new LatheGeometry(pts, 40), 2 * Math.PI * r0, shaftH), matrix: T(0, shaftBottom, 0) });

  const top = shaftBottom + shaftH;
  if (spec.order === 'ionic') {
    const s = 2 * rt;
    for (const p of ionicCapital()) {
      pieces.push({ geometry: p.geometry, matrix: new Matrix4().makeTranslation(0, top, 0).multiply(new Matrix4().makeScale(s, s, s)).multiply(p.matrix) });
    }
  } else {
    // Tuscan: necking ring, echinus and abacus
    pieces.push({ geometry: new TorusGeometry(rt * 1.02, rt * 0.06, 6, 24).rotateX(Math.PI / 2), matrix: T(0, top + rt * 0.06, 0) });
    const ech: Vector2[] = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      ech.push(new Vector2(rt * (1.0 + 0.32 * Math.sin((t * Math.PI) / 2)), rt * (0.12 + 0.34 * t)));
    }
    pieces.push({ geometry: metreLathe(new LatheGeometry(ech, 24), 2 * Math.PI * rt, rt), matrix: T(0, top, 0) });
    pieces.push({ geometry: boxM(rt * 2.9, rt * 0.34, rt * 2.9), matrix: T(0, top + rt * 0.62, 0) });
  }
  return mergeTransformed(pieces);
}

/** Column with its base at y = 0 fits `spec.height`; helper for planting instances. */
export function columnMatrix(x: number, y: number, z: number, yaw = 0): Matrix4 {
  return new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw), new Vector3(1, 1, 1));
}
