/**
 * Sun and Moon for the White House site (lat 38.8977 N, lon 77.0365 W) at any
 * New York wall-clock instant, using suncalc v2 (degrees, azimuth clockwise from north).
 * Scene frame: north = −Z, east = +X, up = +Y.
 */
import * as SunCalc from 'suncalc';
import { MathUtils, Vector3 } from 'three';
import { nyLocalToUtcMs, nyOffsetMinutes } from '../core/timeUtil';

export const SITE_LAT = 38.8977;
export const SITE_LON = -77.0365;

export interface Celestial {
  utcMs: number;
  sunDir: Vector3;
  /** Sun altitude in radians (apparent). */
  sunAlt: number;
  sunAzDeg: number;
  moonDir: Vector3;
  moonAlt: number;
  /** Illuminated fraction 0..1. */
  moonFraction: number;
  /** Phase 0..1 (0 new, 0.5 full). */
  moonPhase: number;
  moonWaxing: boolean;
  /** Angle (radians) of the bright limb measured from the zenith direction, counter-clockwise on screen. */
  moonLimbAngle: number;
}

export function azAltToDir(azDeg: number, altDeg: number, out: Vector3): Vector3 {
  const az = MathUtils.degToRad(azDeg);
  const alt = MathUtils.degToRad(altDeg);
  const c = Math.cos(alt);
  return out.set(Math.sin(az) * c, Math.sin(alt), -Math.cos(az) * c);
}

export function createCelestial(): Celestial {
  return {
    utcMs: 0,
    sunDir: new Vector3(0, 1, 0),
    sunAlt: 1,
    sunAzDeg: 180,
    moonDir: new Vector3(0, 1, 0),
    moonAlt: -1,
    moonFraction: 0,
    moonPhase: 0,
    moonWaxing: true,
    moonLimbAngle: 0
  };
}

export function computeCelestial(
  year: number, month: number, day: number, minutes: number, out: Celestial
): Celestial {
  const utcMs = nyLocalToUtcMs(year, month, day, minutes);
  const date = new Date(utcMs);
  const sun = SunCalc.getPosition(date, SITE_LAT, SITE_LON);
  const moon = SunCalc.getMoonPosition(date, SITE_LAT, SITE_LON);
  const ill = SunCalc.getMoonIllumination(date);
  out.utcMs = utcMs;
  azAltToDir(sun.azimuth, sun.altitude, out.sunDir);
  out.sunAlt = MathUtils.degToRad(sun.altitude);
  out.sunAzDeg = sun.azimuth;
  azAltToDir(moon.azimuth, moon.altitude, out.moonDir);
  out.moonAlt = MathUtils.degToRad(moon.altitude);
  out.moonFraction = ill.fraction;
  out.moonPhase = ill.phase;
  out.moonWaxing = ill.waxing;
  out.moonLimbAngle = MathUtils.degToRad(ill.angle - moon.parallacticAngle);
  return out;
}

/** Human-readable moon phase name for the info UI. */
export function moonPhaseName(phase: number): string {
  const p = ((phase % 1) + 1) % 1;
  if (p < 0.03 || p > 0.97) return 'New moon';
  if (p < 0.22) return 'Waxing crescent';
  if (p < 0.28) return 'First quarter';
  if (p < 0.47) return 'Waxing gibbous';
  if (p < 0.53) return 'Full moon';
  if (p < 0.72) return 'Waning gibbous';
  if (p < 0.78) return 'Last quarter';
  return 'Waning crescent';
}

export type TimePresetId = 'predawn' | 'sunrise' | 'morning' | 'noon' | 'golden' | 'sunset' | 'blue' | 'night' | 'midnight';

export const TIME_PRESETS: readonly { id: TimePresetId; label: string }[] = [
  { id: 'predawn', label: 'Pre-dawn' },
  { id: 'sunrise', label: 'Sunrise' },
  { id: 'morning', label: 'Morning' },
  { id: 'noon', label: 'Noon' },
  { id: 'golden', label: 'Golden hour' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'blue', label: 'Blue hour' },
  { id: 'night', label: 'Night' },
  { id: 'midnight', label: 'Midnight' }
];

/** Minutes since local midnight (New York clock) of a UTC instant. */
export function localMinutesOf(utcMs: number): number {
  const local = utcMs + nyOffsetMinutes(utcMs) * 60000;
  return (((local / 60000) % 1440) + 1440) % 1440;
}

function at(d: Date | null | undefined, fallback: number, offsetMin = 0): number {
  if (!d || Number.isNaN(d.getTime())) return fallback;
  return (localMinutesOf(d.getTime()) + offsetMin + 1440) % 1440;
}

/** Clock times (minutes after local midnight) for the named lighting presets on a given date. */
export function dayPresets(year: number, month: number, day: number): Record<TimePresetId, number> {
  const noon = new Date(nyLocalToUtcMs(year, month, day, 720));
  const t = SunCalc.getTimes(noon, SITE_LAT, SITE_LON);
  return {
    predawn: at(t.dawn, 300, -28),
    sunrise: at(t.sunrise, 360, 4),
    morning: at(t.sunrise, 540, 150),
    noon: at(t.solarNoon, 720),
    golden: at(t.goldenHour, 1000, 25),
    sunset: at(t.sunset, 1140, -7),
    blue: at(t.dusk, 1200, -4),
    night: at(t.nauticalDusk, 1290, 50),
    midnight: 0
  };
}
