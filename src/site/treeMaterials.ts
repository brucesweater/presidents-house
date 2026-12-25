/**
 * Materials for trees: bark, leaf cards (procedural leaf shape, seasonal colour/density, wind flutter),
 * solid crown blobs for the farthest LOD, and an alpha-discarding depth material so leaf shadows
 * follow the same shape. Wind sways the whole tree by height and flutters individual leaves.
 */
import { DoubleSide, MeshDepthMaterial, RGBADepthPacking, type MeshStandardMaterial } from 'three';
import type { MaterialSet } from '../architecture/materials';
import type { EnvUniforms } from '../scene/envUniforms';
import type { ExtraHooks } from '../scene/patchMaterial';

const VERT_COMMON = /* glsl */ `
attribute float aHeightK;
varying float vTreeRand;
`;

const SWAY = /* glsl */ `
{
  float sk = aHeightK * aHeightK;
  #ifdef USE_INSTANCING
    mat3 whIm = mat3(instanceMatrix);
    vec3 wl = inverse(whIm) * uWhWind;
    vec2 wph = instanceMatrix[3].xz;
  #else
    vec3 wl = uWhWind;
    vec2 wph = vec2(0.0);
  #endif
  vTreeRand = fract(sin(dot(wph, vec2(12.9898, 78.233))) * 43758.5453);
  float gust = 0.55 + 0.45 * sin(uWhTime * 1.25 + wph.x * 0.11 + wph.y * 0.07);
  transformed.xz += wl.xz * sk * 0.03 * gust * (1.0 + length(wl) * 0.04);
  transformed.y -= length(wl.xz) * sk * 0.012 * gust;
}
`;

const LEAF_SHAPE = /* glsl */ `
vec2 lq = (vUvM - 0.5) * 2.0;
float lshape = 1.0 - (lq.x * lq.x * 1.7 + pow(abs(lq.y), 1.5) * 1.0);
`;

export interface TreeMats {
  bark: MeshStandardMaterial;
  leaf: MeshStandardMaterial;
  blob: MeshStandardMaterial;
  leafDepth: MeshDepthMaterial;
  evergreen: { value: number };
  dispose(): void;
}

function leafExtra(evergreen: { value: number }, blob: boolean): ExtraHooks {
  return {
    key: blob ? 'blob' : 'leaf',
    uniforms: { uEvergreen: evergreen },
    vertexDecl: `${VERT_COMMON}attribute vec2 aRand;\nattribute float aBlob;\nattribute vec3 aCenter;\nvarying vec2 vLeafRand;\nvarying float vBlob;`,
    vertexMain: `${SWAY}
vLeafRand = aRand;
vBlob = aBlob;
{
  float fl = uWhTime * 6.0 + aRand.x * 40.0;
  float wl2 = length(uWhWind.xz);
  transformed += vec3(sin(fl), cos(fl * 1.13), sin(fl * 0.87)) * (0.008 + 0.012 * wl2) * ${blob ? '0.0' : '1.0'};
}`,
    fragDecl: `varying float vTreeRand;\nvarying vec2 vLeafRand;\nvarying float vBlob;\nuniform vec4 uWhSeason;\nuniform float uEvergreen;`,
    fragBase: /* glsl */ `
${LEAF_SHAPE}
float dens = mix(uWhSeason.x, max(uWhSeason.x, 0.93), uEvergreen);
float isBlob = ${blob ? '1.0' : '0.0'};
if (isBlob < 0.5) {
  if (lshape < 0.0 || vLeafRand.x > dens) discard;
} else {
  // blob: solid, but thin out in winter (bare-tree silhouette is approximated by darker, sparse crowns)
  float n = whNoise3(whPos * 2.2);
  if (uEvergreen < 0.5 && n > 0.32 + dens * 0.75) discard;
}
float rnd = vLeafRand.x;
vec3 summer = vec3(0.075, 0.20, 0.05) * (0.8 + 0.5 * rnd);
vec3 spring = vec3(0.24, 0.42, 0.10) * (0.85 + 0.35 * rnd);
vec3 leafCol = mix(summer, spring, uWhSeason.w);
vec3 a1 = vec3(0.50, 0.22, 0.03);
vec3 a2 = vec3(0.55, 0.06, 0.03);
vec3 a3 = vec3(0.58, 0.43, 0.06);
float pick = fract(vTreeRand * 3.7 + rnd * 0.4);
vec3 aut = pick < 0.34 ? a1 : (pick < 0.67 ? a2 : a3);
leafCol = mix(leafCol, aut * (0.75 + 0.5 * rnd), uWhSeason.y * (1.0 - uEvergreen));
leafCol = mix(leafCol, vec3(0.06, 0.16, 0.05) * (0.8 + 0.4 * rnd), uEvergreen * 0.85);
float bl = uWhSeason.z * step(vLeafRand.y, 0.9) * step(0.001, vLeafRand.y);
leafCol = mix(leafCol, vec3(0.95, 0.72, 0.78) * (0.85 + 0.2 * rnd), bl * 0.9);
diffuseColor.rgb = leafCol * (0.85 + 0.25 * (${blob ? 'whNoise3(whPos * 3.0)' : 'lshape'}));
`,
    fragRough: 'roughnessFactor = 0.62;'
  };
}

const BARK: ExtraHooks = {
  key: 'bark',
  vertexDecl: VERT_COMMON,
  vertexMain: SWAY,
  fragDecl: 'varying float vTreeRand;',
  fragBase: /* glsl */ `
{
  float streak = whFbm2(vec2(vUvM.x * 5.0, vUvM.y * 0.55));
  float ring = whNoise2(vec2(vUvM.x * 22.0, vUvM.y * 3.0));
  vec3 b = mix(vec3(0.075, 0.055, 0.04), vec3(0.16, 0.13, 0.10), streak);
  diffuseColor.rgb = b * (0.8 + 0.4 * ring);
}`
};

export function makeTreeMats(m: MaterialSet, env: EnvUniforms): TreeMats {
  const evergreen = { value: 0 };
  const evergreenOn = { value: 1 };
  const bark = m.named('treeBark', '#ffffff', { key: 'bark', wet: 0.8, snow: 0.7, mist: true, flood: true, extra: BARK }, { roughness: 0.95 });
  const leaf = m.make('#ffffff', { key: 'leaf', wet: 0.3, snow: 0, mist: true, flood: true, extra: leafExtra(evergreen, false) }, { roughness: 0.62, doubleSide: true });
  const blob = m.make('#ffffff', { key: 'blobleaf', wet: 0.3, snow: 0.4, mist: true, flood: true, extra: leafExtra(evergreen, true) }, { roughness: 0.65 });
  void evergreenOn;

  // Depth material with the same leaf-shape / density discard (shadows and AO)
  const leafDepth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide });
  leafDepth.onBeforeCompile = (shader) => {
    shader.uniforms['uWhSeason'] = env.uWhSeason;
    shader.uniforms['uWhWind'] = env.uWhWind;
    shader.uniforms['uWhTime'] = env.uWhTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float aHeightK;\nattribute vec2 aRand;\nvarying vec2 vR;\nvarying vec2 vQ;\nuniform vec3 uWhWind;\nuniform float uWhTime;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvR = aRand;\nvQ = uv;\n{\n  float sk = aHeightK * aHeightK;\n  #ifdef USE_INSTANCING\n    vec3 wl = inverse(mat3(instanceMatrix)) * uWhWind;\n    vec2 wph = instanceMatrix[3].xz;\n  #else\n    vec3 wl = uWhWind;\n    vec2 wph = vec2(0.0);\n  #endif\n  float gust = 0.55 + 0.45 * sin(uWhTime * 1.25 + wph.x * 0.11 + wph.y * 0.07);\n  transformed.xz += wl.xz * sk * 0.03 * gust * (1.0 + length(wl) * 0.04);\n}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vR;\nvarying vec2 vQ;\nuniform vec4 uWhSeason;`)
      .replace('void main() {', `void main() {\n  vec2 lq = (vQ - 0.5) * 2.0;\n  float lshape = 1.0 - (lq.x * lq.x * 1.7 + pow(abs(lq.y), 1.5) * 1.0);\n  if (lshape < 0.0 || vR.x > max(uWhSeason.x, 0.0)) discard;`);
  };
  leafDepth.customProgramCacheKey = () => 'leafDepth';

  return {
    bark, leaf, blob, leafDepth, evergreen,
    dispose() {
      leafDepth.dispose();
    }
  };
}
