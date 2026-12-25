/**
 * Window glass: a dark reflective pane with a fake interior (curtains, ceiling light) whose rooms
 * light up at night room by room and change slowly through the night. Requires geometry UVs
 * normalised 0..1 across the window and an optional per-window `aRoom` attribute.
 */
import type { ExtraHooks } from '../scene/patchMaterial';

export function glassExtra(): ExtraHooks {
  return {
    key: 'glass',
    vertexDecl: 'attribute float aRoom;\nattribute vec4 aGridA;\nattribute vec4 aGridB;\nvarying float vRoom;\nvarying vec4 vGridA;\nvarying vec4 vGridB;',
    vertexMain: 'vRoom = aRoom;\nvGridA = aGridA;\nvGridB = aGridB;',
    fragDecl: `varying float vRoom;
varying vec4 vGridA;
varying vec4 vGridB;
uniform float uWhWindowLit;
uniform vec3 uWhWindowWarm;
// Procedural muntins (used by the low-detail LOD): anti-aliased, fading out when sub-pixel.
float whMuntin(vec2 uv) {
  if (vGridA.x < 0.5) return 0.0;
  float inset = vGridA.z;
  float su = (uv.x - inset) / (1.0 - 2.0 * inset);
  bool upper = uv.y > vGridA.w;
  float ya = upper ? vGridA.w : vGridB.x;
  float yb = upper ? vGridB.y : vGridA.w;
  float sv = (uv.y - ya) / max(yb - ya, 1e-4);
  if (su < 0.0 || su > 1.0 || sv < 0.0 || sv > 1.0) return 0.0;
  float fx = su * vGridA.x;
  float fy = sv * vGridA.y;
  float dx = abs(fx - floor(fx + 0.5));
  float dy = abs(fy - floor(fy + 0.5));
  float ax = max(fwidth(fx), 1e-4);
  float ay = max(fwidth(fy), 1e-4);
  float mx = (1.0 - smoothstep(vGridB.z - ax, vGridB.z + ax, dx)) * clamp(vGridB.z / ax, 0.0, 1.0);
  float my = (1.0 - smoothstep(vGridB.w - ay, vGridB.w + ay, dy)) * clamp(vGridB.w / ay, 0.0, 1.0);
  return max(mx, my);
}`,
    fragBase: /* glsl */ `
float whMun = whMuntin(vUvM);
diffuseColor.rgb = mix(vec3(0.010, 0.013, 0.018) * (0.7 + 0.6 * whHash21(vec2(vRoom * 17.0, 3.0))), vec3(0.72, 0.70, 0.64), whMun);
`,
    fragRough: 'roughnessFactor = mix(roughnessFactor, 0.55, whMun);',
    fragNormal: /* glsl */ `
{
  vec2 gq = vUvM * 2.6 + vRoom * 11.0;
  normal = normalize(normal + 0.018 * vec3(whNoise2(gq) - 0.5, whNoise2(gq + 7.7) - 0.5, 0.0));
}`,
    fragEmissive: /* glsl */ `
{
  vec2 g = vUvM;
  float rm = vRoom;
  float fold = 0.5 + 0.5 * sin(g.x * 70.0 + rm * 30.0);
  float cl = smoothstep(0.34, 0.16, g.x);
  float cr = smoothstep(0.66, 0.84, g.x);
  float curtain = max(cl, cr) * smoothstep(0.03, 0.12, g.y);
  float pick = fract(rm * 7.31);
  vec3 curtainCol = pick < 0.34 ? vec3(0.34, 0.06, 0.05) : (pick < 0.67 ? vec3(0.44, 0.37, 0.22) : vec3(0.40, 0.42, 0.34));
  float slotT = uWhTime / 47.0 + rm * 41.0;
  float slot = floor(slotT);
  float f = fract(slotT);
  float r0 = whHash21(vec2(rm * 91.7, slot));
  float r1 = whHash21(vec2(rm * 91.7, slot + 1.0));
  float lit = mix(step(r0, uWhWindowLit * 0.78), step(r1, uWhWindowLit * 0.78), smoothstep(0.9, 1.0, f));
  float ceilingGlow = 0.45 + 0.75 * smoothstep(0.35, 1.0, g.y);
  vec3 wall = vec3(0.62, 0.56, 0.46);
  vec3 interior = mix(wall, curtainCol * (0.55 + 0.45 * fold), curtain);
  vec3 dayDim = interior * 0.012;
  totalEmissiveRadiance += (dayDim + interior * uWhWindowWarm * ceilingGlow * lit * 2.6) * (1.0 - whMun);
}`
  };
}
