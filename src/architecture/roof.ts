/**
 * Roof, Third Floor (1927, set back behind the balustrade), Solarium, chimneys, and the roof flagpole
 * with its cloth flag.
 */
import {
  BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, Matrix4, Mesh, Shape, TorusGeometry, Vector3
} from 'three';
import { LV } from '../site/layout';
import { W_THIRD } from './dims';
import { perimeterPath } from './entablature';
import { WindowBatcher, withRoom } from './facade';
import { Flag, buildFlagpole } from './flag';
import { boxM, mergeTransformed } from './geo';
import type { MaterialSet } from './materials';
import { wallPanel, faceMatrix, toLocalX, type FaceId, type HoleRect } from './wall';

export const THIRD = { x: 17.5, zN: -6.5, zS: 8.0, top: 22.5 } as const;
export const POLE = { x: 0, z: -3.2, height: 8.8, flagW: 3.4, flagH: 1.8 } as const;

export interface RoofParts {
  group: Group;
  flag: Flag;
  /** Y of the roof-top flagpole base (for half-staff calculations). */
  poleBaseY: number;
}

type Part = { geometry: import('three').BufferGeometry; matrix: Matrix4 };

function roofDeck(m: MaterialSet, g: Group): void {
  const path = perimeterPath(LV.corniceTop, -0.05);
  const s = new Shape();
  path.forEach((p, i) => (i === 0 ? s.moveTo(p.x, -p.z) : s.lineTo(p.x, -p.z)));
  const geo = new ExtrudeGeometry(s, { depth: 0.4, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, LV.corniceTop - 0.3, 0);
  const deck = new Mesh(geo, m.roofMetal);
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);
}

function thirdFloor(m: MaterialSet, g: Group): void {
  const y0 = LV.corniceTop - 0.1;
  const y1 = THIRD.top;
  const batch = new WindowBatcher();
  const faces: { face: FaceId; half: number; outer: Vector3; along: number[]; centre: number }[] = [
    { face: 'north', half: THIRD.x, outer: new Vector3(0, 0, THIRD.zN), along: [-14.7, -10.5, -6.3, -2.1, 2.1, 6.3, 10.5, 14.7], centre: 0 },
    { face: 'south', half: THIRD.x, outer: new Vector3(0, 0, THIRD.zS), along: [-14.7, -10.5, -6.3, 6.3, 10.5, 14.7], centre: 0 },
    { face: 'east', half: (THIRD.zS - THIRD.zN) / 2, outer: new Vector3(THIRD.x, 0, 0), along: [-3.6, 0, 3.6], centre: (THIRD.zS + THIRD.zN) / 2 },
    { face: 'west', half: (THIRD.zS - THIRD.zN) / 2, outer: new Vector3(-THIRD.x, 0, 0), along: [-3.6, 0, 3.6], centre: (THIRD.zS + THIRD.zN) / 2 }
  ];
  for (const f of faces) {
    const holes: HoleRect[] = [];
    const sill = y0 + 0.75;
    for (const a of f.along) holes.push({ x: toLocalX(f.face, a + f.centre) - toLocalX(f.face, f.centre), y: sill, w: W_THIRD.w, h: W_THIRD.h });
    // panel is centred on the face centre: build it in a local frame shifted to that centre
    const outer = f.outer.clone();
    if (f.face === 'east' || f.face === 'west') outer.z = 0;
    const pm = faceMatrix(f.face, outer, 0.5);
    const shift = new Matrix4().makeTranslation(toLocalX(f.face, f.centre), 0, 0);
    const geo = wallPanel({ x0: -f.half, x1: f.half, y0, y1, depth: 0.5, holes });
    geo.applyMatrix4(shift).applyMatrix4(pm);
    const wall = new Mesh(geo, m.stone);
    wall.castShadow = true;
    wall.receiveShadow = true;
    g.add(wall);
    for (const a of f.along) {
      const c = new Vector3();
      if (f.face === 'north' || f.face === 'south') c.set(a, sill, f.outer.z);
      else c.set(f.outer.x, sill, a + f.centre);
      batch.add(W_THIRD, faceMatrix(f.face, c, 0), `third-${f.face}`);
    }
  }
  batch.build(m, g);
  // eave course
  const cw = THIRD.x * 2 + 0.7;
  const cd = THIRD.zS - THIRD.zN + 0.7;
  const eave = new Mesh(boxM(cw, 0.3, cd), m.stoneSmooth);
  eave.position.set(0, y1 + 0.05, (THIRD.zS + THIRD.zN) / 2);
  eave.castShadow = true;
  g.add(eave);
  // low hipped roof (a squashed four-sided frustum)
  const R = (THIRD.x + 0.4) / Math.SQRT1_2;
  const hip = new CylinderGeometry(R * 0.6, R, 1.05, 4, 1);
  hip.rotateY(Math.PI / 4);
  hip.scale(1, 1, (cd / 2) / (THIRD.x + 0.4));
  const roof = new Mesh(hip, m.roofMetal);
  roof.position.set(0, y1 + 0.2 + 0.525, (THIRD.zS + THIRD.zN) / 2);
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);
}

function solarium(m: MaterialSet, g: Group): void {
  const cy = LV.corniceTop - 0.1;
  const h = 2.7;
  const r = 4.8;
  const cz = THIRD.zS + 1.2;
  const glass = new Mesh(withRoom(new CylinderGeometry(r, r, h, 28, 1, true, -Math.PI / 2, Math.PI), 0.4), m.glass);
  glass.position.set(0, cy + h / 2 + 0.05, cz);
  g.add(glass);
  const parts: Part[] = [];
  const n = 13;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / (n - 1);
    const p = new Vector3(Math.sin(a) * r, cy + h / 2 + 0.05, cz + Math.cos(a) * r);
    parts.push({ geometry: new BoxGeometry(0.1, h, 0.1), matrix: new Matrix4().makeTranslation(p.x, p.y, p.z) });
  }
  const ringGeo = new TorusGeometry(r, 0.06, 6, 28, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI / 2 + Math.PI);
  parts.push({ geometry: ringGeo, matrix: new Matrix4().makeTranslation(0, cy + h + 0.05, cz) });
  parts.push({ geometry: ringGeo, matrix: new Matrix4().makeTranslation(0, cy + 0.6, cz) });
  const frame = new Mesh(mergeTransformed(parts), m.paintWood);
  frame.castShadow = true;
  g.add(frame);
  const cap = new Mesh(new CylinderGeometry(r + 0.4, r + 0.4, 0.3, 28, 1, false, -Math.PI / 2, Math.PI), m.roofMetal);
  cap.position.set(0, cy + h + 0.25, cz);
  cap.castShadow = true;
  g.add(cap);
  const back = new Mesh(boxM(r * 2 + 0.8, 0.3, 1.2), m.roofMetal);
  back.position.set(0, cy + h + 0.25, cz - 0.6 + 0.0);
  g.add(back);
}

function chimneys(m: MaterialSet, g: Group): void {
  const spots: [number, number][] = [
    [-21, -9], [-10.5, -9.5], [10.5, -9.5], [21, -9], [-21, 8.5], [-13.5, 9.5], [13.5, 9.5], [21, 8.5]
  ];
  const stone: Part[] = [];
  const iron: Part[] = [];
  const y0 = LV.corniceTop - 0.1;
  for (const [x, z] of spots) {
    stone.push({ geometry: boxM(1.7, 3.9, 1.7), matrix: new Matrix4().makeTranslation(x, y0 + 1.95, z) });
    stone.push({ geometry: boxM(2.05, 0.28, 2.05), matrix: new Matrix4().makeTranslation(x, y0 + 3.8, z) });
    stone.push({ geometry: boxM(1.85, 0.16, 1.85), matrix: new Matrix4().makeTranslation(x, y0 + 4.02, z) });
    for (const dx of [-0.42, 0.42]) {
      iron.push({ geometry: new CylinderGeometry(0.26, 0.3, 0.6, 10), matrix: new Matrix4().makeTranslation(x + dx, y0 + 4.4, z) });
    }
  }
  const sm = new Mesh(mergeTransformed(stone), m.stoneSmooth);
  sm.castShadow = true;
  sm.receiveShadow = true;
  g.add(sm);
  const im = new Mesh(mergeTransformed(iron), m.roofMetal);
  im.castShadow = true;
  g.add(im);
}

export function buildRoof(m: MaterialSet): RoofParts {
  const g = new Group();
  g.name = 'Roof';
  roofDeck(m, g);
  thirdFloor(m, g);
  solarium(m, g);
  chimneys(m, g);

  const baseY = THIRD.top + 1.2;
  const pole = buildFlagpole(m, POLE.height);
  pole.position.set(POLE.x, baseY, POLE.z);
  g.add(pole);
  const flag = new Flag(m, { width: POLE.flagW, height: POLE.flagH });
  flag.group.position.set(POLE.x + 0.06, baseY + POLE.height - 0.15, POLE.z);
  g.add(flag.group);
  return { group: g, flag, poleBaseY: baseY };
}
