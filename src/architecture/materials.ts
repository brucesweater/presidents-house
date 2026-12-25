/**
 * Material library for one world. Everything is a patched MeshStandardMaterial so it shares the
 * weathering / wetness / snow / night-light / mist shader code (see scene/patchMaterial.ts).
 */
import { Color, DoubleSide, FrontSide, MeshStandardMaterial, type Material } from 'three';
import type { EnvUniforms } from '../scene/envUniforms';
import { patchMaterial, type ExtraHooks, type PatchConfig } from '../scene/patchMaterial';
import type { ShadowSystem } from '../scene/lights';
import { RES } from '../site/layout';
import { glassExtra } from './glass';

/** sRGB hex of the warm, slightly grey-cream whitewash over Aquia Creek sandstone. */
export const WHITEWASH = '#e7e3d6';

export interface MaterialSet {
  /** Whitewashed Aquia sandstone, ashlar coursing (façades). */
  stone: MeshStandardMaterial;
  /** Rusticated Ground Floor: deep channels. */
  stoneRustic: MeshStandardMaterial;
  /** Smooth painted stone (columns, mouldings): fine drum joints only. */
  stoneSmooth: MeshStandardMaterial;
  /** Painted wood (window sashes, doors). */
  paintWood: MeshStandardMaterial;
  ironBlack: MeshStandardMaterial;
  roofMetal: MeshStandardMaterial;
  glass: MeshStandardMaterial;
  /** Glowing lantern / lamp glass (emissive follows uWhLampGlow). */
  lampGlass: MeshStandardMaterial;
  terrain: MeshStandardMaterial;
  mud: { value: number };
  all: Material[];
  /** Painted brick (West/East Wing walls). */
  paintBrick: MeshStandardMaterial;
  /** Cached named material (created once per world). */
  named(key: string, color: string, cfg: PatchConfig, params?: { roughness?: number; metalness?: number; doubleSide?: boolean }): MeshStandardMaterial;
  /** Create and register an additional material (kept for disposal). */
  make(color: string, cfg: PatchConfig, params?: { roughness?: number; metalness?: number; doubleSide?: boolean }): MeshStandardMaterial;
  dispose(): void;
}

const GRASS_FRAG = /* glsl */ `
{
  vec2 gp = whPos.xz;
  float n1 = whFbm2(gp * 0.055);
  float n2 = whFbm2(gp * 0.65 + 4.0);
  float n3 = whNoise2L(gp * 7.0);
  float n4 = whNoise2L(gp * 31.0);
  vec3 gA = pow(vec3(0.21, 0.36, 0.11), vec3(2.2));
  vec3 gB = pow(vec3(0.37, 0.47, 0.17), vec3(2.2));
  vec3 gD = pow(vec3(0.48, 0.42, 0.21), vec3(2.2));
  vec3 grass = mix(gA, gB, 0.2 + 0.6 * smoothstep(0.25, 0.75, n1));
  grass = mix(grass, gD, smoothstep(0.6, 0.9, whFbm2(gp * 0.03 + 9.0)) * 0.16);
  grass *= 0.80 + 0.40 * n2;
  grass *= (0.92 + 0.16 * n3) * (0.94 + 0.12 * n4);
  float inG = (1.0 - smoothstep(118.0, 126.0, abs(gp.x))) * smoothstep(-96.0, -90.0, gp.y) * (1.0 - smoothstep(214.0, 222.0, gp.y));
  float band = step(0.5, fract(gp.x / 7.0 + gp.y * 0.0));
  grass *= 1.0 + inG * (band - 0.5) * 0.15;
  grass *= uWhGrass;
  vec3 mudC = pow(vec3(0.36, 0.27, 0.18), vec3(2.2)) * (0.75 + 0.5 * n2);
  diffuseColor.rgb = mix(grass, mudC, uMud);
}`;

const GRASS_NORMAL = /* glsl */ `
{
  float relief = (whNoise2L(whPos.xz * 46.0) - 0.5) * 0.012 + (whFbm2(whPos.xz * 3.1) - 0.5) * 0.035;
  normal = whBump(normal, relief, faceDirection);
}`;

function grassExtra(): ExtraHooks {
  return { key: 'grass', uniforms: { uMud: { value: 0 } }, fragDecl: 'uniform float uMud;', fragBase: GRASS_FRAG, fragNormal: GRASS_NORMAL };
}

export function makeMaterials(env: EnvUniforms, shadows: ShadowSystem, grade = RES.northGrade): MaterialSet {
  const all: Material[] = [];

  const make: MaterialSet['make'] = (color, cfg, params = {}) => {
    const m = new MeshStandardMaterial({
      color: new Color(color),
      roughness: params.roughness ?? 0.85,
      metalness: params.metalness ?? 0,
      side: params.doubleSide ? DoubleSide : FrontSide
    });
    patchMaterial(m, env, cfg);
    shadows.register(m);
    all.push(m);
    return m;
  };

  const cache = new Map<string, MeshStandardMaterial>();
  const named: MaterialSet['named'] = (key, color, cfg, params) => {
    let mat = cache.get(key);
    if (!mat) {
      mat = make(color, cfg, params);
      cache.set(key, mat);
    }
    return mat;
  };
  const paintBrick = make(WHITEWASH, {
    key: 'brick', stone: { block: 0.235, course: 0.078, joint: 0.011, depth: 0.004, seed: 3.3 },
    wear: 0.6, grade, snow: 1, flood: true, mist: true
  }, { roughness: 0.88 });
  const stone = make(WHITEWASH, {
    key: 'stone', stone: { block: 1.12, course: 0.55, joint: 0.014, depth: 0.007, seed: 1.7 },
    wear: 0.85, grade, snow: 1, flood: true, mist: true
  }, { roughness: 0.9 });
  const stoneRustic = make(WHITEWASH, {
    key: 'rustic', stone: { block: 1.5, course: 0.92, joint: 0.06, depth: 0.05, seed: 4.1 },
    wear: 1, grade, snow: 1, flood: true, mist: true
  }, { roughness: 0.93 });
  const stoneSmooth = make(WHITEWASH, {
    key: 'smooth', stone: { block: 1.6, course: 1.2, joint: 0.008, depth: 0.003, seed: 2.9 },
    wear: 0.7, grade, snow: 1, flood: true, mist: true
  }, { roughness: 0.86 });
  const paintWood = make('#efece2', { key: 'wood', wear: 0.35, grade, snow: 1, flood: true, mist: true }, { roughness: 0.42 });
  const ironBlack = make('#15161a', { key: 'iron', wear: 0, wet: 0.5, snow: 0.6, flood: true, mist: true }, { roughness: 0.48, metalness: 0.55 });
  const roofMetal = make('#6d7278', { key: 'roof', wear: 0.2, grade, wet: 0.7, snow: 1, flood: true, mist: true }, { roughness: 0.55, metalness: 0.7 });
  const glass = make('#0a0c10', { key: 'glass', extra: glassExtra(), wet: 0.1, snow: 0, flood: true }, { roughness: 0.035, metalness: 0.0 });
  glass.envMapIntensity = 1.6;
  const lampGlass = make('#efe2b8', {
    key: 'lamp', wet: 0, snow: 0,
    extra: { key: 'lampglow', fragDecl: 'uniform float uWhLampGlow;', fragEmissive: 'totalEmissiveRadiance += vec3(1.0, 0.74, 0.42) * uWhLampGlow * 6.0;' }
  }, { roughness: 0.25 });
  const grass = grassExtra();
  const mudU = grass.uniforms!['uMud']!;
  const terrain = make('#ffffff', { key: 'terrain', extra: grass, wet: 0.6, snow: 1, flood: true, mist: true }, { roughness: 0.96 });

  return {
    stone, stoneRustic, stoneSmooth, paintWood, ironBlack, roofMetal, glass, lampGlass, paintBrick, named, terrain,
    mud: mudU as { value: number },
    all,
    make,
    dispose() {
      for (const m of all) {
        shadows.unregister(m);
        m.dispose();
      }
      all.length = 0;
    }
  };
}
