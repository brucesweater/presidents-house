/**
 * North Portico (Hoban, 1829–30): a pedimented porte-cochère with eight Ionic columns
 * (four across the front, two more along each side), a raised platform, entablature with dentils,
 * plain tympanum, coffered-look ceiling, the entrance door and the hanging iron lantern.
 */
import { BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, Vector3 } from 'three';
import { LV, RES } from '../site/layout';
import { buildColumn, columnMatrix } from './column';
import { buildDoor, buildLantern } from './entrance';
import { dentilsAlong } from './entablature';
import { boxM, mergeTransformed } from './geo';
import type { MaterialSet } from './materials';
import { corniceProfile, sweep, type Profile } from './profiles';

export const NORTH_PORTICO = {
  frontZ: -22.0,
  midZ: -17.5,
  rearZ: -13.4,
  xFront: [-6.975, -2.325, 2.325, 6.975] as const,
  xSide: 6.975,
  colR0: 0.65,
  planeZ: -22.47,
  planeX: 7.45,
  platformY: LV.stateFloor
} as const;

const RAKING_BIG: Profile = [
  [0.62, 0], [0.62, 0.10], [0.56, 0.20], [0.44, 0.30], [0.36, 0.38], [0.24, 0.44], [0.14, 0.44], [0.08, 0.34], [0.03, 0.26], [0, 0.22], [0, 0]
];

export function buildNorthPortico(m: MaterialSet): Group {
  const P = NORTH_PORTICO;
  const g = new Group();
  g.name = 'NorthPortico';
  const yTop = LV.secondTop;
  const colH = yTop - P.platformY;

  // Platform / podium
  const podium = new Mesh(boxM(16.7, P.platformY - 1.5, 10.4), m.stoneRustic);
  podium.position.set(0, (P.platformY + 1.5) / 2, -18.15);
  podium.castShadow = true;
  podium.receiveShadow = true;
  g.add(podium);
  const coping = new Mesh(boxM(17.1, 0.16, 10.8), m.stoneSmooth);
  coping.position.set(0, P.platformY - 0.08, -18.15);
  coping.castShadow = true;
  coping.receiveShadow = true;
  g.add(coping);

  // Columns (instanced)
  const geo = buildColumn({ r0: P.colR0, height: colH, order: 'ionic' });
  const cols: Matrix4[] = [];
  for (const x of P.xFront) cols.push(columnMatrix(x, P.platformY, P.frontZ, 0));
  for (const s of [-1, 1]) {
    cols.push(columnMatrix(s * P.xSide, P.platformY, P.midZ, Math.PI / 2));
    cols.push(columnMatrix(s * P.xSide, P.platformY, P.rearZ, Math.PI / 2));
  }
  const inst = new InstancedMesh(geo, m.stoneSmooth, cols.length);
  cols.forEach((c, i) => inst.setMatrixAt(i, c));
  inst.instanceMatrix.needsUpdate = true;
  inst.castShadow = true;
  inst.receiveShadow = true;
  inst.name = 'NorthPorticoColumns';
  g.add(inst);

  // Entablature: west wall → front → east wall (outward = up × tangent)
  const ePath = [
    new Vector3(-P.planeX, yTop, RES.halfD * -1),
    new Vector3(-P.planeX, yTop, P.planeZ),
    new Vector3(P.planeX, yTop, P.planeZ),
    new Vector3(P.planeX, yTop, RES.halfD * -1)
  ];
  const ent = new Mesh(sweep(corniceProfile(), ePath), m.stoneSmooth);
  ent.castShadow = true;
  ent.receiveShadow = true;
  g.add(ent);
  const dent = new Mesh(mergeTransformed(dentilsAlong(ePath, yTop, false)), m.stoneSmooth);
  dent.castShadow = true;
  g.add(dent);

  // Pediment: raking cornices + plain tympanum
  const yb = yTop + 2.70;
  const halfSpan = P.planeX + 0.9;
  const rise = 2.3;
  const rk = sweep(RAKING_BIG, [
    new Vector3(halfSpan, yb, P.planeZ),
    new Vector3(0, yb + rise, P.planeZ),
    new Vector3(-halfSpan, yb, P.planeZ)
  ], { up: new Vector3(0, 0, -1) });
  const rkm = new Mesh(rk, m.stoneSmooth);
  rkm.castShadow = true;
  rkm.receiveShadow = true;
  g.add(rkm);
  g.add(triTympanum(halfSpan - 0.04, yb - 0.02, rise - 0.02, P.planeZ, m));

  // Ceiling
  const ceil = new Mesh(boxM(15.0, 0.35, 9.4), m.stoneSmooth);
  ceil.position.set(0, yTop - 0.18, -17.9);
  ceil.receiveShadow = true;
  g.add(ceil);

  // Entrance door (on the wall face, north side)
  const door = buildDoor(m);
  door.applyMatrix4(new Matrix4().makeRotationY(Math.PI).setPosition(0, LV.stateFloor + 0.05, -RES.halfD));
  g.add(door);

  // Hanging lantern
  const lantern = buildLantern(m);
  lantern.position.set(0, yTop - 0.35, -19.6);
  g.add(lantern);
  return g;
}


function triTympanum(halfBase: number, yBase: number, rise: number, z: number, m: MaterialSet): Mesh {
  // Flat triangle slab with slightly recessed face, built directly (front face toward −Z).
  const zf = z + 0.06;
  const zb = z + 0.5;
  const v = [
    [-halfBase, yBase, zf], [halfBase, yBase, zf], [0, yBase + rise, zf],
    [-halfBase, yBase, zb], [halfBase, yBase, zb], [0, yBase + rise, zb]
  ];
  const pos: number[] = [];
  const uv: number[] = [];
  const tri = (a: number, b: number, c: number): void => {
    for (const i of [a, b, c]) {
      pos.push(v[i]![0]!, v[i]![1]!, v[i]![2]!);
      uv.push(v[i]![0]!, v[i]![1]!);
    }
  };
  // front (facing −Z): winding so the normal is −Z
  tri(0, 2, 1);
  tri(3, 4, 5);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const mesh = new Mesh(g, m.stone);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
