/**
 * Facade builder: an extruded wall (rusticated lower panel + coursed upper panel) with real
 * openings, and windows placed from data. Everything is merged per material (few draw calls).
 */
import { BufferGeometry, Float32BufferAttribute, Group, LOD, Matrix4, Mesh, Vector3 } from 'three';
import { RES } from '../site/layout';
import type { MaterialSet } from './materials';
import { mergeTransformed } from './geo';
import { FACES, faceMatrix, toLocalX, wallPanel, type FaceId, type HoleRect } from './wall';
import { buildWindow, type SashGrid, type WindowDetail, type WindowParts, type WindowSpec } from './window';

export interface OpeningSpec {
  /** World coordinate along the face (x for north/south, z for east/west). */
  along: number;
  /** World y of the sill (bottom of the opening). */
  y: number;
  spec: WindowSpec;
}

export interface FacadeSpec {
  face: FaceId;
  /** Half-length of the face along its axis. */
  half: number;
  /** World coordinate of the outer wall plane on the normal axis. */
  outer: number;
  /** Bottom y of the wall panels. */
  baseY: number;
  /** Y where the rusticated base ends and the coursed wall begins. */
  baseTop: number;
  /** Top y of the wall panels (bottom of the entablature). */
  topY: number;
  windows: readonly OpeningSpec[];
  /** Extra openings in the upper panel (e.g. the north door), in world along-coordinates. */
  extraHoles?: readonly { along: number; y: number; w: number; h: number; arch?: boolean }[];
  /** Skip window generation for these opening indices (used when a bow replaces them). */
  skip?: ReadonlySet<number>;
  /** Centre of the face along its axis (default 0). */
  centre?: number;
  /** Override wall materials (e.g. painted brick for the wings). */
  wallMat?: { lower?: import('three').Material; upper?: import('three').Material };
}

export interface FacadeResult {
  group: Group;
  windowCount: number;
}

const cache = new Map<string, WindowParts>();

export function windowParts(spec: WindowSpec, detail: WindowDetail = 'high'): WindowParts {
  const key = `${detail}:${JSON.stringify(spec)}`;
  let p = cache.get(key);
  if (!p) {
    p = buildWindow(spec, detail);
    cache.set(key, p);
  }
  return p;
}

export function clearWindowCache(): void {
  for (const p of cache.values()) {
    p.stone.dispose();
    p.wood.dispose();
    p.glass.dispose();
  }
  cache.clear();
}

/** Copy of a glass geometry with the per-window interior room id and (optionally) the sash grid. */
export function withRoom(g: BufferGeometry, room: number, grid: SashGrid | null = null): BufferGeometry {
  const c = g.clone();
  const n = c.getAttribute('position').count;
  c.setAttribute('aRoom', new Float32BufferAttribute(new Float32Array(n).fill(room), 1));
  const a = new Float32Array(n * 4);
  const b = new Float32Array(n * 4);
  if (grid) {
    for (let i = 0; i < n; i++) {
      a.set([grid.cols, grid.rows, grid.inset, grid.ymid], i * 4);
      b.set([grid.y0, grid.y1, grid.mwx, grid.mwy], i * 4);
    }
  }
  c.setAttribute('aGridA', new Float32BufferAttribute(a, 4));
  c.setAttribute('aGridB', new Float32BufferAttribute(b, 4));
  return c;
}

let roomCounter = 0;

/** Next pseudo-random room id in [0,1) for the glass interior shader. */
export function nextRoom(): number {
  roomCounter += 1;
  return (roomCounter * 0.6180339887) % 1;
}

type Part = { geometry: BufferGeometry; matrix: Matrix4 };

/** Distance (m) beyond which windows switch to the light-weight level with shader muntins. */
export const WINDOW_LOD_DISTANCE = 46;

/**
 * Collects windows and emits, per spatial chunk: one shadow-casting stone mesh (surrounds, sills,
 * pediments) and a two-level LOD for sashes + glass (real muntins near, shader muntins far).
 */
export class WindowBatcher {
  private readonly items: { spec: WindowSpec; matrix: Matrix4; chunk: string; room: number }[] = [];

  add(spec: WindowSpec, matrix: Matrix4, chunk = 'a'): void {
    this.items.push({ spec, matrix, chunk, room: nextRoom() });
  }

  build(m: MaterialSet, parent: Group): number {
    const chunks = new Map<string, typeof this.items>();
    for (const it of this.items) {
      const list = chunks.get(it.chunk);
      if (list) list.push(it);
      else chunks.set(it.chunk, [it]);
    }
    for (const list of chunks.values()) {
      const c = new Vector3();
      for (const it of list) c.add(new Vector3().setFromMatrixPosition(it.matrix));
      c.divideScalar(list.length);
      const toLocal = new Matrix4().makeTranslation(-c.x, -c.y, -c.z);
      const stone: Part[] = [];
      const woodHi: Part[] = [];
      const woodLo: Part[] = [];
      const glassHi: Part[] = [];
      const glassLo: Part[] = [];
      for (const it of list) {
        const mat = new Matrix4().multiplyMatrices(toLocal, it.matrix);
        const hi = windowParts(it.spec, 'high');
        const lo = windowParts(it.spec, 'low');
        stone.push({ geometry: hi.stone, matrix: mat });
        woodHi.push({ geometry: hi.wood, matrix: mat });
        woodLo.push({ geometry: lo.wood, matrix: mat });
        glassHi.push({ geometry: withRoom(hi.glass, it.room, null), matrix: mat });
        glassLo.push({ geometry: withRoom(lo.glass, it.room, lo.grid), matrix: mat });
      }
      const mk = (parts: Part[], mat: MaterialSet['stone'], cast: boolean): Mesh => {
        const mesh = new Mesh(mergeTransformed(parts), mat);
        mesh.castShadow = cast;
        mesh.receiveShadow = true;
        return mesh;
      };
      const stoneMesh = mk(stone, m.stoneSmooth, true);
      stoneMesh.position.copy(c);
      parent.add(stoneMesh);
      const hi = new Group();
      hi.add(mk(woodHi, m.paintWood, false), mk(glassHi, m.glass, false));
      const lo = new Group();
      lo.add(mk(woodLo, m.paintWood, false), mk(glassLo, m.glass, false));
      const lod = new LOD();
      lod.addLevel(hi, 0);
      lod.addLevel(lo, WINDOW_LOD_DISTANCE);
      lod.position.copy(c);
      parent.add(lod);
    }
    return this.items.length;
  }
}

export function buildFacade(m: MaterialSet, s: FacadeSpec): FacadeResult {
  const group = new Group();
  group.name = `Facade-${s.face}`;
  const f = FACES[s.face];
  const depth = 0.9;
  const outerPt = new Vector3();
  if (f.axis === 'x') outerPt.set(0, 0, s.outer);
  else outerPt.set(s.outer, 0, 0);
  const pm = faceMatrix(s.face, outerPt, depth);
  const half = s.half;
  const centre = s.centre ?? 0;
  const shift = new Matrix4().makeTranslation(toLocalX(s.face, centre), 0, 0);
  const lx = (along: number): number => toLocalX(s.face, along) - toLocalX(s.face, centre);

  // Panel holes in local x (viewer-right positive)
  const upperHoles: HoleRect[] = [];
  const lowerHoles: HoleRect[] = [];
  for (const o of s.windows) {
    const hole: HoleRect = { x: lx(o.along), y: o.y, w: o.spec.w, h: o.spec.h, arch: o.spec.arch };
    (o.y + o.spec.h <= s.baseTop ? lowerHoles : upperHoles).push(hole);
  }
  for (const e of s.extraHoles ?? []) {
    upperHoles.push({ x: lx(e.along), y: e.y, w: e.w, h: e.h, arch: e.arch });
  }

  const lower = new Mesh(
    wallPanel({ x0: -half, x1: half, y0: s.baseY, y1: s.baseTop, depth, holes: lowerHoles }).applyMatrix4(shift).applyMatrix4(pm),
    s.wallMat?.lower ?? m.stoneRustic
  );
  const upper = new Mesh(
    wallPanel({ x0: -half, x1: half, y0: s.baseTop, y1: s.topY, depth, holes: upperHoles }).applyMatrix4(shift).applyMatrix4(pm),
    s.wallMat?.upper ?? m.stone
  );
  for (const w of [lower, upper]) {
    w.castShadow = true;
    w.receiveShadow = true;
    group.add(w);
  }

  // Windows (batched into LOD chunks ~13 m wide)
  const batch = new WindowBatcher();
  s.windows.forEach((o, i) => {
    if (s.skip?.has(i)) return;
    const c = new Vector3();
    if (f.axis === 'x') c.set(o.along, o.y, s.outer);
    else c.set(s.outer, o.y, o.along);
    batch.add(o.spec, faceMatrix(s.face, c, 0), `${s.face}${Math.floor((o.along - centre + half) / 13)}`);
  });
  const count = batch.build(m, group);
  void RES;
  return { group, windowCount: count };
}
