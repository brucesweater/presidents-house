/**
 * patchMaterial(): injects the procedural weathering / weather / night-light / mist / reveal
 * shader code into a MeshStandardMaterial or MeshPhysicalMaterial via onBeforeCompile.
 * The patch is stored in userData so the shadow system can chain it after three's CSM hook.
 */
import { Vector4, type IUniform, type MeshPhysicalMaterial, type MeshStandardMaterial, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import type { EnvUniforms } from './envUniforms';
import {
  FRAG_FLOOD, FRAG_GEOM_NORMAL, FRAG_HEAD, FRAG_HELPERS, FRAG_MIST, FRAG_ROUGH, FRAG_STONE,
  FRAG_STONE_NORMAL, FRAG_WEAR, FRAG_WEATHER, FRAG_WORLD_NORMAL, VERT_DECL
} from './shaderChunks';

export type StdMat = MeshStandardMaterial | MeshPhysicalMaterial;
type Shader = WebGLProgramParametersWithUniforms;
export type PatchFn = (shader: Shader, renderer: WebGLRenderer) => void;

export interface StoneCfg {
  /** Block length along the course, metres. */
  block: number;
  /** Course (row) height, metres. */
  course: number;
  /** Joint width, metres. */
  joint: number;
  /** Joint depth, metres (bump). */
  depth: number;
  seed?: number;
}

export interface ExtraHooks {
  key: string;
  uniforms?: Record<string, IUniform>;
  vertexDecl?: string;
  /** Runs right after `transformed` is initialised (before project_vertex). */
  vertexMain?: string;
  fragDecl?: string;
  /** Base colour: runs right after the geometric normal is known, before joints/wear/weather. */
  fragBase?: string;
  fragAlbedo?: string;
  fragRough?: string;
  fragNormal?: string;
  fragEmissive?: string;
  fragEnd?: string;
}

export interface PatchConfig {
  key: string;
  stone?: StoneCfg;
  /** Grime/streak amount 0..1 (0 disables tonal wear). */
  wear?: number;
  /** World Y of the ground line for grime near the base. */
  grade?: number;
  /** Wetness response 0..1 (default 1). */
  wet?: number;
  /** Snow response 0..1 (default 0 = no snow). */
  snow?: number;
  flood?: boolean;
  mist?: boolean;
  extra?: ExtraHooks;
}

export interface WhUniforms {
  uWhStone: IUniform<Vector4>;
  uWhWear: IUniform<number>;
  uWhGrade: IUniform<number>;
  uWhWetK: IUniform<number>;
  uWhSnowK: IUniform<number>;
  uWhReveal: IUniform<number>;
  uWhSeed: IUniform<number>;
}

export interface WhData {
  u: WhUniforms;
  cfg: PatchConfig;
  patch: PatchFn;
}

const NO_REVEAL = 1e5;

export function whOf(mat: StdMat): WhData | undefined {
  return mat.userData['wh'] as WhData | undefined;
}

export function patchMaterial<T extends StdMat>(mat: T, env: EnvUniforms, cfg: PatchConfig): T {
  const st = cfg.stone;
  const u: WhUniforms = {
    uWhStone: { value: new Vector4(st?.block ?? 1, st?.course ?? 1, st?.joint ?? 0.01, st?.depth ?? 0.01) },
    uWhWear: { value: cfg.wear ?? 0 },
    uWhGrade: { value: cfg.grade ?? 0 },
    uWhWetK: { value: cfg.wet ?? 1 },
    uWhSnowK: { value: cfg.snow ?? 0 },
    uWhReveal: { value: NO_REVEAL },
    uWhSeed: { value: st?.seed ?? 1.7 }
  };
  const ex = cfg.extra;

  const patch: PatchFn = (shader) => {
    Object.assign(shader.uniforms, env, u, ex?.uniforms ?? {});
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_DECL}${ex?.vertexDecl ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvUvM = uv;\n${ex?.vertexMain ?? ''}`);
    let f = shader.fragmentShader;
    f = f.replace('#include <common>', `#include <common>\n${FRAG_HELPERS}${ex?.fragDecl ?? ''}`);
    f = f.replace('vec4 diffuseColor = vec4( diffuse, opacity );', FRAG_HEAD);
    f = f.replace(
      '#include <color_fragment>',
      `#include <color_fragment>\n${FRAG_GEOM_NORMAL}${ex?.fragBase ?? ''}${st ? FRAG_STONE : ''}${cfg.wear ? FRAG_WEAR : ''}${FRAG_WEATHER}${ex?.fragAlbedo ?? ''}`
    );
    f = f.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${FRAG_ROUGH}${ex?.fragRough ?? ''}`);
    f = f.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>\n${st ? FRAG_STONE_NORMAL : ''}${FRAG_WORLD_NORMAL}${ex?.fragNormal ?? ''}`
    );
    f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${ex?.fragEmissive ?? ''}`);
    f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${cfg.flood ? FRAG_FLOOD : ''}`);
    f = f.replace('#include <fog_fragment>', `#include <fog_fragment>\n${cfg.mist ? FRAG_MIST : ''}${ex?.fragEnd ?? ''}`);
    shader.fragmentShader = f;
  };

  const data: WhData = { u, cfg, patch };
  mat.userData['wh'] = data;
  mat.onBeforeCompile = patch;
  const key = `${cfg.key}|${st ? 's' : ''}${cfg.wear ? 'w' : ''}${cfg.flood ? 'f' : ''}${cfg.mist ? 'm' : ''}|${ex?.key ?? ''}`;
  mat.customProgramCacheKey = () => key;
  return mat;
}

/** Animate a part's build-in: everything above `y` is hidden (use a large value to show all). */
export function setReveal(mat: StdMat, y: number): void {
  const d = whOf(mat);
  if (d) d.u.uWhReveal.value = y;
}

export const REVEAL_ALL = NO_REVEAL;
