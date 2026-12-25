/**
 * The main residence: four façades with real openings and windows, the perimeter entablature with
 * dentils, string course and roof balustrade, and the North Portico. (The South bow/portico, roof and
 * Third Floor come from southFront.ts / roof.ts.)
 */
import { CylinderGeometry, Group, Mesh } from 'three';
import { buildRoof } from './roof';
import type { Flag } from './flag';
import { LV, RES } from '../site/layout';
import { buildBalustrade } from './balustrade';
import {
  NORTH, SIDE, SOUTH, W_GROUND_ARCH, W_SECOND, W_STATE_PLAIN, W_STATE_SEG, W_STATE_TRI, Y, BOW,
  northBayX, sideBayZ, southBayX
} from './dims';
import { DOOR } from './entrance';
import { buildEntablature, perimeterPath, STRING_COURSE } from './entablature';
import { buildFacade, type OpeningSpec } from './facade';
import { mergeTransformed } from './geo';
import type { MaterialSet } from './materials';
import { buildNorthPortico } from './portico';
import { buildSouthFront } from './southFront';
import { sweep } from './profiles';
import type { WindowSpec } from './window';

/** State-floor pediment pattern: alternating triangular / segmental, symmetric about the centre. */
function stateSpec(k: number, bays: number, centreGap: readonly number[]): WindowSpec {
  if (centreGap.includes(k)) return W_STATE_PLAIN;
  const j = Math.min(k, bays - 1 - k);
  return j % 2 === 0 ? W_STATE_TRI : W_STATE_SEG;
}

function northWindows(): OpeningSpec[] {
  const out: OpeningSpec[] = [];
  for (let k = 0; k < NORTH.bays; k++) {
    if (k !== NORTH.doorBay) out.push({ along: northBayX(k), y: Y.stateSill, spec: stateSpec(k, NORTH.bays, [4, 6]) });
    out.push({ along: northBayX(k), y: Y.secondSill, spec: W_SECOND });
  }
  return out;
}

function southWindows(): OpeningSpec[] {
  const out: OpeningSpec[] = [];
  for (let k = 0; k < SOUTH.bays; k++) {
    if ((SOUTH.bowBays as readonly number[]).includes(k)) continue;
    out.push({ along: southBayX(k), y: Y.groundSill, spec: W_GROUND_ARCH });
    out.push({ along: southBayX(k), y: Y.stateSill, spec: stateSpec(k, SOUTH.bays, []) });
    out.push({ along: southBayX(k), y: Y.secondSill, spec: W_SECOND });
  }
  return out;
}

function sideWindows(): OpeningSpec[] {
  const out: OpeningSpec[] = [];
  for (let k = 0; k < SIDE.bays; k++) {
    out.push({ along: sideBayZ(k), y: Y.groundSill, spec: W_GROUND_ARCH });
    out.push({ along: sideBayZ(k), y: Y.stateSill, spec: stateSpec(k, SIDE.bays, []) });
    out.push({ along: sideBayZ(k), y: Y.secondSill, spec: W_SECOND });
  }
  return out;
}

/** Placeholder bow used until the detailed South front lands (step 3). */
export function buildTempBow(m: MaterialSet): Mesh {
  const bow = new Mesh(new CylinderGeometry(BOW.rx, BOW.rx, LV.secondTop + 0.2, 36, 1, false, Math.PI * 0.5, Math.PI), m.stone);
  bow.scale.set(1, 1, BOW.rz / BOW.rx);
  bow.position.set(0, (LV.secondTop + 0.2) / 2, BOW.cz);
  bow.castShadow = true;
  bow.receiveShadow = true;
  return bow;
}

export interface Residence {
  group: Group;
  windowCount: number;
  /** Roof flag (animated by the world each frame). */
  flag: Flag;
}

export function buildResidence(m: MaterialSet, opts: { includeSouthPlaceholder?: boolean } = {}): Residence {
  const g = new Group();
  g.name = 'Residence';
  const { halfW, halfD, northGrade } = RES;
  let windows = 0;

  const north = buildFacade(m, {
    face: 'north', half: halfW, outer: -halfD, baseY: northGrade - 1.2, baseTop: LV.stateFloor, topY: LV.secondTop,
    windows: northWindows(),
    extraHoles: [{ along: 0, y: LV.stateFloor + 0.05, w: DOOR.w, h: DOOR.h, arch: true }]
  });
  const south = buildFacade(m, {
    face: 'south', half: halfW, outer: halfD, baseY: -1.2, baseTop: LV.stateFloor, topY: LV.secondTop, windows: southWindows()
  });
  const east = buildFacade(m, {
    face: 'east', half: halfD, outer: halfW, baseY: -1.2, baseTop: LV.stateFloor, topY: LV.secondTop, windows: sideWindows()
  });
  const west = buildFacade(m, {
    face: 'west', half: halfD, outer: -halfW, baseY: -1.2, baseTop: LV.stateFloor, topY: LV.secondTop, windows: sideWindows()
  });
  for (const f of [north, south, east, west]) {
    g.add(f.group);
    windows += f.windowCount;
  }

  // Entablature + dentils
  const ent = buildEntablature();
  const em = new Mesh(ent.moulding, m.stoneSmooth);
  em.castShadow = true;
  em.receiveShadow = true;
  g.add(em);
  const dm = new Mesh(mergeTransformed(ent.dentils), m.stoneSmooth);
  dm.castShadow = true;
  dm.receiveShadow = true;
  g.add(dm);

  // String course between the State and Second floors
  const sc = new Mesh(sweep(STRING_COURSE, perimeterPath(Y.stringB - 0.14), { closed: true }), m.stoneSmooth);
  sc.castShadow = true;
  sc.receiveShadow = true;
  g.add(sc);

  // Roof balustrade
  g.add(buildBalustrade(perimeterPath(LV.corniceTop, -0.28), m.stoneSmooth, { closed: true, height: LV.parapetTop - LV.corniceTop }).group);

  // Roof deck, Third Floor, Solarium, chimneys, flagpole and flag
  const roof = buildRoof(m);
  g.add(roof.group);

  g.add(buildNorthPortico(m));
  if (opts.includeSouthPlaceholder ?? false) g.add(buildTempBow(m));
  else g.add(buildSouthFront(m));
  return { group: g, windowCount: windows, flag: roof.flag };
}
