/**
 * Shared architectural dimensions and window/opening specs for the main residence.
 * (Bay counts: north 11 = 4+3+4; south 13 = 5+3+5. See docs/ACCURACY_NOTES.md.)
 */
import { LV, RES } from '../site/layout';
import type { WindowSpec } from './window';

export const NORTH = { bays: 11, pitch: (RES.halfW * 2) / 11, doorBay: 5 } as const;
export const SOUTH = { bays: 13, pitch: (RES.halfW * 2) / 13, bowBays: [5, 6, 7] as const } as const;
export const SIDE = { bays: 4, pitch: (RES.halfD * 2) / 4 } as const;

/** Semi-elliptical bow on the south front: half-width, projection, centre z. */
export const BOW = { rx: 6.3, rz: 5.4, cz: RES.halfD } as const;

export const Y = {
  /** Window sill heights (world y). */
  stateSill: LV.stateFloor + 0.85,
  secondSill: LV.stringB + 1.0,
  groundSill: 1.0,
  /** String course between the State and Second floors. */
  stringB: LV.stringB
} as const;

export const W_STATE_TRI: WindowSpec = { w: 1.62, h: 4.25, ped: 'tri', cols: 3, rows: 3 };
export const W_STATE_SEG: WindowSpec = { ...W_STATE_TRI, ped: 'seg' };
export const W_STATE_PLAIN: WindowSpec = { ...W_STATE_TRI, ped: 'none' };
export const W_SECOND: WindowSpec = { w: 1.5, h: 3.55, ped: 'flat', cols: 2, rows: 3 };
export const W_SECOND_PLAIN: WindowSpec = { ...W_SECOND, ped: 'none' };
export const W_GROUND_ARCH: WindowSpec = { w: 1.4, h: 2.9, ped: 'none', cols: 2, rows: 3, arch: true };
export const W_THIRD: WindowSpec = { w: 0.95, h: 1.35, ped: 'none', cols: 2, rows: 2, sw: 0.12, setback: 0.15 };

/** Along-face coordinate (world x for north/south) of bay k. */
export function northBayX(k: number): number {
  return (k - 5) * NORTH.pitch;
}
export function southBayX(k: number): number {
  return (k - 6) * SOUTH.pitch;
}
/** World z of side-face bay k (east/west walls). */
export function sideBayZ(k: number): number {
  return (k - 1.5) * SIDE.pitch;
}
