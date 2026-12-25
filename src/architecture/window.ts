/**
 * Window generator: double-hung sashes with muntins, glass, moulded surround, sill and a
 * triangular / segmental / flat pediment. Geometry is built in window-local space:
 * origin = bottom-centre of the opening on the outer wall plane, +X right, +Y up, +Z outward.
 */
import { BoxGeometry, BufferGeometry, CircleGeometry, ExtrudeGeometry, Float32BufferAttribute, Matrix4, PlaneGeometry, Shape, TorusGeometry, Vector3 } from 'three';
import { boxM, mergeTransformed } from './geo';
import { sweep, type Profile, type Pt } from './profiles';

export type Pediment = 'tri' | 'seg' | 'flat' | 'none';

export interface WindowSpec {
  w: number;
  h: number;
  ped: Pediment;
  /** Panes per sash (columns × rows). */
  cols: number;
  rows: number;
  arch?: boolean;
  /** Surround width (default 0.22). */
  sw?: number;
  /** How far the frame is set back from the outer wall plane. */
  setback?: number;
}

export type WindowDetail = 'high' | 'low';

/** Sash grid description used by the glass shader to draw muntins procedurally (low detail). */
export interface SashGrid {
  cols: number;
  rows: number;
  /** Horizontal inset of the sashes (uv units). */
  inset: number;
  ymid: number;
  y0: number;
  y1: number;
  /** Muntin half-widths in pane units. */
  mwx: number;
  mwy: number;
}

export interface WindowParts {
  stone: BufferGeometry;
  wood: BufferGeometry;
  glass: BufferGeometry;
  grid: SashGrid;
  /** Overall top of the surround/pediment above the opening (for layout checks). */
  topExtra: number;
}

const V = (x: number, y: number, z = 0): Vector3 => new Vector3(x, y, z);
const OUT = new Vector3(0, 0, 1);

function architrave(sw: number): Profile {
  return [
    [sw, 0], [sw, 0.035], [sw - 0.025, 0.055], [sw - 0.075, 0.055], [sw - 0.075, 0.072],
    [0.075, 0.072], [0.075, 0.058], [0.045, 0.088], [0.02, 0.06], [0, 0.05], [0, 0]
  ] as Pt[];
}

const MINI_CORNICE: Profile = [
  [0, 0], [0.03, 0], [0.05, 0.05], [0.15, 0.05], [0.17, 0.09], [0.27, 0.09], [0.27, 0.14],
  [0.21, 0.19], [0.11, 0.24], [0, 0.24]
];

const RAKING: Profile = [
  [0.17, 0], [0.17, 0.10], [0.13, 0.17], [0.06, 0.17], [0.045, 0.14], [0, 0.095], [0, 0]
];

function tr(g: BufferGeometry, x: number, y: number, z: number): { geometry: BufferGeometry; matrix: Matrix4 } {
  return { geometry: g, matrix: new Matrix4().makeTranslation(x, y, z) };
}

function boxAt(w: number, h: number, d: number, x: number, y: number, z: number): { geometry: BufferGeometry; matrix: Matrix4 } {
  return tr(boxM(w, h, d), x, y, z);
}

/** Horizontal moulding run from x0 to x1 (x0 < x1) protruding +Z from the wall plane. */
function hRun(profile: Profile, x0: number, x1: number, y: number, z: number): BufferGeometry {
  return sweep(profile, [V(x1, y, z), V(x0, y, z)]);
}

export function buildWindow(spec: WindowSpec, detail: WindowDetail = 'high'): WindowParts {
  const { w, h, cols, rows } = spec;
  const sw = spec.sw ?? 0.22;
  const set = spec.setback ?? 0.30;
  const arch = spec.arch ?? false;
  const hr = arch ? h - w / 2 : h; // height of the rectangular part
  const stone: { geometry: BufferGeometry; matrix: Matrix4 }[] = [];
  const wood: { geometry: BufferGeometry; matrix: Matrix4 }[] = [];
  const glass: BufferGeometry[] = [];
  const zf = -set;

  // ---- surround (architrave) around the opening ----
  const path: Vector3[] = [V(-w / 2, 0), V(-w / 2, hr)];
  if (arch) {
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI - (Math.PI * i) / 14;
      path.push(V(Math.cos(a) * (w / 2), hr + Math.sin(a) * (w / 2)));
    }
  } else path.push(V(w / 2, h));
  path.push(V(w / 2, 0));
  const arch3 = sweep(architrave(sw), path, { up: OUT });
  stone.push({ geometry: arch3, matrix: new Matrix4() });

  // ---- sill ----
  stone.push(boxAt(w + 2 * sw + 0.20, 0.09, 0.30, 0, -0.05, 0.05));
  stone.push(boxAt(w + 2 * sw - 0.06, 0.16, 0.10, 0, -0.17, 0.0));

  // ---- head treatment ----
  const yTop = h + sw;
  let topExtra = sw;
  if (spec.ped !== 'none' && !arch) {
    const bw = w + 2 * sw + 0.34;
    stone.push(boxAt(bw, 0.36, 0.13, 0, yTop + 0.18, 0.03));
    stone.push({ geometry: hRun(MINI_CORNICE, -bw / 2 - 0.02, bw / 2 + 0.02, yTop + 0.36, 0.03), matrix: new Matrix4() });
    topExtra = sw + 0.36 + 0.24;
    const baseY = yTop + 0.60;
    const span = bw + 0.12;
    if (spec.ped === 'tri') {
      const rise = span * 0.2;
      const apex = V(0, baseY + rise, 0.02);
      const rk = sweep(RAKING, [V(-span / 2, baseY, 0.02), apex, V(span / 2, baseY, 0.02)], { up: OUT });
      stone.push({ geometry: rk, matrix: new Matrix4() });
      const s = new Shape();
      s.moveTo(-span / 2 + 0.12, baseY + 0.02);
      s.lineTo(span / 2 - 0.12, baseY + 0.02);
      s.lineTo(0, baseY + rise - 0.16);
      s.closePath();
      stone.push(tr(new ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }), 0, 0, 0));
      topExtra += rise;
    } else if (spec.ped === 'seg') {
      const rise = span * 0.13;
      const R = (span * span) / (8 * rise) + rise / 2;
      const cy = baseY + rise - R;
      const half = Math.asin(span / 2 / R);
      const arcPath: Vector3[] = [];
      for (let i = 0; i <= 14; i++) {
        const a = Math.PI / 2 + half - (2 * half * i) / 14;
        arcPath.push(V(Math.cos(a) * R, cy + Math.sin(a) * R, 0.02));
      }
      stone.push({ geometry: sweep(RAKING, arcPath, { up: OUT }), matrix: new Matrix4() });
      const s = new Shape();
      s.moveTo(-span / 2 + 0.12, baseY + 0.02);
      s.lineTo(span / 2 - 0.12, baseY + 0.02);
      const inner = R - 0.17;
      const ha = Math.acos(Math.min(1, (span / 2 - 0.12) / inner));
      s.absarc(0, cy, inner, ha, Math.PI - ha, false);
      s.closePath();
      stone.push(tr(new ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false, curveSegments: 12 }), 0, 0, 0));
      topExtra += rise;
    } else {
      // flat hood: keystone-less lintel with a slightly taller cornice
      stone.push(boxAt(bw - 0.1, 0.16, 0.16, 0, yTop + 0.62, 0.03));
      topExtra += 0.2;
    }
  } else if (arch) {
    // keystone
    stone.push(boxAt(0.32, 0.5, 0.2, 0, h + 0.22, 0.02));
    topExtra = 0.55;
  }

  // ---- wood: frame, sashes, muntins ----
  const fd = 0.14;
  wood.push(boxAt(0.10, hr, fd, -w / 2 + 0.05, hr / 2, zf));
  wood.push(boxAt(0.10, hr, fd, w / 2 - 0.05, hr / 2, zf));
  wood.push(boxAt(w, 0.12, fd, 0, hr - 0.06, zf));
  wood.push(boxAt(w + 0.06, 0.07, fd + 0.10, 0, 0.035, zf + 0.04));
  const innerW = w - 0.2;
  const y0 = 0.07;
  const y1 = hr - 0.12;
  const yMid = y0 + (y1 - y0) / 2;
  const sash = (ya: number, yb: number, z: number): void => {
    const sh = yb - ya;
    wood.push(boxAt(0.06, sh, 0.06, -innerW / 2 + 0.03, ya + sh / 2, z));
    wood.push(boxAt(0.06, sh, 0.06, innerW / 2 - 0.03, ya + sh / 2, z));
    wood.push(boxAt(innerW, 0.06, 0.06, 0, ya + 0.03, z));
    wood.push(boxAt(innerW, 0.06, 0.06, 0, yb - 0.03, z));
    if (detail === 'high') {
      for (let i = 1; i < cols; i++) wood.push(boxAt(0.024, sh, 0.035, -innerW / 2 + (innerW * i) / cols, ya + sh / 2, z + 0.012));
      for (let j = 1; j < rows; j++) wood.push(boxAt(innerW, 0.024, 0.035, 0, ya + (sh * j) / rows, z + 0.012));
    }
    const g = new PlaneGeometry(innerW - 0.1, sh - 0.1);
    g.translate(0, ya + sh / 2, z + 0.005);
    glass.push(g);
  };
  sash(yMid - 0.02, y1, zf - 0.005);
  sash(y0, yMid + 0.03, zf + 0.055);

  if (arch) {
    // fanlight in the round head
    const r = w / 2 - 0.10;
    const fan = new CircleGeometry(r, detail === 'high' ? 26 : 12, 0, Math.PI);
    fan.translate(0, hr, zf + 0.02);
    glass.push(fan);
    const ring = new TorusGeometry(r + 0.02, 0.028, 6, detail === 'high' ? 26 : 10, Math.PI);
    wood.push(tr(ring, 0, hr, zf + 0.03));
    for (let i = 1; detail === 'high' && i < 6; i++) {
      const a = (Math.PI * i) / 6;
      const spoke = new BoxGeometry(r, 0.022, 0.03);
      spoke.translate(r / 2, 0, 0);
      spoke.rotateZ(a);
      wood.push(tr(spoke, 0, hr, zf + 0.035));
    }
  }

  // Glass gets normalised (0..1) UVs across the whole window for the interior shader.
  const glassGeo = mergeTransformed(glass.map((g) => ({ geometry: g, matrix: new Matrix4() })));
  const gp = glassGeo.getAttribute('position');
  const uv: number[] = [];
  for (let i = 0; i < gp.count; i++) uv.push((gp.getX(i) + w / 2) / w, gp.getY(i) / h);
  glassGeo.setAttribute('uv', new Float32BufferAttribute(uv, 2));

  const paneW = innerW / cols;
  const paneH = (y1 - y0) / 2 / rows;
  const grid: SashGrid = {
    cols, rows, inset: 0.1 / w, ymid: yMid / h, y0: y0 / h, y1: y1 / h, mwx: 0.014 / paneW, mwy: 0.014 / paneH
  };
  return {
    stone: mergeTransformed(stone),
    wood: mergeTransformed(wood),
    glass: glassGeo,
    grid,
    topExtra
  };
}
