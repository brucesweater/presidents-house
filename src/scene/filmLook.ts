/**
 * Era-matched film looks for photo mode: daguerreotype (1840s), albumen sepia (1860s),
 * early black & white (1900s), Kodachrome (1950s–60s), 1980s film and a clean modern digital look.
 * Runs after tone mapping, grading in a gamma-like space.
 */
import { Uniform } from 'three';
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';
import type { FilmLookId } from '../core/types';

const LOOK_INDEX: Record<FilmLookId, number> = {
  none: 0, daguerreotype: 1, albumen: 2, earlyBW: 3, kodachrome: 4, film80s: 5, digital: 6
};

const FRAG = /* glsl */ `
uniform float uLook;
uniform float uGrain;
uniform float uAspect;
uniform float uSoft;

float fhash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 sat(vec3 c, float s) { return mix(vec3(luma(c)), c, s); }
vec3 contrast(vec3 c, float k) { return (c - 0.5) * k + 0.5; }

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  if (uLook < 0.5) { outputColor = inputColor; return; }
  vec3 lin = inputColor.rgb;
  if (uSoft > 0.001) {
    vec2 px = uSoft * texelSize;
    lin = lin * 0.4 + 0.15 * (texture2D(inputBuffer, uv + vec2(px.x, 0.0)).rgb + texture2D(inputBuffer, uv - vec2(px.x, 0.0)).rgb
      + texture2D(inputBuffer, uv + vec2(0.0, px.y)).rgb + texture2D(inputBuffer, uv - vec2(0.0, px.y)).rgb);
  }
  vec3 c = pow(max(lin, 0.0), vec3(1.0 / 2.2));
  vec2 p = uv - 0.5;
  p.x *= uAspect;
  float r = length(p);
  float g = fhash(uv * resolution + fract(time * 0.37) * 173.0) - 0.5;
  float l = luma(c);

  if (uLook < 1.5) {                                   // daguerreotype
    float v = smoothstep(0.80, 0.10, r);
    float m = pow(clamp(l, 0.0, 1.0), 0.88);
    vec3 silver = mix(vec3(0.10, 0.12, 0.14), vec3(0.96, 0.95, 0.92), m);
    c = silver * (0.30 + 0.70 * v);
    c = mix(c, c * vec3(0.72, 0.82, 1.05), smoothstep(0.30, 0.78, r) * 0.7);
    c += g * uGrain * 0.5;
  } else if (uLook < 2.5) {                            // albumen sepia
    float m = smoothstep(0.02, 1.0, l);
    m = mix(0.10, 0.93, m);
    vec3 sepia = mix(vec3(0.20, 0.13, 0.08), vec3(0.98, 0.90, 0.72), m);
    c = sepia * (0.75 + 0.25 * smoothstep(0.95, 0.2, r));
    c += g * uGrain * 0.7;
  } else if (uLook < 3.5) {                            // early black & white
    float m = pow(clamp(contrast(vec3(l), 1.12).x, 0.0, 1.0), 1.05);
    c = vec3(m) * vec3(0.99, 1.0, 1.02);
    c *= 0.82 + 0.18 * smoothstep(1.0, 0.25, r);
    c += g * uGrain * 1.1;
    c = mix(c, vec3(0.5), 0.04);
  } else if (uLook < 4.5) {                            // Kodachrome
    c = contrast(c, 1.14);
    c = sat(c, 1.32);
    c *= vec3(1.06, 1.0, 0.92);
    c.r += 0.02 * smoothstep(0.4, 1.0, c.r);
    c += g * uGrain * 0.35;
  } else if (uLook < 5.5) {                            // 1980s film
    c = mix(c, vec3(0.5), 0.05);
    c = sat(c, 0.86);
    c = mix(c * vec3(0.92, 1.0, 1.06), c * vec3(1.06, 0.98, 0.92), smoothstep(0.2, 0.85, l));
    c += vec3(0.02, 0.0, 0.03) * (1.0 - l);
    c *= 0.9 + 0.1 * smoothstep(0.9, 0.2, r);
    c += g * uGrain * 0.9;
  } else {                                             // modern digital (clean)
    c = contrast(c, 1.04);
    c += g * uGrain * 0.05;
  }
  c = pow(max(c, 0.0), vec3(2.2));
  outputColor = vec4(c, inputColor.a);
}`;

export class FilmLookEffect extends Effect {
  constructor() {
    super('FilmLookEffect', FRAG, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map<string, Uniform>([
        ['uLook', new Uniform(0)],
        ['uGrain', new Uniform(0.06)],
        ['uAspect', new Uniform(1.6)],
        ['uSoft', new Uniform(0)]
      ])
    });
  }

  private u(name: string): Uniform<number> {
    return this.uniforms.get(name) as Uniform<number>;
  }

  setLook(id: FilmLookId): void {
    this.u('uLook').value = LOOK_INDEX[id];
    this.u('uSoft').value = id === 'daguerreotype' ? 1.4 : id === 'albumen' ? 1.0 : id === 'earlyBW' ? 0.7 : 0;
    this.u('uGrain').value = id === 'earlyBW' ? 0.12 : id === 'daguerreotype' ? 0.05 : id === 'film80s' ? 0.1 : 0.06;
  }

  setAspect(a: number): void {
    this.u('uAspect').value = a;
  }
}
