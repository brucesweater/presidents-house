import { Color, MathUtils, SRGBColorSpace } from 'three';

/** Approximate black-body colour (Tanner Helland fit), returned as linear-sRGB into `out`. */
export function kelvinToLinear(kelvin: number, out: Color): Color {
  const t = MathUtils.clamp(kelvin, 1000, 40000) / 100;
  let r: number;
  let g: number;
  let b: number;
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  }
  if (t >= 66) b = 255;
  else if (t <= 19) b = 0;
  else b = 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const c = (v: number): number => MathUtils.clamp(v, 0, 255) / 255;
  return out.setRGB(c(r), c(g), c(b), SRGBColorSpace);
}

export function smoothstep(e0: number, e1: number, x: number): number {
  const t = MathUtils.clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function hex(c: string): Color {
  return new Color(c);
}
