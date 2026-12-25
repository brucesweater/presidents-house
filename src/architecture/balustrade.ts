/**
 * Balustrade generator: instanced lathe balusters, swept rails and pedestals along any plan path
 * (straight runs, arcs, closed perimeters).
 */
import { BufferGeometry, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, Quaternion, Vector2, Vector3, type Material } from 'three';
import { boxM, mergeTransformed } from './geo';
import { sweep, type Profile } from './profiles';

const BALUSTER: [number, number][] = [
  [0.001, 0], [0.078, 0], [0.078, 0.045], [0.062, 0.07], [0.056, 0.13], [0.074, 0.20], [0.096, 0.30], [0.098, 0.37],
  [0.074, 0.46], [0.052, 0.52], [0.052, 0.58], [0.078, 0.62], [0.078, 0.68], [0.001, 0.68]
];

export function balusterGeometry(scale = 1): BufferGeometry {
  const g = new LatheGeometry(BALUSTER.map(([r, y]) => new Vector2(r * scale, y * scale)), 10);
  return g;
}

/** Bottom rail and top coping profiles (a = outward, b = up); the path is the balustrade axis. */
const RAIL_BOTTOM: Profile = [
  [0.15, 0], [0.15, 0.09], [0.12, 0.12], [0.12, 0.14], [-0.12, 0.14], [-0.12, 0.12], [-0.15, 0.09], [-0.15, 0]
];
const RAIL_TOP: Profile = [
  [0.17, 0], [0.17, 0.05], [0.14, 0.08], [0.15, 0.10], [0.16, 0.13], [0.09, 0.16], [-0.09, 0.16], [-0.16, 0.13], [-0.15, 0.10], [-0.14, 0.08], [-0.17, 0.05], [-0.17, 0]
];

export interface BalustradeOpts {
  /** Overall height including rails (default 1.05 m). */
  height?: number;
  closed?: boolean;
  /** Pedestal spacing target (m); pedestals are always placed at path vertices. */
  pedestalEvery?: number;
  pitch?: number;
}

export interface BalustradeParts {
  group: Group;
  /** Number of balusters generated (for stats/tests). */
  count: number;
}

/** Build a balustrade whose axis follows `path`; the base of the rails sits at the path's y. */
export function buildBalustrade(path: readonly Vector3[], mat: Material, opts: BalustradeOpts = {}): BalustradeParts {
  const height = opts.height ?? 1.05;
  const closed = opts.closed ?? false;
  const pitch = opts.pitch ?? 0.30;
  const pedEvery = opts.pedestalEvery ?? 5;
  const group = new Group();
  group.name = 'Balustrade';
  const n = path.length;
  const segs = closed ? n : n - 1;

  const railH = 0.14;
  const topH = 0.16;
  const balH = height - railH - topH;
  const scale = balH / 0.68;

  // Rails
  const rails = mergeTransformed([
    { geometry: sweep(RAIL_BOTTOM, path, { closed }), matrix: new Matrix4() },
    { geometry: sweep(RAIL_TOP, path, { closed }), matrix: new Matrix4().makeTranslation(0, height - topH, 0) }
  ]);
  const railMesh = new Mesh(rails, mat);
  railMesh.castShadow = true;
  railMesh.receiveShadow = true;
  group.add(railMesh);

  // Balusters (instanced) and pedestals
  const mats: Matrix4[] = [];
  const ped: { geometry: BufferGeometry; matrix: Matrix4 }[] = [];
  const pedGeo = boxM(0.42, height + 0.12, 0.42);
  const capGeo = boxM(0.52, 0.10, 0.52);
  const up = new Vector3(0, 1, 0);
  const addPed = (p: Vector3, yaw: number): void => {
    const q = new Quaternion().setFromAxisAngle(up, yaw);
    ped.push({ geometry: pedGeo, matrix: new Matrix4().compose(new Vector3(p.x, p.y + (height + 0.12) / 2, p.z), q, new Vector3(1, 1, 1)) });
    ped.push({ geometry: capGeo, matrix: new Matrix4().compose(new Vector3(p.x, p.y + height + 0.17, p.z), q, new Vector3(1, 1, 1)) });
  };
  const tang: Vector3[] = [];
  for (let i = 0; i < segs; i++) tang.push(new Vector3().subVectors(path[(i + 1) % n]!, path[i]!).normalize());
  let since = pedEvery;
  for (let i = 0; i < segs; i++) {
    const a = path[i]!;
    const b = path[(i + 1) % n]!;
    const t = tang[i]!;
    const len = a.distanceTo(b);
    const yaw = Math.atan2(t.x, t.z);
    const prev = i > 0 ? tang[i - 1]! : closed ? tang[segs - 1]! : null;
    const corner = prev === null || prev.angleTo(t) > 0.35;
    if (corner || since >= pedEvery) {
      addPed(a, yaw);
      since = 0;
    }
    const nPed = Math.max(0, Math.round(len / pedEvery) - 1);
    const clear = corner ? 0.38 : 0.05;
    const usable = Math.max(0, len - clear * 2);
    const count = Math.floor(usable / pitch);
    const step = count > 0 ? usable / count : 0;
    for (let k = 0; k <= count; k++) {
      const s2 = clear + k * step;
      const p = new Vector3().copy(a).addScaledVector(t, s2);
      mats.push(new Matrix4().compose(new Vector3(p.x, p.y + railH, p.z), new Quaternion(), new Vector3(1, 1, 1)));
    }
    for (let k = 1; k <= nPed; k++) {
      addPed(new Vector3().copy(a).addScaledVector(t, (len * k) / (nPed + 1)), yaw);
      since = 0;
    }
    since += len;
  }
  if (!closed) addPed(path[n - 1]!, 0);

  const bal = new InstancedMesh(balusterGeometry(scale), mat, mats.length);
  mats.forEach((m, i) => bal.setMatrixAt(i, m));
  bal.instanceMatrix.needsUpdate = true;
  bal.castShadow = true;
  bal.receiveShadow = true;
  bal.frustumCulled = true;
  group.add(bal);

  const pedMesh = new Mesh(mergeTransformed(ped), mat);
  pedMesh.castShadow = true;
  pedMesh.receiveShadow = true;
  group.add(pedMesh);
  return { group, count: mats.length };
}
