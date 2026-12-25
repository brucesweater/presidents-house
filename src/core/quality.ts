/**
 * Quality presets (Low / Medium / High / Ultra), GPU-tier auto-selection with
 * detect-gpu, and a small dynamic-resolution governor that holds the frame rate.
 */
import { getGPUTier } from 'detect-gpu';
import type { QualityName } from './types';

export type AoMode = 'off' | 'Low' | 'Medium' | 'High' | 'Ultra';

export interface QualityPreset {
  name: QualityName;
  /** Upper bound for devicePixelRatio (dynamic resolution may go lower). */
  pixelRatioMax: number;
  shadowCascades: number;
  shadowMapSize: number;
  shadowFar: number;
  ao: AoMode;
  aoHalfRes: boolean;
  bloom: boolean;
  smaa: boolean;
  /** Fraction of tree instances kept (1 = all). */
  treeDensity: number;
  /** Simulated floodlights evaluated per fragment at night. */
  floodLights: number;
  /** PMREM cube face size for the sky environment. */
  envSize: number;
  /** Planar reflections for puddles in wet weather. */
  puddleReflections: boolean;
  /** Scale for rain/snow/smoke particle counts. */
  particleScale: number;
  /** Procedural texture resolution. */
  textureSize: number;
  /** Per-blade grass close to the camera. */
  grassBlades: boolean;
  targetFps: number;
}

export const PRESETS: Record<QualityName, QualityPreset> = {
  low: {
    name: 'low', pixelRatioMax: 1, shadowCascades: 2, shadowMapSize: 1024, shadowFar: 260,
    ao: 'off', aoHalfRes: true, bloom: false, smaa: false, treeDensity: 0.45, floodLights: 4,
    envSize: 64, puddleReflections: false, particleScale: 0.35, textureSize: 512, grassBlades: false, targetFps: 30
  },
  medium: {
    name: 'medium', pixelRatioMax: 1.5, shadowCascades: 3, shadowMapSize: 1024, shadowFar: 380,
    ao: 'Low', aoHalfRes: true, bloom: true, smaa: true, treeDensity: 0.75, floodLights: 8,
    envSize: 128, puddleReflections: false, particleScale: 0.6, textureSize: 1024, grassBlades: false, targetFps: 30
  },
  high: {
    name: 'high', pixelRatioMax: 2, shadowCascades: 3, shadowMapSize: 2048, shadowFar: 520,
    ao: 'Medium', aoHalfRes: true, bloom: true, smaa: true, treeDensity: 1, floodLights: 12,
    envSize: 256, puddleReflections: true, particleScale: 1, textureSize: 2048, grassBlades: false, targetFps: 60
  },
  ultra: {
    name: 'ultra', pixelRatioMax: 2, shadowCascades: 4, shadowMapSize: 4096, shadowFar: 700,
    ao: 'High', aoHalfRes: false, bloom: true, smaa: true, treeDensity: 1, floodLights: 16,
    envSize: 256, puddleReflections: true, particleScale: 1.4, textureSize: 2048, grassBlades: true, targetFps: 60
  }
};

export const QUALITY_ORDER: readonly QualityName[] = ['low', 'medium', 'high', 'ultra'];

export interface GpuInfo {
  tier: number;
  type: string;
  gpu: string;
  isMobile: boolean;
}

/** Choose a default preset from the GPU tier. Falls back to heuristics if the lookup fails. */
export async function detectQuality(): Promise<{ name: QualityName; info: GpuInfo }> {
  const mobile = /android|iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let info: GpuInfo = { tier: 2, type: 'FALLBACK', gpu: 'unknown', isMobile: mobile };
  try {
    const url = new URL('gpu-benchmarks', document.baseURI).href;
    const t = await Promise.race([
      getGPUTier({ benchmarksURL: url }),
      new Promise<null>((r) => setTimeout(() => r(null), 2500))
    ]);
    if (t) info = { tier: t.tier, type: t.type, gpu: t.gpu ?? 'unknown', isMobile: t.isMobile ?? mobile };
  } catch {
    /* keep fallback */
  }
  let name: QualityName;
  if (info.type === 'BLOCKLISTED' || info.tier === 0) name = 'low';
  else if (info.isMobile) name = info.tier >= 3 ? 'medium' : 'low';
  else if (info.tier >= 3) name = 'high';
  else if (info.tier === 2) name = 'medium';
  else name = 'low';
  return { name, info };
}

/**
 * Dynamic resolution: watches an exponential moving average of the frame time
 * and nudges the render scale so the target frame rate holds.
 */
export class DynamicResolution {
  scale = 1;
  private ema = 16.7;
  private since = 0;
  private lastChange = 0;
  minScale = 0.55;

  reset(): void {
    this.scale = 1;
    this.ema = 16.7;
    this.since = 0;
    this.lastChange = 0;
  }

  /** Returns true when the scale changed. dt in seconds. */
  update(dt: number, targetFps: number, enabled: boolean): boolean {
    const ms = Math.min(dt, 0.25) * 1000;
    this.ema += (ms - this.ema) * 0.05;
    this.since += dt;
    this.lastChange += dt;
    if (!enabled || this.since < 0.5 || this.lastChange < 1.2) return false;
    this.since = 0;
    const budget = 1000 / targetFps;
    if (this.ema > budget * 1.18 && this.scale > this.minScale) {
      this.scale = Math.max(this.minScale, this.scale - 0.1);
      this.lastChange = 0;
      return true;
    }
    if (this.ema < budget * 0.72 && this.scale < 1) {
      this.scale = Math.min(1, this.scale + 0.05);
      this.lastChange = 0;
      return true;
    }
    return false;
  }

  get frameMs(): number {
    return this.ema;
  }
}
