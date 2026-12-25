/**
 * Small geometry helpers. All architecture geometry carries UVs in METRES (u along the surface,
 * v up) so the procedural ashlar/joint shader (shaderChunks.FRAG_STONE) needs no texture atlas.
 */
import { BoxGeometry, BufferGeometry, Float32BufferAttribute, type Object3D, Matrix4, Mesh, type Material, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Box whose UVs are in metres on every face. */
export function boxM(w: number, h: number, d: number): BoxGeometry {
  const g = new BoxGeometry(w, h, d);
  const uv = g.getAttribute('uv');
  const scale: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = scale[f]!;
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, uv.getX(k) * su, uv.getY(k) * sv);
    }
  }
  uv.needsUpdate = true;
  return g;
}

/** Merge geometries after baking a transform into each. Empty input returns an empty geometry. */
export function mergeTransformed(parts: { geometry: BufferGeometry; matrix: Matrix4 }[]): BufferGeometry {
  if (parts.length === 0) return new BufferGeometry();
  const list = parts.map((p) => {
    const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone();
    g.applyMatrix4(p.matrix);
    return g;
  });
  const merged = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  return merged ?? new BufferGeometry();
}

/** Accumulates transformed pieces and emits one merged mesh per material. */
export class GeoBatch {
  private readonly buckets = new Map<Material, { geometry: BufferGeometry; matrix: Matrix4 }[]>();

  add(material: Material, geometry: BufferGeometry, matrix: Matrix4): void {
    let b = this.buckets.get(material);
    if (!b) {
      b = [];
      this.buckets.set(material, b);
    }
    b.push({ geometry, matrix });
  }

  build(parent: Object3D, opts: { cast?: boolean; receive?: boolean; name?: string } = {}): Mesh[] {
    const out: Mesh[] = [];
    for (const [mat, parts] of this.buckets) {
      const m = new Mesh(mergeTransformed(parts), mat);
      m.castShadow = opts.cast ?? true;
      m.receiveShadow = opts.receive ?? true;
      if (opts.name) m.name = opts.name;
      parent.add(m);
      out.push(m);
    }
    this.buckets.clear();
    return out;
  }
}

/** Build a BufferGeometry from raw arrays (positions, uvs in metres, indices), computing normals. */
export function fromArrays(pos: number[], uv: number[], idx: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function v3(x: number, y: number, z: number, out: Vector3): Vector3 {
  return out.set(x, y, z);
}

/**
 * A continuous wall of constant thickness along a plan centreline whose top rises point by point
 * (stair cheek walls). Faces have their own vertices (hard edges); UVs are in metres.
 */
export function rampWall(cl: readonly { x: number; z: number }[], top: readonly number[], thick: number, bottom: number): BufferGeometry {
  const n = cl.length;
  const pos: number[] = [];
  const uv: number[] = [];
  const nor: number[] = [];
  const A: Vector3[] = [];
  const B: Vector3[] = [];
  const len: number[] = [0];
  for (let k = 0; k < n; k++) {
    const p0 = cl[Math.max(0, k - 1)]!;
    const p1 = cl[Math.min(n - 1, k + 1)]!;
    const tx = p1.x - p0.x;
    const tz = p1.z - p0.z;
    const l = Math.hypot(tx, tz) || 1;
    const nx = tz / l;
    const nz = -tx / l;
    A.push(new Vector3(cl[k]!.x + (nx * thick) / 2, 0, cl[k]!.z + (nz * thick) / 2));
    B.push(new Vector3(cl[k]!.x - (nx * thick) / 2, 0, cl[k]!.z - (nz * thick) / 2));
    if (k > 0) len.push(len[k - 1]! + Math.hypot(cl[k]!.x - cl[k - 1]!.x, cl[k]!.z - cl[k - 1]!.z));
  }
  const quad = (p: Vector3[], uvs: [number, number][], hint: Vector3): void => {
    const e1 = new Vector3().subVectors(p[1]!, p[0]!);
    const e2 = new Vector3().subVectors(p[2]!, p[0]!);
    const nn = new Vector3().crossVectors(e1, e2).normalize();
    const order = nn.dot(hint) >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    const fn = nn.dot(hint) >= 0 ? nn : nn.clone().negate();
    for (const i of order) {
      pos.push(p[i]!.x, p[i]!.y, p[i]!.z);
      uv.push(uvs[i]![0], uvs[i]![1]);
      nor.push(fn.x, fn.y, fn.z);
    }
  };
  const V3 = (v: Vector3, y: number): Vector3 => new Vector3(v.x, y, v.z);
  for (let k = 0; k < n - 1; k++) {
    const mid = new Vector3().addVectors(A[k]!, A[k + 1]!).sub(new Vector3().addVectors(B[k]!, B[k + 1]!)).normalize();
    quad([V3(A[k]!, bottom), V3(A[k + 1]!, bottom), V3(A[k + 1]!, top[k + 1]!), V3(A[k]!, top[k]!)],
      [[len[k]!, bottom], [len[k + 1]!, bottom], [len[k + 1]!, top[k + 1]!], [len[k]!, top[k]!]], mid);
    quad([V3(B[k]!, bottom), V3(B[k + 1]!, bottom), V3(B[k + 1]!, top[k + 1]!), V3(B[k]!, top[k]!)],
      [[len[k]!, bottom], [len[k + 1]!, bottom], [len[k + 1]!, top[k + 1]!], [len[k]!, top[k]!]], mid.clone().negate());
    quad([V3(A[k]!, top[k]!), V3(A[k + 1]!, top[k + 1]!), V3(B[k + 1]!, top[k + 1]!), V3(B[k]!, top[k]!)],
      [[len[k]!, 0], [len[k + 1]!, 0], [len[k + 1]!, thick], [len[k]!, thick]], new Vector3(0, 1, 0));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return g;
}
