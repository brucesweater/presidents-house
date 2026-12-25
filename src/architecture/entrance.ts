/**
 * North entrance: paired panelled doors under a semicircular fanlight, wide architrave,
 * carved festoon (roses, oak leaves, acorns) and steps; plus the iron lantern hung in the portico.
 */
import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, CircleGeometry, CylinderGeometry, Group, Matrix4, Mesh, SphereGeometry,
  TorusGeometry, TubeGeometry, Vector3
} from 'three';
import { boxM, mergeTransformed } from './geo';
import type { MaterialSet } from './materials';
import { sweep, type Profile, type Pt } from './profiles';

type Piece = { geometry: BufferGeometry; matrix: Matrix4 };
const T = (x: number, y: number, z: number): Matrix4 => new Matrix4().makeTranslation(x, y, z);
const V = (x: number, y: number, z = 0): Vector3 => new Vector3(x, y, z);

export const DOOR = { w: 2.3, hRect: 3.5, get h(): number { return this.hRect + this.w / 2; }, sw: 0.34 } as const;

const DOOR_ARCHITRAVE: Profile = [
  [DOOR.sw, 0], [DOOR.sw, 0.05], [DOOR.sw - 0.04, 0.09], [DOOR.sw - 0.11, 0.09], [DOOR.sw - 0.11, 0.12],
  [0.12, 0.12], [0.12, 0.09], [0.07, 0.15], [0.03, 0.10], [0, 0.08], [0, 0]
] as Pt[];

/** Door group in local space: origin bottom-centre of the opening at the outer wall plane, +Z outward. */
export function buildDoor(m: MaterialSet): Group {
  const g = new Group();
  g.name = 'NorthDoor';
  const { w, hRect } = DOOR;
  const stone: Piece[] = [];
  const wood: Piece[] = [];

  // architrave following the round head
  const path: Vector3[] = [V(-w / 2, 0), V(-w / 2, hRect)];
  for (let i = 0; i <= 18; i++) {
    const a = Math.PI - (Math.PI * i) / 18;
    path.push(V(Math.cos(a) * (w / 2), hRect + Math.sin(a) * (w / 2)));
  }
  path.push(V(w / 2, hRect), V(w / 2, 0));
  stone.push({ geometry: sweep(DOOR_ARCHITRAVE, path, { up: new Vector3(0, 0, 1) }), matrix: new Matrix4() });
  stone.push({ geometry: boxM(0.42, 0.62, 0.22), matrix: T(0, hRect + w / 2 + 0.28, 0.05) }); // keystone

  // steps
  stone.push({ geometry: boxM(w + 1.3, 0.16, 0.95), matrix: T(0, 0.08, 0.47) });
  stone.push({ geometry: boxM(w + 0.7, 0.16, 0.55), matrix: T(0, 0.24, 0.27) });

  // festoon swag above the arch
  const swagY = hRect + w / 2 + 0.98;
  const curve = new CatmullRomCurve3([V(-1.9, swagY + 0.45, 0.10), V(-0.95, swagY - 0.18, 0.13), V(0, swagY - 0.34, 0.14), V(0.95, swagY - 0.18, 0.13), V(1.9, swagY + 0.45, 0.10)]);
  stone.push({ geometry: new TubeGeometry(curve, 24, 0.075, 6, false), matrix: new Matrix4() });
  const rose = new SphereGeometry(0.10, 8, 6);
  const leaf = new SphereGeometry(0.11, 6, 4).scale(1.6, 0.35, 0.6);
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const p = curve.getPoint(t);
    const big = i % 2 === 0;
    stone.push({ geometry: big ? rose : new SphereGeometry(0.065, 6, 5), matrix: T(p.x, p.y + 0.02, p.z + 0.06) });
    if (!big) stone.push({ geometry: leaf, matrix: new Matrix4().makeRotationZ((t - 0.5) * 1.6).setPosition(p.x, p.y - 0.05, p.z + 0.03) });
  }
  // hanging tassels at the drops
  for (const x of [-1.9, 1.9]) stone.push({ geometry: new CylinderGeometry(0.06, 0.02, 0.5, 6), matrix: T(x, swagY + 0.05, 0.11) });

  // doors: two leaves with raised panels
  for (const s of [-1, 1]) {
    const cx = s * (w / 4);
    wood.push({ geometry: boxM(w / 2 - 0.04, hRect - 0.05, 0.10), matrix: T(cx, hRect / 2 + 0.03, -0.20) });
    for (let r = 0; r < 3; r++) {
      const ph = r === 1 ? 1.25 : 0.82;
      const py = r === 0 ? 0.55 : r === 1 ? 1.95 : 3.02;
      wood.push({ geometry: boxM(w / 2 - 0.42, ph - 0.1, 0.03), matrix: T(cx, py, -0.135) });
    }
  }
  wood.push({ geometry: boxM(w, 0.08, 0.16), matrix: T(0, hRect + 0.04, -0.20) });
  // fanlight
  const r = w / 2 - 0.05;
  const fanGlass = new CircleGeometry(r, 30, 0, Math.PI);
  const uv = fanGlass.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (fanGlass.getAttribute('position').getX(i) / (2 * r)), fanGlass.getAttribute('position').getY(i) / r);
  const glass = new Mesh(fanGlass.translate(0, hRect, -0.24), m.glass);
  g.add(glass);
  wood.push({ geometry: new TorusGeometry(r, 0.03, 6, 30, Math.PI), matrix: T(0, hRect, -0.22) });
  for (let i = 1; i < 9; i++) {
    const sp = new BoxGeometry(r, 0.022, 0.03);
    sp.translate(r / 2, 0, 0);
    sp.rotateZ((Math.PI * i) / 9);
    wood.push({ geometry: sp, matrix: T(0, hRect, -0.22) });
  }
  const arcs = new TorusGeometry(r * 0.5, 0.02, 6, 20, Math.PI);
  wood.push({ geometry: arcs, matrix: T(0, hRect, -0.22) });

  const s = new Mesh(mergeTransformed(stone), m.stoneSmooth);
  const wd = new Mesh(mergeTransformed(wood), m.paintWood);
  for (const o of [s, wd]) { o.castShadow = true; o.receiveShadow = true; g.add(o); }
  return g;
}

/** Large iron lantern hung on a chain (origin at the top of the chain). */
export function buildLantern(m: MaterialSet, chain = 2.2): Group {
  const g = new Group();
  g.name = 'PorticoLantern';
  const iron: Piece[] = [];
  const glassP: Piece[] = [];
  iron.push({ geometry: new CylinderGeometry(0.02, 0.02, chain, 5), matrix: T(0, -chain / 2, 0) });
  iron.push({ geometry: new TorusGeometry(0.06, 0.014, 5, 10), matrix: T(0, -chain * 0.5, 0) });
  const y0 = -chain;
  iron.push({ geometry: new CylinderGeometry(0.10, 0.24, 0.32, 8), matrix: T(0, y0 - 0.14, 0) }); // crown
  iron.push({ geometry: new CylinderGeometry(0.62, 0.20, 0.46, 8), matrix: T(0, y0 - 0.55, 0) }); // roof
  iron.push({ geometry: new CylinderGeometry(0.66, 0.66, 0.05, 8), matrix: T(0, y0 - 0.79, 0) });
  const bodyTop = y0 - 0.82;
  const bodyH = 1.35;
  glassP.push({ geometry: new CylinderGeometry(0.52, 0.42, bodyH, 8, 1, true), matrix: T(0, bodyTop - bodyH / 2, 0) });
  glassP.push({ geometry: new CylinderGeometry(0.16, 0.16, 0.9, 10), matrix: T(0, bodyTop - bodyH / 2, 0) }); // flame/bulb cluster
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const bar = new BoxGeometry(0.04, bodyH + 0.04, 0.04);
    const rt = 0.52, rb = 0.42;
    const rm = (rt + rb) / 2;
    const m4 = new Matrix4().makeRotationY(a).multiply(new Matrix4().makeTranslation(rm / Math.cos(Math.PI / 8) * 0.96, bodyTop - bodyH / 2, 0)).multiply(new Matrix4().makeRotationZ(Math.atan((rt - rb) / bodyH)));
    iron.push({ geometry: bar, matrix: m4 });
  }
  iron.push({ geometry: new CylinderGeometry(0.44, 0.10, 0.34, 8), matrix: T(0, bodyTop - bodyH - 0.14, 0) });
  iron.push({ geometry: new SphereGeometry(0.09, 8, 6), matrix: T(0, bodyTop - bodyH - 0.36, 0) });
  const ir = new Mesh(mergeTransformed(iron), m.ironBlack);
  const gl = new Mesh(mergeTransformed(glassP), m.lampGlass);
  ir.castShadow = true;
  g.add(ir, gl);
  return g;
}
