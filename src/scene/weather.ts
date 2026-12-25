/**
 * Weather model: the discrete weather kind selects a target parameter set, and the
 * live parameters ease toward it. Surface wetness and snow cover lag behind the
 * precipitation so puddles form and snow builds up (and melts) over time.
 */
import { MathUtils } from 'three';
import type { WeatherKind } from '../core/types';

export interface WeatherParams {
  /** Cloud coverage 0..1 (procedural sky clouds). */
  cloud: number;
  cloudDensity: number;
  /** Flat grey cloud lid 0..1 (hides the sun, kills hard shadows). */
  overcast: number;
  /** Dark, heavy cloud 0..1. */
  storm: number;
  /** Ground-level fog amount 0..1. */
  fog: number;
  rain: number;
  snow: number;
  /** Mean wind speed, m/s. */
  wind: number;
  /** Direction the wind blows TOWARD, radians in the XZ plane (0 = +X). */
  windDir: number;
  /** Surface wetness (lags rain). */
  wet: number;
  /** Snow accumulation (lags snowfall). */
  snowCover: number;
  /** Transient lightning flash 0..1. */
  lightning: number;
}

const TARGETS: Record<WeatherKind, Omit<WeatherParams, 'wet' | 'snowCover' | 'lightning' | 'windDir'>> = {
  clear:    { cloud: 0.08, cloudDensity: 0.30, overcast: 0.00, storm: 0.0, fog: 0.0, rain: 0.0, snow: 0.0, wind: 2.0 },
  partly:   { cloud: 0.48, cloudDensity: 0.50, overcast: 0.10, storm: 0.0, fog: 0.0, rain: 0.0, snow: 0.0, wind: 4.5 },
  overcast: { cloud: 0.95, cloudDensity: 0.75, overcast: 0.92, storm: 0.1, fog: 0.05, rain: 0.0, snow: 0.0, wind: 3.0 },
  fog:      { cloud: 0.90, cloudDensity: 0.60, overcast: 0.75, storm: 0.0, fog: 1.0, rain: 0.0, snow: 0.0, wind: 0.6 },
  rain:     { cloud: 1.00, cloudDensity: 0.85, overcast: 0.97, storm: 0.35, fog: 0.15, rain: 0.65, snow: 0.0, wind: 5.5 },
  thunder:  { cloud: 1.00, cloudDensity: 0.95, overcast: 1.00, storm: 1.0, fog: 0.10, rain: 1.0, snow: 0.0, wind: 10.0 },
  snow:     { cloud: 0.98, cloudDensity: 0.80, overcast: 0.93, storm: 0.1, fog: 0.25, rain: 0.0, snow: 0.75, wind: 3.0 }
};

export function createWeatherParams(): WeatherParams {
  return { ...TARGETS.clear, windDir: 0.35, wet: 0, snowCover: 0, lightning: 0 };
}

export class WeatherModel {
  readonly p: WeatherParams = createWeatherParams();
  private kind: WeatherKind = 'clear';
  private flashClock = 4;
  private flashPhase = -1;
  /** Seconds until the thunder for the last flash should be audible (for the audio layer). */
  thunderPending = -1;
  /** Azimuth of the current lightning bolt (radians). */
  flashAzimuth = 0;
  /** Set true for one frame when a new flash starts. */
  flashStarted = false;
  private windPhase = Math.random() * 100;
  /** When true wetness/snow jump straight to their targets (used for screenshots/tests). */
  instant = false;

  setKind(kind: WeatherKind, instant = false): void {
    this.kind = kind;
    if (instant) this.snapToTarget();
  }

  get weather(): WeatherKind {
    return this.kind;
  }

  private snapToTarget(): void {
    const t = TARGETS[this.kind];
    Object.assign(this.p, t);
    this.p.wet = Math.max(t.rain, t.snow * 0.4);
    this.p.snowCover = t.snow > 0 ? 1 : 0;
  }

  update(dt: number, timeSec: number): void {
    const p = this.p;
    const t = TARGETS[this.kind];
    const k = 1 - Math.exp(-dt / 2.2);
    p.cloud += (t.cloud - p.cloud) * k;
    p.cloudDensity += (t.cloudDensity - p.cloudDensity) * k;
    p.overcast += (t.overcast - p.overcast) * k;
    p.storm += (t.storm - p.storm) * k;
    p.fog += (t.fog - p.fog) * k;
    p.rain += (t.rain - p.rain) * k;
    p.snow += (t.snow - p.snow) * k;
    p.wind += (t.wind - p.wind) * k;
    this.windPhase += dt * (0.25 + p.wind * 0.03);

    // Wetness rises quickly in rain and dries slowly; snow melts slowly and builds up in ~15 s.
    const wetTarget = Math.max(p.rain, p.snow * 0.35);
    p.wet += (wetTarget - p.wet) * (wetTarget > p.wet ? 1 - Math.exp(-dt / 5) : 1 - Math.exp(-dt / 40));
    if (p.snow > 0.05) p.snowCover = Math.min(1, p.snowCover + dt * p.snow * 0.085);
    else p.snowCover = Math.max(0, p.snowCover - dt * 0.012);

    // Lightning: random double-strobe flashes during thunderstorms.
    p.lightning = 0;
    this.flashStarted = false;
    if (this.thunderPending > 0) this.thunderPending -= dt;
    if (this.kind === 'thunder') {
      this.flashClock -= dt;
      if (this.flashClock <= 0 && this.flashPhase < 0) {
        this.flashPhase = 0;
        this.flashStarted = true;
        this.flashAzimuth = Math.random() * Math.PI * 2;
        this.thunderPending = 1.2 + Math.random() * 4.5;
        this.flashClock = 3.5 + Math.random() * 9;
      }
    }
    if (this.flashPhase >= 0) {
      this.flashPhase += dt;
      const f = this.flashPhase;
      // strobes at 0-0.08 s, 0.16-0.22 s and a fading afterglow to 0.6 s
      let v = 0;
      if (f < 0.08) v = 1;
      else if (f < 0.16) v = 0.25;
      else if (f < 0.24) v = 0.85;
      else if (f < 0.6) v = 0.3 * (1 - (f - 0.24) / 0.36);
      p.lightning = v;
      if (f > 0.62) this.flashPhase = -1;
    }
    // Gusting wind
    void timeSec;
  }

  /** Instantaneous wind speed with gusts. */
  gust(): number {
    const g = 0.72 + 0.28 * Math.sin(this.windPhase) + 0.18 * Math.sin(this.windPhase * 2.31 + 1.3);
    return Math.max(0, this.p.wind * g);
  }

  /** Force a lightning flash right now (used by tests / screenshots). */
  triggerFlash(): void {
    this.flashPhase = 0;
    this.flashStarted = true;
    this.flashAzimuth = Math.random() * Math.PI * 2;
    this.thunderPending = 1.5;
  }
}

export function windVector(p: WeatherParams, gust: number, out: { x: number; z: number }): void {
  out.x = Math.cos(p.windDir) * gust;
  out.z = Math.sin(p.windDir) * gust;
}

export function clamp01(x: number): number {
  return MathUtils.clamp(x, 0, 1);
}
