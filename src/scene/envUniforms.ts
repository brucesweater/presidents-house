/**
 * Uniforms shared by every patched material of one world (era instance):
 * weather state, night floodlights, ground mist and seasonal lawn tint.
 * Each World owns one EnvUniforms so split-screen compare can light two eras independently.
 */
import { Color, Vector2, Vector3, Vector4, type IUniform } from 'three';

export const FLOOD_MAX = 16;

export interface EnvUniforms {
  uWhTime: IUniform<number>;
  uWhWet: IUniform<number>;
  uWhSnow: IUniform<number>;
  uWhFloodOn: IUniform<number>;
  uWhFloodCount: IUniform<number>;
  uWhFloodPos: IUniform<Vector3[]>;
  uWhFloodDir: IUniform<Vector3[]>;
  uWhFloodCol: IUniform<Vector3[]>;
  uWhFloodCone: IUniform<Vector2[]>;
  uWhMist: IUniform<number>;
  uWhMistColor: IUniform<Color>;
  uWhMistBase: IUniform<number>;
  uWhGrass: IUniform<Color>;
  uWhLeafTint: IUniform<Color>;
  uWhLeafDensity: IUniform<number>;
  uWhWind: IUniform<Vector3>;
  /** Fraction of windows that are lit (0 by day). */
  uWhWindowLit: IUniform<number>;
  uWhWindowWarm: IUniform<Color>;
  /** Lamps / lanterns glow (0..1). */
  uWhLampGlow: IUniform<number>;
  /** Foliage season: x = leaf density (0 bare … 1 full), y = autumn colour 0..1, z = blossom 0..1, w = spring freshness 0..1. */
  uWhSeason: IUniform<Vector4>;
}

const arr = <T>(n: number, f: () => T): T[] => Array.from({ length: n }, f);

export function createEnvUniforms(): EnvUniforms {
  return {
    uWhTime: { value: 0 },
    uWhWet: { value: 0 },
    uWhSnow: { value: 0 },
    uWhFloodOn: { value: 0 },
    uWhFloodCount: { value: 0 },
    uWhFloodPos: { value: arr(FLOOD_MAX, () => new Vector3()) },
    uWhFloodDir: { value: arr(FLOOD_MAX, () => new Vector3(0, -1, 0)) },
    uWhFloodCol: { value: arr(FLOOD_MAX, () => new Vector3()) },
    uWhFloodCone: { value: arr(FLOOD_MAX, () => new Vector2(0.7, 0.9)) },
    uWhMist: { value: 0 },
    uWhMistColor: { value: new Color(0.7, 0.75, 0.8) },
    uWhMistBase: { value: 3 },
    uWhGrass: { value: new Color(1, 1, 1) },
    uWhLeafTint: { value: new Color(1, 1, 1) },
    uWhLeafDensity: { value: 1 },
    uWhWind: { value: new Vector3(0, 0, 0) },
    uWhWindowLit: { value: 0 },
    uWhWindowWarm: { value: new Color(1.0, 0.72, 0.42) },
    uWhLampGlow: { value: 0 },
    uWhSeason: { value: new Vector4(1, 0, 0, 0) }
  };
}

/** Per-frame values that come from the weather/atmosphere models. */
export interface EnvFrame {
  time: number;
  wet: number;
  snow: number;
  mist: number;
  mistColor: Color;
  mistBase: number;
}

export function applyEnvFrame(u: EnvUniforms, f: EnvFrame): void {
  u.uWhTime.value = f.time;
  u.uWhWet.value = f.wet;
  u.uWhSnow.value = f.snow;
  u.uWhMist.value = f.mist;
  u.uWhMistColor.value.copy(f.mistColor);
  u.uWhMistBase.value = f.mistBase;
}
