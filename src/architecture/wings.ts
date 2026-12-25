/**
 * West and East Wings and the colonnades that link them to the residence (modern configuration).
 * Blocks are painted brick with real openings; the Oval Office bay is bent onto a curve like the South bow.
 * (Earlier and later variants are assembled from these pieces in eras/wingVariants.ts.)
 */
import { ExtrudeGeometry, Group, InstancedMesh, Mesh, Shape, Vector3 } from 'three';
import { BowCurve, bendWallOntoBow } from './bend';
import { buildBalustrade } from './balustrade';
import { buildColumn, columnMatrix } from './column';
import { WindowBatcher, buildFacade, type OpeningSpec } from './facade';
import { boxM } from './geo';
import type { MaterialSet } from './materials';
import { corniceProfile, scaleProfile, sweep } from './profiles';
import { wallPanel } from './wall';
import type { WindowSpec } from './window';

export const W_WING: WindowSpec = { w: 1.15, h: 2.35, ped: 'none', cols: 2, rows: 3, sw: 0.14, setback: 0.2 };
export const W_WING_TALL: WindowSpec = { w: 1.4, h: 3.2, ped: 'none', cols: 3, rows: 4, sw: 0.16, setback: 0.2 };
export const W_WING_BASE: WindowSpec = { w: 0.9, h: 0.9, ped: 'none', cols: 2, rows: 2, sw: 0.1, setback: 0.15 };

export interface BlockSpec {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Floor levels (sill baselines) — the block rises from baseY to topY. */
  baseY: number;
  topY: number;
  /** Sill heights for window rows. */
  rows: readonly { y: number; spec: WindowSpec }[];
  /** Window pitch along each face. */
  pitch: number;
  /** Omit windows on these faces. */
  noWindows?: readonly ('north' | 'south' | 'east' | 'west')[];
  /** Skip window positions within these along-ranges per face. */
  gaps?: Partial<Record<'north' | 'south' | 'east' | 'west', readonly [number, number][]>>;
}

function alongPositions(a0: number, a1: number, pitch: number): number[] {
  const n = Math.max(1, Math.floor((a1 - a0) / pitch));
  const step = (a1 - a0) / n;
  return Array.from({ length: n }, (_, i) => a0 + step * (i + 0.5));
}

/** A rectangular painted-brick block with windows, cornice, parapet balustrade and flat roof. */
export function buildBlock(m: MaterialSet, b: BlockSpec, name: string): Group {
  const g = new Group();
  g.name = name;
  const faces = [
    { face: 'north' as const, half: (b.x1 - b.x0) / 2, outer: b.z0, centre: (b.x0 + b.x1) / 2, a0: b.x0 + 1.6, a1: b.x1 - 1.6 },
    { face: 'south' as const, half: (b.x1 - b.x0) / 2, outer: b.z1, centre: (b.x0 + b.x1) / 2, a0: b.x0 + 1.6, a1: b.x1 - 1.6 },
    { face: 'east' as const, half: (b.z1 - b.z0) / 2, outer: b.x1, centre: (b.z0 + b.z1) / 2, a0: b.z0 + 1.6, a1: b.z1 - 1.6 },
    { face: 'west' as const, half: (b.z1 - b.z0) / 2, outer: b.x0, centre: (b.z0 + b.z1) / 2, a0: b.z0 + 1.6, a1: b.z1 - 1.6 }
  ];
  for (const f of faces) {
    const windows: OpeningSpec[] = [];
    if (!b.noWindows?.includes(f.face)) {
      const gaps = b.gaps?.[f.face] ?? [];
      for (const a of alongPositions(f.a0, f.a1, b.pitch)) {
        if (gaps.some(([g0, g1]) => a > g0 && a < g1)) continue;
        for (const r of b.rows) windows.push({ along: a, y: r.y, spec: r.spec });
      }
    }
    const res = buildFacade(m, {
      face: f.face, half: f.half, outer: f.outer, centre: f.centre, baseY: b.baseY - 1.5, baseTop: b.baseY + 1.0, topY: b.topY,
      windows, wallMat: { lower: m.stoneRustic, upper: m.paintBrick }
    });
    g.add(res.group);
  }
  // cornice + parapet balustrade around the top
  const path = [
    new Vector3(b.x0, b.topY, b.z0), new Vector3(b.x1, b.topY, b.z0), new Vector3(b.x1, b.topY, b.z1), new Vector3(b.x0, b.topY, b.z1)
  ];
  const cornice = new Mesh(sweep(scaleProfile(corniceProfile(), 0.34), path, { closed: true }), m.stoneSmooth);
  cornice.castShadow = true;
  cornice.receiveShadow = true;
  g.add(cornice);
  const top = b.topY + 0.34 * 2.7;
  g.add(buildBalustrade(path.map((p) => new Vector3(p.x, top, p.z).add(new Vector3(Math.sign(p.x - (b.x0 + b.x1) / 2) * -0.2, 0, Math.sign(p.z - (b.z0 + b.z1) / 2) * -0.2))), m.stoneSmooth, { closed: true, height: 0.85, pedestalEvery: 6 }).group);
  const roof = new Mesh(boxM(b.x1 - b.x0, 0.4, b.z1 - b.z0), m.roofMetal);
  roof.position.set((b.x0 + b.x1) / 2, top - 0.25, (b.z0 + b.z1) / 2);
  roof.receiveShadow = true;
  g.add(roof);
  return g;
}

/** Semi-elliptical Oval Office bay attached to a block's south wall at x = cx. */
export function buildOvalBay(m: MaterialSet, cx: number, wallZ: number, y0: number, y1: number): Group {
  const g = new Group();
  g.name = 'OvalOfficeBay';
  const curve = new BowCurve(5.6, 4.3, wallZ);
  const depth = 0.7;
  const L = curve.length;
  const tt = [Math.PI / 2 + 0.55, Math.PI / 2, Math.PI / 2 - 0.55];
  const holes = tt.map((t) => ({ x: curve.sAt(t), y: y0 + 1.15, w: 1.35, h: 3.6 }));
  const upperHoles = tt.map((t) => ({ x: curve.sAt(t), y: y0 + 5.0, w: 1.15, h: 2.35 }));
  const flat = wallPanel({ x0: -L / 2, x1: L / 2, y0: y0 - 1.5, y1, depth, holes: [...holes, ...upperHoles] });
  const bent = bendWallOntoBow(flat, curve, depth, 0.4);
  flat.dispose();
  const wall = new Mesh(bent, m.paintBrick);
  wall.castShadow = true;
  wall.receiveShadow = true;
  g.add(wall);
  const batch = new WindowBatcher();
  for (const t of tt) {
    const s = curve.sAt(t);
    batch.add(W_WING_TALL, curve.frame(s, y0 + 1.15), 'oval');
    batch.add(W_WING, curve.frame(s, y0 + 5.0), 'oval');
  }
  batch.build(m, g);
  const capShape = new Shape();
  for (let i = 0; i <= 28; i++) {
    const a = (Math.PI * i) / 28;
    const x = 5.95 * Math.cos(a);
    const z = wallZ + 4.65 * Math.sin(a);
    if (i === 0) capShape.moveTo(x, -z);
    else capShape.lineTo(x, -z);
  }
  capShape.lineTo(-5.95, -(wallZ - 1.2));
  capShape.lineTo(5.95, -(wallZ - 1.2));
  const capGeo = new ExtrudeGeometry(capShape, { depth: 0.4, bevelEnabled: false, curveSegments: 8 });
  capGeo.rotateX(-Math.PI / 2);
  capGeo.translate(0, y1 - 0.05, 0);
  const cap = new Mesh(capGeo, m.roofMetal);
  cap.castShadow = true;
  cap.receiveShadow = true;
  g.add(cap);
  g.position.x = cx;
  return g;
}

/** Covered colonnade linking the residence (|x| = 25.6) to a wing at |x| = xEnd, on the side sgn. */
export function buildColonnade(m: MaterialSet, sgn: 1 | -1, xEnd: number): Group {
  const g = new Group();
  g.name = sgn < 0 ? 'WestColonnade' : 'EastColonnade';
  const x0 = 25.0;
  const x1 = xEnd;
  const len = x1 - x0;
  const zS = 2.3;
  const zN = -3.5;
  const yFloor = 0.15;
  const yRoof = 4.15;
  const cx = sgn * (x0 + len / 2);
  const add = (mesh: Mesh, cast = true): void => {
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    g.add(mesh);
  };
  const floor = new Mesh(boxM(len, 0.35, zS - zN), m.named('paving', '#b3afa4', {
    key: 'paving', stone: { block: 1.2, course: 0.8, joint: 0.02, depth: 0.004, seed: 5.1 }, wear: 0.7, snow: 1, flood: true, mist: true
  }, { roughness: 0.85 }));
  floor.position.set(cx, yFloor - 0.17, (zS + zN) / 2);
  add(floor, false);
  const roof = new Mesh(boxM(len, 0.5, zS - zN + 0.9), m.stoneSmooth);
  roof.position.set(cx, yRoof + 0.05, (zS + zN) / 2 + 0.2);
  add(roof);
  const n = Math.round(len / 2.55);
  const geo = buildColumn({ r0: 0.2, height: yRoof - yFloor - 0.2, order: 'tuscan' });
  const inst = new InstancedMesh(geo, m.stoneSmooth, n);
  for (let i = 0; i < n; i++) {
    const x = sgn * (x0 + (i + 0.5) * (len / n));
    inst.setMatrixAt(i, columnMatrix(x, yFloor, zS - 0.15, 0));
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.castShadow = true;
  inst.receiveShadow = true;
  g.add(inst);
  // solid wall on the north side, with tall arched windows between pilasters
  const wall = new Mesh(boxM(len, yRoof - yFloor, 0.6), m.paintBrick);
  wall.position.set(cx, (yRoof + yFloor) / 2, zN);
  add(wall);
  const cornice = new Mesh(
    sweep(scaleProfile(corniceProfile(), 0.22), sgn < 0
      ? [new Vector3(-x0, yRoof - 0.2, zS + 0.05), new Vector3(-x1, yRoof - 0.2, zS + 0.05)]
      : [new Vector3(x1, yRoof - 0.2, zS + 0.05), new Vector3(x0, yRoof - 0.2, zS + 0.05)]),
    m.stoneSmooth
  );
  add(cornice);
  const balPath = sgn < 0
    ? [new Vector3(-x1, yRoof + 0.3, zS + 0.1), new Vector3(-x0, yRoof + 0.3, zS + 0.1)]
    : [new Vector3(x1, yRoof + 0.3, zS + 0.1), new Vector3(x0, yRoof + 0.3, zS + 0.1)];
  g.add(buildBalustrade(balPath, m.stoneSmooth, { height: 0.85, pedestalEvery: 5 }).group);
  return g;
}

export function westWingSpec(): BlockSpec {
  return {
    x0: -90, x1: -54, z0: -38, z1: 6, baseY: 1.2, topY: 9.2,
    rows: [{ y: 2.6, spec: W_WING_TALL }, { y: 6.1, spec: W_WING }], pitch: 3.6,
    gaps: { east: [[-6, 2]] }
  };
}

export function eastWingSpec(): BlockSpec {
  return {
    x0: 54, x1: 84, z0: -26, z1: 4, baseY: 1.2, topY: 8.6,
    rows: [{ y: 2.5, spec: W_WING }, { y: 5.7, spec: W_WING }], pitch: 3.4
  };
}

export function buildWestWing(m: MaterialSet): Group {
  const g = new Group();
  g.name = 'WestWing';
  g.add(buildBlock(m, westWingSpec(), 'WestWingBlock'));
  g.add(buildOvalBay(m, -60, 6, 1.2, 9.2));
  g.add(buildColonnade(m, -1, 54));
  return g;
}

export function buildEastWing(m: MaterialSet): Group {
  const g = new Group();
  g.name = 'EastWing';
  g.add(buildBlock(m, eastWingSpec(), 'EastWingBlock'));
  g.add(buildColonnade(m, 1, 54));
  return g;
}

