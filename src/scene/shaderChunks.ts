/**
 * GLSL snippets injected into three's MeshStandard/PhysicalMaterial by patchMaterial().
 * Everything is world-space and procedural, so no UV unwrapping or texture downloads are needed:
 * ashlar joints, tonal variation, grime, rain streaks, wetness/puddles, snow, night floodlights, mist.
 */

export const VERT_DECL = /* glsl */ `
varying vec2 vUvM;
`;

export const FRAG_HELPERS = /* glsl */ `
const int WH_FLOOD_MAX = 16;
varying vec2 vUvM;
uniform float uWhTime;
uniform float uWhWet;
uniform float uWhSnow;
uniform float uWhFloodOn;
uniform int uWhFloodCount;
uniform vec3 uWhFloodPos[WH_FLOOD_MAX];
uniform vec3 uWhFloodDir[WH_FLOOD_MAX];
uniform vec3 uWhFloodCol[WH_FLOOD_MAX];
uniform vec2 uWhFloodCone[WH_FLOOD_MAX];
uniform float uWhMist;
uniform vec3 uWhMistColor;
uniform float uWhMistBase;
uniform vec3 uWhGrass;
uniform vec4 uWhStone;      // block length, course height, joint width, joint depth (metres)
uniform float uWhWear;      // grime / streak amount 0..1
uniform float uWhGrade;     // world Y of the local ground line
uniform float uWhWetK;      // wetness response of this material
uniform float uWhSnowK;     // snow response of this material
uniform float uWhReveal;    // world Y above which the part is not yet built
uniform float uWhSeed;

float whHash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float whHash31(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
float whNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(whHash21(i), whHash21(i + vec2(1.0, 0.0)), u.x),
             mix(whHash21(i + vec2(0.0, 1.0)), whHash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float whNoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float a = mix(mix(whHash31(i), whHash31(i + vec3(1,0,0)), u.x), mix(whHash31(i + vec3(0,1,0)), whHash31(i + vec3(1,1,0)), u.x), u.y);
  float b = mix(mix(whHash31(i + vec3(0,0,1)), whHash31(i + vec3(1,0,1)), u.x), mix(whHash31(i + vec3(0,1,1)), whHash31(i + vec3(1,1,1)), u.x), u.y);
  return mix(a, b, u.z);
}
// Footprint-aware noise: octaves finer than a pixel fade to their mean, so distant surfaces don't alias.
float whNoise2L(vec2 p) {
  vec2 fw = fwidth(p);
  return mix(0.5, whNoise2(p), 1.0 - smoothstep(0.3, 0.8, max(fw.x, fw.y)));
}
float whNoise3L(vec3 p) {
  vec3 fw = fwidth(p);
  return mix(0.5, whNoise3(p), 1.0 - smoothstep(0.3, 0.8, max(max(fw.x, fw.y), fw.z)));
}
float whFbm2(vec2 p) {
  vec2 fw = fwidth(p);
  float w = max(fw.x, fw.y);
  float a = 0.5;
  float s = 0.0;
  float f = 1.0;
  for (int i = 0; i < 4; i++) {
    s += a * mix(0.5, whNoise2(p), 1.0 - smoothstep(0.3, 0.8, w * f));
    p = p * 2.03 + 11.7; a *= 0.5; f *= 2.03;
  }
  return s;
}
float whFbm3(vec3 p) {
  vec3 fw = fwidth(p);
  float w = max(max(fw.x, fw.y), fw.z);
  float a = 0.5;
  float s = 0.0;
  float f = 1.0;
  for (int i = 0; i < 4; i++) {
    s += a * mix(0.5, whNoise3(p), 1.0 - smoothstep(0.3, 0.8, w * f));
    p = p * 2.01 + 5.3; a *= 0.5; f *= 2.01;
  }
  return s;
}

// Screen-space bump (unparametrised surfaces): h is a height in metres.
vec3 whBump(vec3 n, float h, float faceDir) {
  vec3 sx = dFdx(-vViewPosition);
  vec3 sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, n);
  vec3 r2 = cross(n, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - grad);
}

vec3 whFlood(vec3 wp, vec3 nW, vec3 albedo) {
  vec3 acc = vec3(0.0);
  for (int i = 0; i < WH_FLOOD_MAX; i++) {
    if (i >= uWhFloodCount) break;
    vec3 L = uWhFloodPos[i] - wp;
    float d2 = dot(L, L);
    float d = sqrt(d2) + 1e-4;
    L /= d;
    float cd = dot(-L, uWhFloodDir[i]);
    float spot = smoothstep(uWhFloodCone[i].x, uWhFloodCone[i].y, cd);
    float att = 1.0 / (1.0 + d2 * 0.0035);
    float ndl = max(dot(nW, L), 0.0);
    acc += uWhFloodCol[i] * (spot * att * ndl);
  }
  return acc * albedo * 0.3183099;
}
`;

/** Replaces the first line of main(): world position + build-in reveal. */
export const FRAG_HEAD = /* glsl */ `
vec4 diffuseColor = vec4( diffuse, opacity );
vec3 whPos = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
if (whPos.y > uWhReveal) discard;
float whSnowA = 0.0;
float whPuddle = 0.0;
`;

export const FRAG_GEOM_NORMAL = /* glsl */ `
#ifdef FLAT_SHADED
  vec3 whNG = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
#else
  vec3 whNG = normalize(vNormal);
#endif
#ifdef DOUBLE_SIDED
  if (!gl_FrontFacing) whNG = -whNG;
#endif
whNG = normalize((vec4(whNG, 0.0) * viewMatrix).xyz);
`;

/** Ashlar joints + tone + grime + streaks, applied to painted/whitewashed stone. */
export const FRAG_STONE = /* glsl */ `
float whJoint = 0.0;
float whH = 0.0;
{
  float bl = uWhStone.x;
  float ch = uWhStone.y;
  float jw = uWhStone.z;
  vec2 st = vUvM;
  float row = floor(st.y / ch);
  float shift = mod(row, 2.0) * 0.5 + whHash21(vec2(row, uWhSeed)) * 0.31;
  float xu = st.x / bl + shift;
  float col = floor(xu);
  vec2 f = vec2(fract(xu) * bl, fract(st.y / ch) * ch);
  float d = min(min(f.x, bl - f.x), min(f.y, ch - f.y));
  float aa = max(fwidth(d), 1e-4);
  float jf = 1.0 - smoothstep(jw * 0.5 - aa, jw * 0.5 + aa, d);
  float lod = 1.0 - smoothstep(0.7 * jw, 3.2 * jw, aa);
  whJoint = jf * lod;
  float tone = 1.0 + (0.962 + 0.076 * whHash21(vec2(col, row + uWhSeed * 7.0)) - 1.0) * (1.0 - smoothstep(0.25 * ch, 1.2 * ch, aa));
  whH = -whJoint * uWhStone.w;
  diffuseColor.rgb *= tone * (1.0 - 0.27 * whJoint);
}
`;

export const FRAG_WEAR = /* glsl */ `
{
  float low = whFbm3(whPos * 0.42);
  float mid = whFbm3(whPos * 2.1 + 9.0);
  diffuseColor.rgb *= 1.0 + 0.10 * (low - 0.5) + 0.05 * (mid - 0.5);
  float baseH = whPos.y - uWhGrade;
  float grime = smoothstep(2.6, 0.0, baseH) * (0.35 + 0.65 * whFbm3(whPos * vec3(1.3, 0.7, 1.3))) * uWhWear;
  vec2 tan2 = normalize(vec2(-whNG.z, whNG.x) + 1e-4);
  float hx = dot(whPos.xz, tan2);
  float stk = whFbm2(vec2(hx * 5.6, whPos.y * 0.20 + 2.0));
  float streak = smoothstep(0.55, 0.88, stk) * uWhWear * (0.55 + 0.6 * uWhWet) * smoothstep(-0.4, 0.5, -whNG.y + 0.45);
  float ledge = smoothstep(0.55, 0.9, whNG.y) * uWhWear * 0.25 * whFbm3(whPos * 1.7);
  vec3 dirt = vec3(0.56, 0.53, 0.48);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * dirt, clamp(grime * 0.75 + streak * 0.5 + ledge, 0.0, 0.85));
}
`;

export const FRAG_WEATHER = /* glsl */ `
{
  float wetA = uWhWet * uWhWetK;
  float pn = whFbm2(whPos.xz * 0.38 + 3.1);
  if (whNG.y > 0.93 && wetA > 0.3) {
    whPuddle = smoothstep(0.50, 0.66, pn) * smoothstep(0.3, 0.8, wetA);
  }
  diffuseColor.rgb *= mix(1.0, 0.64, wetA);
  diffuseColor.rgb *= mix(1.0, 0.72, whPuddle);
  float sn = uWhSnow * uWhSnowK;
  if (sn > 0.001) {
    float cover = smoothstep(0.30, 0.80, whNG.y + (whFbm3(whPos * 0.9) - 0.5) * 0.5);
    whSnowA = clamp(cover * sn * 1.15, 0.0, 1.0);
    vec3 snowCol = vec3(0.90, 0.93, 0.98) * (0.94 + 0.06 * whNoise3L(whPos * 6.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, whSnowA);
  }
}
`;

export const FRAG_ROUGH = /* glsl */ `
{
  float wetA = uWhWet * uWhWetK;
  roughnessFactor = mix(roughnessFactor, 0.17, wetA * 0.7);
  roughnessFactor = mix(roughnessFactor, 0.02, whPuddle);
  roughnessFactor = mix(roughnessFactor, 0.86, whSnowA);
  metalnessFactor *= (1.0 - whSnowA);
}
`;

export const FRAG_STONE_NORMAL = /* glsl */ `
{
  float grain = (whNoise3L(whPos * 38.0) - 0.5) * 0.0011 * (1.0 - whSnowA);
  normal = whBump(normal, whH + grain, faceDirection);
}
`;

export const FRAG_WORLD_NORMAL = /* glsl */ `
vec3 whNW = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
`;

export const FRAG_FLOOD = /* glsl */ `
if (uWhFloodOn > 0.001) {
  reflectedLight.directDiffuse += uWhFloodOn * whFlood(whPos, whNW, material.diffuseColor);
}
`;

export const FRAG_MIST = /* glsl */ `
{
  float wd = length(vViewPosition);
  float mf = (1.0 - exp(-wd * 0.011)) * exp(-max(whPos.y - uWhMistBase, 0.0) * 0.16) * uWhMist;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uWhMistColor, clamp(mf, 0.0, 0.8));
}
`;
