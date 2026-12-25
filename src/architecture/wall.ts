/**
 * Wall panels: extruded shapes with window/door openings, so every opening has a real reveal.
 * Panel-local frame: x = viewer's right (looking at the face from outside), y = up, z = outward.
 */
import { ExtrudeGeometry, Matrix4, Path, Shape, Vector3 } from 'three';

export type FaceId = 'north' | 'south' | 'east' | 'west';

export interface FaceBasis {
  /** Outward normal. */
  n: Vector3;
  /** Viewer's right (looking at the face from outside). */
  r: Vector3;
  /** +1 if the along-face coordinate (x for N/S, z for E/W) increases to the viewer's right, else −1. */
  sign: 1 | -1;
  /** 'x' or 'z': world axis running along the face. */
  axis: 'x' | 'z';
}

export const FACES: Record<FaceId, FaceBasis> = {
  north: { n: new Vector3(0, 0, -1), r: new Vector3(-1, 0, 0), sign: -1, axis: 'x' },
  south: { n: new Vector3(0, 0, 1), r: new Vector3(1, 0, 0), sign: 1, axis: 'x' },
  east: { n: new Vector3(1, 0, 0), r: new Vector3(0, 0, -1), sign: -1, axis: 'z' },
  west: { n: new Vector3(-1, 0, 0), r: new Vector3(0, 0, 1), sign: 1, axis: 'z' }
};

/** Local (panel) → world matrix for a face whose outer plane passes through `outer` (world point). */
export function faceMatrix(face: FaceId, outer: Vector3, localDepth = 0): Matrix4 {
  const f = FACES[face];
  const m = new Matrix4();
  const up = new Vector3(0, 1, 0);
  m.makeBasis(f.r, up, f.n);
  const origin = outer.clone().addScaledVector(f.n, -localDepth);
  m.setPosition(origin);
  return m;
}

export interface HoleRect {
  /** Centre along the face, in the panel's local x (viewer-right positive). */
  x: number;
  /** Bottom edge, world y. */
  y: number;
  w: number;
  h: number;
  /** Round-headed opening. */
  arch?: boolean;
}

export interface PanelSpec {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  depth: number;
  holes: readonly HoleRect[];
}

/** Extruded wall panel; its front (outer) face lies at local z = depth. UVs are in metres. */
export function wallPanel(s: PanelSpec): ExtrudeGeometry {
  const shape = new Shape();
  shape.moveTo(s.x0, s.y0);
  shape.lineTo(s.x1, s.y0);
  shape.lineTo(s.x1, s.y1);
  shape.lineTo(s.x0, s.y1);
  shape.lineTo(s.x0, s.y0);
  for (const h of s.holes) {
    const p = new Path();
    const l = h.x - h.w / 2;
    const r = h.x + h.w / 2;
    p.moveTo(l, h.y);
    p.lineTo(r, h.y);
    if (h.arch) {
      p.lineTo(r, h.y + h.h - h.w / 2);
      p.absarc(h.x, h.y + h.h - h.w / 2, h.w / 2, 0, Math.PI, false);
    } else {
      p.lineTo(r, h.y + h.h);
      p.lineTo(l, h.y + h.h);
    }
    p.lineTo(l, h.y);
    shape.holes.push(p);
  }
  return new ExtrudeGeometry(shape, { depth: s.depth, bevelEnabled: false, curveSegments: 14 });
}

/** Convert a world coordinate along the face into the panel-local x. */
export function toLocalX(face: FaceId, along: number): number {
  return FACES[face].sign * along;
}
