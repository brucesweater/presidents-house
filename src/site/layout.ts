/**
 * Site layout constants. Scale: 1 unit = 1 m. Origin at the centre of the main residence footprint;
 * north = −Z (toward Pennsylvania Avenue), east = +X, up = +Y. y = 0 is the SOUTH grade line at the
 * foot of the residence (the North Lawn stands ~2.95 m higher). Distances beyond the residence are
 * plausible approximations of the modern plan — see docs/ACCURACY_NOTES.md.
 */
import { MathUtils } from 'three';
import { SITE_LAT, SITE_LON } from '../scene/celestial';

/** Metres per degree at the site latitude (equirectangular local frame). */
const M_PER_DEG_LAT = 111_132;
const M_PER_DEG_LON = 111_320 * Math.cos(MathUtils.degToRad(SITE_LAT));

/** Convert lat/lon to the local scene frame (x east, z south). */
export function geoToLocal(lat: number, lon: number): { x: number; z: number } {
  return { x: (lon - SITE_LON) * M_PER_DEG_LON, z: -(lat - SITE_LAT) * M_PER_DEG_LAT };
}

export const RES = {
  /** Main block: 168 ft (51.2 m) long, 85 ft 6 in (26 m) deep, not counting porticoes. */
  halfW: 25.6,
  halfD: 13.0,
  northGrade: 2.95,
  southGrade: 0
} as const;

/** Vertical layout of the main block, metres above the south grade. */
export const LV = {
  groundTop: 4.7,
  stateFloor: 4.9,
  stringB: 11.4,
  secondTop: 17.5,
  corniceTop: 20.2,
  parapetTop: 21.25,
  /** Third Floor (1927) sits behind the balustrade, set back. */
  thirdBottom: 17.5,
  thirdTop: 21.6,
  roofTop: 23.0,
  wallDepth: 0.9
} as const;

export const SITE = {
  /** Fence lines (modern). */
  fenceNorthZ: -92,
  fenceSouthZ: 218,
  fenceWestX: -122,
  fenceEastX: 122,
  /** Pennsylvania Avenue centreline and width. */
  avenueZ: -113,
  avenueHalfWidth: 14,
  /** Lafayette Square extent. */
  squareNorthZ: -338,
  squareSouthZ: -130,
  squareHalfW: 92,
  /** Executive buildings (footprints, x/z min/max). */
  eeob: { x0: -262, x1: -142, z0: -104, z1: 66 },
  treasury: { x0: 142, x1: 262, z0: -104, z1: 58 },
  /** Modern helipad spot on the South Lawn. */
  helipad: { x: 26, z: 74 },
  /** Fountains */
  northFountain: { x: 0, z: -58, r: 7.2 },
  southFountain: { x: 0, z: 118, r: 8.5 }
} as const;

export const LANDMARKS = {
  washingtonMonument: geoToLocal(38.88946, -77.03526),
  jeffersonMemorial: geoToLocal(38.88139, -77.03651),
  lincolnMemorial: geoToLocal(38.88927, -77.05009),
  capitol: geoToLocal(38.88997, -77.00906),
  stJohns: geoToLocal(38.89987, -77.03530),
  jacksonStatue: { x: 0, z: -232 }
} as const;

/** Terrain height (metres above the south grade) — smooth analytic model of the site's slope. */
export function terrainHeight(x: number, z: number): number {
  // North → south slope: high plateau north of the residence, ~3 m fall across the building,
  // then a gentle 2 % fall down the South Lawn toward the Ellipse.
  const north = RES.northGrade;
  let h: number;
  if (z <= -RES.halfD) h = north + MathUtils.clamp((-RES.halfD - z) / 260, 0, 1) * 0.6;
  else if (z < RES.halfD) {
    const t = MathUtils.smoothstep(z, -RES.halfD, RES.halfD);
    h = MathUtils.lerp(north, 0, t);
  } else {
    const d = z - RES.halfD;
    h = -Math.min(d, 210) * 0.0182 - Math.max(0, d - 210) * 0.006;
    // Rising to the Washington Monument knoll
    const knoll = Math.exp(-(((z - 905) / 240) ** 2 + ((x - 100) / 260) ** 2)) * 7.5;
    h += knoll;
    // Tidal basin / river lowlands far to the south
    h -= MathUtils.smoothstep(z, 1300, 2100) * 9;
  }
  // Subtle undulation so lawns never look CG-flat
  h += Math.sin(x * 0.043 + 1.3) * Math.sin(z * 0.037) * 0.16;
  return h;
}
