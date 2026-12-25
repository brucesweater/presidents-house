/**
 * South Front: the semi-elliptical bow (Diplomatic Reception Room / Blue Room / Yellow Oval Room)
 * with curved walls and windows, and the South Portico (1824): six Ionic columns around the bow,
 * a rusticated base, the Truman Balcony at Second Floor level, a curved entablature, and the
 * double curving stairs down to the South Lawn.
 */
import {
  ExtrudeGeometry, Group, InstancedMesh, Matrix4, Mesh, Quaternion, Shape, Vector3, type BufferGeometry
} from 'three';
import { LV } from '../site/layout';
import { BowCurve, bendWallOntoBow } from './bend';
import { buildBalustrade } from './balustrade';
import { BOW, W_GROUND_ARCH, W_SECOND, Y } from './dims';
import { buildColumn, columnMatrix } from './column';
import { dentilsAlong } from './entablature';
import { WindowBatcher } from './facade';
import { boxM, mergeTransformed, rampWall } from './geo';
import type { MaterialSet } from './materials';
import { corniceProfile, planArc, sweep } from './profiles';
import { wallPanel, type HoleRect } from './wall';
import type { WindowSpec } from './window';

export const SOUTH_PORTICO = {
  rxC: 9.9,
  rzC: 8.9,
  colR0: 0.62,
  nCols: 6,
  baseRx: 10.9,
  baseRz: 9.9,
  stairW: 2.2,
  steps: 26,
  balconyY: 11.6
} as const;

const W_BOW_STATE: WindowSpec = { w: 1.75, h: 4.75, ped: 'tri', cols: 3, rows: 4 };
const W_BOW_STATE_SEG: WindowSpec = { ...W_BOW_STATE, ped: 'seg' };
const BOW_T = [Math.PI / 2 + 0.62, Math.PI / 2, Math.PI / 2 - 0.62] as const;

type Part = { geometry: BufferGeometry; matrix: Matrix4 };

/** Flat ring sector between two semi-ellipses (centre (0,cz)) extruded from y0 up to y1. */
export function ringSector(
  rxO: number, rzO: number, rxI: number, rzI: number, cz: number, y0: number, y1: number, t0 = 0, t1 = Math.PI
): ExtrudeGeometry {
  const s = new Shape();
  const n = 40;
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n;
    const x = rxO * Math.cos(t);
    const z = cz + rzO * Math.sin(t);
    if (i === 0) s.moveTo(x, -z);
    else s.lineTo(x, -z);
  }
  for (let i = n; i >= 0; i--) {
    const t = t0 + ((t1 - t0) * i) / n;
    s.lineTo(rxI * Math.cos(t), -(cz + rzI * Math.sin(t)));
  }
  const g = new ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: 8 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0, 0);
  return g;
}

function bowWalls(m: MaterialSet, g: Group, curve: BowCurve): void {
  const depth = 0.9;
  const L = curve.length;
  const ground: HoleRect[] = [];
  const upper: HoleRect[] = [];
  for (const t of BOW_T) {
    const s = curve.sAt(t);
    ground.push({ x: s, y: Y.groundSill, w: W_GROUND_ARCH.w, h: W_GROUND_ARCH.h, arch: true });
    upper.push({ x: s, y: LV.stateFloor + 0.25, w: W_BOW_STATE.w, h: W_BOW_STATE.h });
    upper.push({ x: s, y: Y.secondSill, w: W_SECOND.w, h: W_SECOND.h });
  }
  const mk = (y0: number, y1: number, holes: HoleRect[], mat: MaterialSet['stone']): void => {
    const flat = wallPanel({ x0: -L / 2, x1: L / 2, y0, y1, depth, holes });
    const bent = bendWallOntoBow(flat, curve, depth, 0.4);
    flat.dispose();
    const mesh = new Mesh(bent, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  };
  mk(-1.2, LV.stateFloor, ground, m.stoneRustic);
  mk(LV.stateFloor, LV.secondTop, upper, m.stone);

  // windows
  const batch = new WindowBatcher();
  BOW_T.forEach((t, i) => {
    const s = curve.sAt(t);
    const specs: [WindowSpec, number][] = [
      [W_GROUND_ARCH, Y.groundSill],
      [i === 1 ? W_BOW_STATE : W_BOW_STATE_SEG, LV.stateFloor + 0.25],
      [W_SECOND, Y.secondSill]
    ];
    for (const [spec, y] of specs) batch.add(spec, curve.frame(s, y), 'bow');
  });
  batch.build(m, g);
}

function portico(m: MaterialSet, g: Group): void {
  const P = SOUTH_PORTICO;
  const cz = BOW.cz;
  const yTop = LV.secondTop;
  const put = (geo: BufferGeometry, mat: MaterialSet['stone'], cast = true): Mesh => {
    const mesh = new Mesh(geo, mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };

  // Rusticated base carrying the porch floor
  put(ringSector(P.baseRx, P.baseRz, BOW.rx - 0.8, BOW.rz - 0.8, cz, -1.5, LV.stateFloor - 0.16), m.stoneRustic);
  put(ringSector(P.baseRx + 0.22, P.baseRz + 0.22, BOW.rx - 0.8, BOW.rz - 0.8, cz, LV.stateFloor - 0.16, LV.stateFloor), m.stoneSmooth);

  // Columns
  const geo = buildColumn({ r0: P.colR0, height: yTop - LV.stateFloor, order: 'ionic' });
  const mats: Matrix4[] = [];
  for (let i = 0; i < P.nCols; i++) {
    const t = (i * Math.PI) / (P.nCols - 1);
    const x = P.rxC * Math.cos(t);
    const z = cz + P.rzC * Math.sin(t);
    const tx = P.rxC * Math.sin(t);
    const tz = -P.rzC * Math.cos(t);
    mats.push(columnMatrix(x, LV.stateFloor, z, Math.atan2(-tz, tx)));
  }
  const cols = new InstancedMesh(geo, m.stoneSmooth, mats.length);
  mats.forEach((mm, i) => cols.setMatrixAt(i, mm));
  cols.instanceMatrix.needsUpdate = true;
  cols.castShadow = true;
  cols.receiveShadow = true;
  g.add(cols);

  // Entablature around the columns, with dentils
  const off = 0.49;
  const path = planArc(0, cz, P.rxC + off, P.rzC + off, yTop, 0, Math.PI, 44);
  put(sweep(corniceProfile(), path), m.stoneSmooth);
  put(mergeTransformed(dentilsAlong(path, yTop, false)), m.stoneSmooth);

  // Porch ceiling and roof slab
  put(ringSector(P.rxC + 0.2, P.rzC + 0.2, BOW.rx, BOW.rz, cz, yTop - 0.36, yTop), m.stoneSmooth);
  put(ringSector(P.rxC + off + 0.5, P.rzC + off + 0.5, BOW.rx + 1.0, BOW.rz + 1.0, cz, yTop + 2.55, yTop + 2.72), m.roofMetal);

  // Truman Balcony: floor slab and balustrade between the columns
  put(ringSector(P.rxC - 0.35, P.rzC - 0.35, BOW.rx, BOW.rz, cz, P.balconyY - 0.45, P.balconyY), m.stoneSmooth);
  const bal = planArc(0, cz, P.rxC - 0.85, P.rzC - 0.85, P.balconyY, 0, Math.PI, 40);
  g.add(buildBalustrade(bal, m.stoneSmooth, { height: 1.08, pedestalEvery: 3.3 }).group);

  // Porch-edge balustrade beside the stairs (both sides), leaving the central landing open
  for (const [a0, a1] of [[0.05, Math.PI / 2 - 0.42], [Math.PI / 2 + 0.42, Math.PI - 0.05]] as const) {
    const edge = planArc(0, cz, P.baseRx - 0.2, P.baseRz - 0.2, LV.stateFloor, a0, a1, 22);
    g.add(buildBalustrade(edge, m.stoneSmooth, { height: 1.0, pedestalEvery: 3.4 }).group);
  }

  // Double curving stairs (solid stone flights climbing toward the centre) and central landing
  const rise = LV.stateFloor / P.steps;
  const stepParts: Part[] = [];
  const rMx = P.baseRx + P.stairW / 2;
  const rMz = P.baseRz + P.stairW / 2;
  const rOx = rMx + P.stairW / 2 + 0.2;
  const rOz = rMz + P.stairW / 2 + 0.2;
  const t0 = 0.05;
  const t1 = Math.PI / 2 - 0.17;
  const dt = (t1 - t0) / P.steps;
  for (const side of [1, -1] as const) {
    const cl: { x: number; z: number }[] = [];
    const tops: number[] = [];
    for (let k = 0; k < P.steps; k++) {
      const tt = t0 + (k + 0.5) * dt;
      const t = side === 1 ? tt : Math.PI - tt;
      const h = (k + 1) * rise;
      const cx = rMx * Math.cos(t);
      const czz = cz + rMz * Math.sin(t);
      const tx = -rMx * Math.sin(t) * side;
      const tz = rMz * Math.cos(t) * side;
      const yaw = Math.atan2(tx, tz);
      const arc = Math.hypot(tx, tz) * dt * 1.02;
      const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw);
      stepParts.push({ geometry: boxM(P.stairW, h + 1.5, arc), matrix: new Matrix4().compose(new Vector3(cx, (h - 1.5) / 2, czz), q, new Vector3(1, 1, 1)) });
      cl.push({ x: rOx * Math.cos(t), z: cz + rOz * Math.sin(t) });
      tops.push(h + 0.98);
    }
    // extend the wall a little past the lowest step so it meets the ground smoothly
    put(rampWall(cl, tops, 0.42, -1.5), m.stoneSmooth);
  }
  put(mergeTransformed(stepParts), m.stoneSmooth);
  const landZ = cz + (P.baseRz + P.stairW) / 2 + P.baseRz / 2 - 0.4;
  put(boxM(3.9, LV.stateFloor + 1.5, P.stairW + 0.4), m.stoneSmooth).position.set(0, (LV.stateFloor - 1.5) / 2, landZ);
}

export function buildSouthFront(m: MaterialSet): Group {
  const g = new Group();
  g.name = 'SouthFront';
  const curve = new BowCurve(BOW.rx, BOW.rz, BOW.cz);
  bowWalls(m, g, curve);
  portico(m, g);
  return g;
}
