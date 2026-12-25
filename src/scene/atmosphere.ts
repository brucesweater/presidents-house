/**
 * Atmosphere model: turns (sun/moon position, weather, era lighting) into light colours,
 * fog, exposure and sky-shader parameters. The Preetham scattering maths mirrors the
 * GLSL in skyShader.ts so the sun colour, fog and ambient light agree with what the sky shows.
 */
import { Color, MathUtils, Vector3 } from 'three';
import { kelvinToLinear, mix, smoothstep } from '../core/colorUtil';
import type { LightingTech } from '../core/types';
import type { Celestial } from './celestial';
import type { WeatherParams } from './weather';

const TOTAL_RAYLEIGH = [5.804542996261093e-6, 1.3562911419845635e-5, 3.0265902468824876e-5] as const;
const MIE_CONST = [1.8399918514433978e14, 2.7798023919660528e14, 4.0790479543861094e14] as const;
const RAYLEIGH_ZENITH = 8.4e3;
const MIE_ZENITH = 1.25e3;
const CUTOFF = 1.6110731556870734;
const STEEPNESS = 1.5;

/** Peak directional light intensity for a clear-sky sun on the scene's radiance scale. */
export const SUN_MAX = 10.5;

export interface SkyScatter {
  turbidity: number;
  rayleigh: number;
  mie: number;
  mieG: number;
}

export interface AtmosphereState {
  sunColor: Color;
  sunIntensity: number;
  moonColor: Color;
  moonIntensity: number;
  fogColor: Color;
  fogDensity: number;
  horizonColor: Color;
  zenithColor: Color;
  ambientColor: Color;
  /** Target exposure (auto-exposure eases toward this). */
  exposure: number;
  envIntensity: number;
  dayFactor: number;
  /** 0..1, artificial lighting is on. */
  night: number;
  shadowStrength: number;
  stars: number;
  cityGlow: number;
  /** Ground mist 0..1. */
  mist: number;
  sunE: number;
  scatter: SkyScatter;
  /** Ambient boost from a lightning flash. */
  flash: number;
}

export function createAtmosphere(): AtmosphereState {
  return {
    sunColor: new Color(1, 1, 1), sunIntensity: 0,
    moonColor: new Color(0.7, 0.8, 1), moonIntensity: 0,
    fogColor: new Color(0.6, 0.7, 0.8), fogDensity: 0.0003,
    horizonColor: new Color(), zenithColor: new Color(), ambientColor: new Color(),
    exposure: 0.5, envIntensity: 1, dayFactor: 1, night: 0, shadowStrength: 1,
    stars: 0, cityGlow: 0, mist: 0, sunE: 0,
    scatter: { turbidity: 2.4, rayleigh: 1.1, mie: 0.005, mieG: 0.8 },
    flash: 0
  };
}

function totalMie(t: number): [number, number, number] {
  const c = 0.2 * t * 10e-18;
  return [0.434 * c * MIE_CONST[0], 0.434 * c * MIE_CONST[1], 0.434 * c * MIE_CONST[2]];
}

/** Sun transmittance (RGB) for a sun at the given altitude (radians). */
export function sunTransmittance(alt: number, s: SkyScatter, out: Color): Color {
  const zen = Math.PI / 2 - Math.max(alt, -0.05);
  const zenDeg = MathUtils.radToDeg(Math.min(zen, Math.PI / 2 - 1e-3));
  const inv = 1 / (Math.cos(Math.min(zen, Math.PI / 2)) + 0.15 * Math.pow(93.885 - zenDeg, -1.253));
  const sunfade = 1 - MathUtils.clamp(1 - Math.exp(Math.sin(alt)), 0, 1);
  const rc = s.rayleigh - (1 - sunfade);
  const bm = totalMie(s.turbidity);
  const sR = RAYLEIGH_ZENITH * inv;
  const sM = MIE_ZENITH * inv;
  return out.setRGB(
    Math.exp(-(TOTAL_RAYLEIGH[0] * rc * sR + bm[0] * s.mie * sM)),
    Math.exp(-(TOTAL_RAYLEIGH[1] * rc * sR + bm[1] * s.mie * sM)),
    Math.exp(-(TOTAL_RAYLEIGH[2] * rc * sR + bm[2] * s.mie * sM))
  );
}

/** Preetham sun intensity (same as the vertex shader): 0..~658. */
export function preethamSunE(alt: number): number {
  const zenithCos = MathUtils.clamp(Math.sin(alt), -1, 1);
  return 1000 * Math.max(0, 1 - Math.exp(-((CUTOFF - Math.acos(zenithCos)) / STEEPNESS)));
}

const tmpDir = new Vector3();
const tmpCol = new Color();

/** CPU replica of the sky shader's day term for a view direction (post 0.04 exposure factor). */
export function preethamRadiance(dir: Vector3, sunDir: Vector3, s: SkyScatter, out: Color): Color {
  const alt = Math.asin(MathUtils.clamp(sunDir.y, -1, 1));
  const sunE = preethamSunE(alt);
  const sunfade = 1 - MathUtils.clamp(1 - Math.exp(sunDir.y), 0, 1);
  const rc = s.rayleigh - (1 - sunfade);
  const bm = totalMie(s.turbidity);
  const zenithAngle = Math.acos(Math.max(0, dir.y));
  const inv = 1 / (Math.cos(zenithAngle) + 0.15 * Math.pow(93.885 - MathUtils.radToDeg(zenithAngle), -1.253));
  const sR = RAYLEIGH_ZENITH * inv;
  const sM = MIE_ZENITH * inv;
  const cosT = dir.dot(sunDir);
  const rPhase = 0.05968310365946075 * (1 + Math.pow(cosT * 0.5 + 0.5, 2));
  const g = s.mieG;
  const g2 = g * g;
  const mPhase = 0.07957747154594767 * ((1 - g2) / Math.pow(1 - 2 * g * cosT + g2, 1.5));
  const res = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const bR = TOTAL_RAYLEIGH[i]! * rc;
    const bM = bm[i]! * s.mie;
    const fex = Math.exp(-(bR * sR + bM * sM));
    const ratio = (bR * rPhase + bM * mPhase) / (bR + bM);
    let lin = Math.pow(sunE * ratio * (1 - fex), 1.5);
    const k = MathUtils.clamp(Math.pow(1 - sunDir.y, 5), 0, 1);
    lin *= mix(1, Math.pow(sunE * ratio * fex, 0.5), k);
    res[i] = lin * 0.04;
  }
  return out.setRGB(res[0]!, res[1]!, res[2]!);
}

const NIGHT_HORIZON: readonly [number, number, number] = [0.0035, 0.0040, 0.0075];
const TWILIGHT_HORIZON: readonly [number, number, number] = [0.05, 0.036, 0.05];

/** Approximate average horizon colour (fog colour) including twilight and weather. */
function horizonAverage(c: Celestial, s: SkyScatter, w: WeatherParams, out: Color): Color {
  const sunDir = c.sunDir;
  let r = 0;
  let g = 0;
  let b = 0;
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    tmpDir.set(Math.sin(a) * 0.996, 0.087, -Math.cos(a) * 0.996).normalize();
    preethamRadiance(tmpDir, sunDir, s, tmpCol);
    r += tmpCol.r;
    g += tmpCol.g;
    b += tmpCol.b;
  }
  r /= n; g /= n; b /= n;
  const tw = smoothstep(-0.32, -0.02, c.sunAlt);
  const twW = 1 - smoothstep(-0.05, 0.2, c.sunAlt);
  r += (mix(NIGHT_HORIZON[0], TWILIGHT_HORIZON[0], tw)) * twW;
  g += (mix(NIGHT_HORIZON[1], TWILIGHT_HORIZON[1], tw)) * twW;
  b += (mix(NIGHT_HORIZON[2], TWILIGHT_HORIZON[2], tw)) * twW;
  // Overcast / fog: pull toward a neutral grey that follows daylight.
  const day = smoothstep(-0.08, 0.5, Math.sin(c.sunAlt));
  const lum = mix(0.006, 0.55, day) * mix(1, 0.55, w.storm);
  const grey = [lum * 0.97, lum, lum * 1.03];
  const k = Math.max(w.overcast * 0.85, w.fog);
  return out.setRGB(mix(r, grey[0]!, k), mix(g, grey[1]!, k), mix(b, grey[2]!, k));
}

export function techNightLevel(tech: LightingTech): number {
  switch (tech) {
    case 'candle': return 0.10;
    case 'gas': return 0.35;
    case 'electric': return 0.75;
    case 'modern': return 1.0;
  }
}

export interface AtmosphereInputs {
  c: Celestial;
  w: WeatherParams;
  tech: LightingTech;
  /** Day of year 1..366 (haze varies with season). */
  doy: number;
  /** City light pollution 0..1 (0 before electricity). */
  cityGlow: number;
}

const hemi = new Color();

export function updateAtmosphere(a: AtmosphereState, inp: AtmosphereInputs): void {
  const { c, w } = inp;
  // Summer haze is more turbid than winter.
  const summer = 0.5 + 0.5 * Math.cos(((inp.doy - 200) / 365) * Math.PI * 2);
  a.scatter.turbidity = mix(2.0, 3.4, summer) + w.fog * 2 + w.storm * 1.5;
  a.scatter.rayleigh = 1.1 - 0.25 * w.overcast;
  a.scatter.mie = 0.005 + 0.004 * summer;
  a.scatter.mieG = 0.8;
  a.sunE = preethamSunE(c.sunAlt);

  const dayFactor = smoothstep(-0.14, 0.09, c.sunAlt);
  a.dayFactor = dayFactor;

  // Direct sun: transmittance colour × peak intensity, dimmed by cloud lid.
  sunTransmittance(c.sunAlt, a.scatter, a.sunColor);
  const above = smoothstep(-0.035, 0.012, c.sunAlt);
  const peak = Math.max(a.sunColor.r, a.sunColor.g, a.sunColor.b, 1e-4);
  const cloudOcc = 1 - 0.93 * w.overcast - 0.15 * w.cloud * (1 - w.overcast);
  a.sunIntensity = SUN_MAX * peak * above * Math.max(0, cloudOcc) * (1 - 0.5 * w.fog);
  a.sunColor.multiplyScalar(1 / peak);
  a.shadowStrength = MathUtils.clamp(1 - w.overcast * 0.92 - w.fog * 0.4, 0, 1);

  // Moon light
  const moonUp = smoothstep(-0.02, 0.06, c.moonAlt);
  a.moonIntensity = 0.24 * Math.pow(c.moonFraction, 1.6) * moonUp * (1 - 0.8 * w.overcast) * (1 - dayFactor);
  kelvinToLinear(8200, a.moonColor);

  // Fog and horizon
  horizonAverage(c, a.scatter, w, a.horizonColor);
  a.fogColor.copy(a.horizonColor);
  const baseFog = 0.00026 + 0.00012 * summer;
  a.fogDensity = baseFog +
    w.fog * 0.0062 + w.rain * 0.0011 + w.snow * 0.0016 + w.overcast * 0.00025 + w.storm * 0.0006;

  // Zenith / ambient estimate for cheap lights
  tmpDir.set(0, 1, 0);
  preethamRadiance(tmpDir, c.sunDir, a.scatter, a.zenithColor);
  const tw = smoothstep(-0.32, -0.02, c.sunAlt);
  a.zenithColor.r += mix(0.0006, 0.008, tw) * (1 - dayFactor);
  a.zenithColor.g += mix(0.0010, 0.016, tw) * (1 - dayFactor);
  a.zenithColor.b += mix(0.0035, 0.045, tw) * (1 - dayFactor);
  hemi.copy(a.zenithColor).lerp(a.horizonColor, 0.5);
  a.ambientColor.copy(hemi);

  // Artificial lighting on/off (lamps switch on at sunset, off after sunrise)
  const lampOn = 1 - smoothstep(-0.075, 0.03, c.sunAlt);
  a.night = lampOn;

  // Stars only when dark and clear
  a.stars = (1 - dayFactor) * (1 - w.overcast) * (1 - w.fog) * (1 - inp.cityGlow * 0.65);
  a.cityGlow = inp.cityGlow * (1 - dayFactor) * (0.6 + 0.6 * Math.max(w.overcast, w.fog));

  a.mist = mistAmount(c, w);
  a.flash = w.lightning;

  // Exposure: piecewise curve over sun altitude (degrees), eased later by the auto-exposure.
  const altDeg = MathUtils.radToDeg(c.sunAlt);
  a.exposure = exposureFor(altDeg, a.night * techNightLevel(inp.tech), w, inp.tech);
  a.envIntensity = mix(1, 0.85, w.overcast) + w.lightning * 2.5;
}

function mistAmount(c: Celestial, w: WeatherParams): number {
  // Early-morning ground mist: strongest from just before sunrise to ~2 h after (sun −6°…+12°).
  const t = smoothstep(-0.12, -0.02, c.sunAlt) * (1 - smoothstep(0.05, 0.28, c.sunAlt));
  return t * (1 - w.rain) * (1 - w.snow) * 0.55 + w.fog * 0.5;
}

const EXPO_ALT = [-18, -12, -8, -4, -1, 3, 8, 15, 30, 90];
const EXPO_VAL = [6.5, 5.2, 3.9, 2.5, 1.5, 1.0, 0.72, 0.56, 0.5, 0.47];

function exposureFor(altDeg: number, lights: number, w: WeatherParams, tech: LightingTech): number {
  let e = EXPO_VAL[EXPO_VAL.length - 1]!;
  if (altDeg <= EXPO_ALT[0]!) e = EXPO_VAL[0]!;
  else {
    for (let i = 0; i < EXPO_ALT.length - 1; i++) {
      const a0 = EXPO_ALT[i]!;
      const a1 = EXPO_ALT[i + 1]!;
      if (altDeg >= a0 && altDeg <= a1) {
        const t = smoothstep(a0, a1, altDeg);
        e = mix(EXPO_VAL[i]!, EXPO_VAL[i + 1]!, t);
        break;
      }
    }
  }
  // Dark-adapted eyes open up further in unlit eras; lit façades pull exposure down.
  if (tech === 'candle') e *= 1.5;
  e *= mix(1, 0.62, lights);
  e *= mix(1, 1.45, w.overcast * 0.7) * mix(1, 1.25, w.storm * 0.6);
  return e;
}
